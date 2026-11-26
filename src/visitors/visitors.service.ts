import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateVisitorDto } from './dto/create-visitor.dto';
import { EditVisitorDto } from './dto/edit-visitor.dto';
import { or } from '@prisma/orm-postgres/orm-client';
import { isOwner } from 'src/common/profile-rules';

// Usuario que consulta: el PROPIETARIO solo trabaja con los accesos de sus departamentos
export interface VisitorActor {
  userId: string;
  role: string;
}

const TIMEZONE = 'America/Santiago';
const getToday = () => new Date().toLocaleDateString('en-CA', { timeZone: TIMEZONE });
const getCurrentHour = () =>
  new Date().toLocaleTimeString('en-GB', { timeZone: TIMEZONE, hour12: false });

// "09:00" o "09:00:00" → "09:00:00". Lanza 400 si el formato no es válido.
const toTime = (value: string, label: string) => {
  const match = String(value ?? '').trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (!match) {
    throw new HttpException(`${label} debe tener formato HH:mm`, 400);
  }
  return `${match[1]}:${match[2]}:${match[3] ?? '00'}`;
};

// Estados de la solicitud de visita. Toda visita nueva (o editada antes de ingresar) queda PENDIENTE
// hasta que el perfil SEGURIDAD la apruebe o rechace. En portería solo se validan las APROBADAS.
// A las 00:00 las visitas del día anterior que no registraron ingreso pasan a CERRADA (no se presentó).
export const VISIT_STATUS = {
  PENDING: 'PENDIENTE',
  APPROVED: 'APROBADA',
  REJECTED: 'RECHAZADA',
  CLOSED: 'CERRADA',
} as const;
const STATUS_VALUES: string[] = Object.values(VISIT_STATUS);

// Máximo de filas que devuelve un reporte (para no traer la base entera por error)
const REPORT_MAX_ROWS = 10000;

const isIsoDate = (value?: string) => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

// Una visita vale desde `date` hasta `endDate` (ambos incluidos). En visitas de un solo día son iguales.
// Las visitas por período (ej. arriendos de condominios) tienen endDate > date.
const lastDay = (v: { date: string; endDate?: string | null }) => v.endDate ?? v.date;
const isPeriod = (v: { date: string; endDate?: string | null }) => lastDay(v) > v.date;

// Tarjetas de acceso disponibles en portería (por ahora 1 a 10)
const ALL_CARDS = Array.from({ length: 10 }, (_, i) => i + 1);

// RUN sin puntos ni espacios y con la K en mayúscula: "12.345.678-k" → "12345678-K"
export const normalizeRun = (run?: string | null) =>
  String(run ?? '').replace(/[.\s]/g, '').toUpperCase();

// Valida un RUN chileno con módulo 11 ("12345678-5", con o sin puntos)
export const isValidRun = (run?: string | null): boolean => {
  const clean = normalizeRun(run).replace('-', '');
  if (!/^\d{7,8}[\dK]$/.test(clean)) return false;
  const body = clean.slice(0, -1);
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const rest = 11 - (sum % 11);
  const dv = rest === 11 ? '0' : rest === 10 ? 'K' : String(rest);
  return dv === clean.slice(-1);
};

const INVALID_RUN_MESSAGE = 'El RUT ingresado no es válido';

// Todos los métodos reciben la empresa del usuario autenticado (request.user.companyId)
// y solo leen / escriben visitas de esa empresa.
@Injectable()
export class VisitorsService {
  constructor(private readonly prisma: PrismaService) { }

  // Visitas activas (soft delete) de la empresa
  private visitors(companyId: string) {
    return this.prisma.db.orm.visitors_db.Visitor.where({ isActive: true, companyId });
  }

  // Configuración de la empresa (se define en el módulo Empresas):
  //  - cardsEnabled:     ¿portería entrega tarjetas? (empresas: sí · condominios: no)
  //  - requiresApproval: ¿las visitas requieren aprobación de SEGURIDAD? (empresas: sí · condominios: no)
  //  - allowsDateRange:  ¿las visitas pueden valer por un período con fecha de inicio y término? (condominios: sí)
  private async companySettings(companyId: string) {
    const company = await this.prisma.db.orm.visitors_db.Company
      .where({ id: companyId })
      .select('id', 'cardsEnabled', 'requiresApproval', 'allowsDateRange')
      .first();
    return {
      cardsEnabled: company?.cardsEnabled !== false,
      requiresApproval: company?.requiresApproval !== false,
      allowsDateRange: company?.allowsDateRange === true,
    };
  }

  private async cardsEnabled(companyId: string): Promise<boolean> {
    return (await this.companySettings(companyId)).cardsEnabled;
  }

  // El departamento debe existir, estar activo y ser de la misma empresa.
  // Si quien actúa es un PROPIETARIO, además debe ser uno de sus departamentos.
  private async assertDepartment(companyId: string, departmentId: string, actor?: VisitorActor) {
    const department = await this.prisma.db.orm.visitors_db.Department
      .where({ id: departmentId, companyId, isActive: true })
      .first();
    if (!department) {
      throw new HttpException('El departamento seleccionado no existe', 400);
    }
    if (actor && isOwner(actor.role)) {
      const ids = await this.ownerDepartmentIds(actor.userId);
      if (!ids.includes(departmentId)) {
        throw new HttpException('Solo puedes crear accesos para tus propios departamentos', 403);
      }
    }
  }

  // Departamentos asignados a un usuario
  private async ownerDepartmentIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.db.orm.visitors_db.UserDepartment.where({ userId }).all();
    return rows.map((r) => r.departmentId);
  }

  // Crear visita
  async create(companyId: string, dto: CreateVisitorDto, userId: string, role: string) {
    const {
      name,
      run,
      paternal_lastname,
      maternal_lastname,
      departmentId,
      access_date,
      end_date,
      access_hour,
      uses_card,
    } = dto;

    if (!isValidRun(run)) throw new HttpException(INVALID_RUN_MESSAGE, 400);
    await this.assertDepartment(companyId, departmentId, { userId, role });
    const settings = await this.companySettings(companyId);

    if (!isIsoDate(access_date)) {
      throw new HttpException('La fecha de ingreso debe tener formato YYYY-MM-DD', 400);
    }
    // Fecha de término: solo en empresas que permiten períodos (si no, la visita vale un solo día)
    let endDate = access_date;
    if (end_date && settings.allowsDateRange) {
      if (!isIsoDate(end_date)) {
        throw new HttpException('La fecha de término debe tener formato YYYY-MM-DD', 400);
      }
      if (end_date < access_date) {
        throw new HttpException('La fecha de término no puede ser anterior a la fecha de inicio', 400);
      }
      endDate = end_date;
    }

    // El acceso solo tiene hora de llegada
    const startHour = toTime(access_hour, 'La hora de llegada');

    const lastnames = `${paternal_lastname} ${maternal_lastname}`;
    return this.prisma.db.orm.visitors_db.Visitor.create({
      name,
      run: normalizeRun(run),
      lastnames,
      date: access_date,
      endDate,
      startHour,
      departmentId,
      companyId,
      // Por defecto usa tarjeta; solo es false si se indica explícitamente o si la empresa no usa tarjetas
      usesCard: settings.cardsEnabled && uses_card !== false,
      // Sin Seguridad (ej. condominios) la visita queda aprobada al crearla; con Seguridad, pendiente de revisión
      status: settings.requiresApproval ? VISIT_STATUS.PENDING : VISIT_STATUS.APPROVED,
      ...(settings.requiresApproval ? {} : { reviewedAt: new Date() }),
      createdBy: userId,
    });
  }

  async getTotalQuantity(companyId: string) {
    const { total } = await this.visitors(companyId).aggregate((a) => ({ total: a.count() }));
    return { totalVisitorsQty: total };
  }

  async getTodayTotalQuantity(companyId: string) {
    const today = getToday();
    const { total } = await this.visitors(companyId)
      .where((v) => v.date.lte(today))
      .where((v) => v.endDate.gte(today))
      .aggregate((a) => ({ total: a.count() }));
    return { todayQty: total };
  }

  async getPersonsInsideQty(companyId: string) {
    const { total } = await this.visitors(companyId)
      .where({ isInside: true })
      .aggregate((a) => ({ total: a.count() }));
    return { personsInsideQty: total };
  }

  async getFiveRecentVisitors(companyId: string) {
    const today = getToday();
    return this.visitors(companyId).orderBy((m) => m.arrivalHour.desc())
      .limit(5)
      .where((v) => v.date.lte(today))
      .where((v) => v.endDate.gte(today))
      .include('department', (d) => d.select('id', 'name'))
      .all();
  }

  // startDate / endDate son opcionales: sin ellos se listan todas las fechas
  // `search` (opcional) busca por nombre, apellidos o RUN, sin distinguir mayúsculas
  // `status` (opcional) filtra por estado de la solicitud: PENDIENTE | APROBADA | RECHAZADA
  async findAllByDate(
    companyId: string,
    startDate?: string,
    endDate?: string,
    page: number = 1,
    limit: number = 10,
    search?: string,
    status?: string,
    actor?: VisitorActor,
  ) {
    const offset = (page - 1) * limit;
    let filtered = this.visitors(companyId);
    // El PROPIETARIO solo ve los accesos de sus departamentos
    if (actor && isOwner(actor.role)) {
      const ids = await this.ownerDepartmentIds(actor.userId);
      if (ids.length === 0) {
        return { data: [], meta: { total: 0, page, limit, totalPages: 0, hasNextPage: false, hasPrevPage: false } };
      }
      filtered = filtered.where((v) => v.departmentId.in(ids));
    }
    // Una visita aparece si su período (date → endDate) se superpone con el rango pedido
    if (startDate) filtered = filtered.where((v) => v.endDate.gte(startDate));
    if (endDate) filtered = filtered.where((v) => v.date.lte(endDate));
    if (status) {
      const normalizedStatus = status.toUpperCase();
      if (!STATUS_VALUES.includes(normalizedStatus)) {
        throw new HttpException(`Estado inválido. Usa: ${STATUS_VALUES.join(', ')}`, 400);
      }
      filtered = filtered.where({ status: normalizedStatus });
    }
    const term = search?.trim();
    if (term) {
      const pattern = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      filtered = filtered.where((v) =>
        or(v.name.ilike(pattern), v.lastnames.ilike(pattern), v.run.ilike(pattern)),
      );
    }
    const [data, { total }] = await Promise.all([
      filtered.orderBy((v) => v.createdAt.desc())
        .limit(limit)
        .offset(offset)
        .select(
          'id', 'arrivalHour', 'createdAt', 'date', 'endDate', 'startHour', 'exitHour',
          'isArrivalValidated', 'isExitValidated', 'isInside', 'lastnames', 'name', 'run', 'cardNumber', 'usesCard',
          'status', 'reviewedAt', 'rejectionReason'
        )
        .include('creator', (u) => u.select('id', 'username'))
        .include('reviewer', (u) => u.select('id', 'username'))
        .include('department', (d) => d.select('id', 'name'))
        .include('company', (c) => c.select('id', 'name'))
        .all(),
      filtered.aggregate((a) => ({ total: a.count() })),
    ]);
    const totalPages = Math.ceil(total / limit);
    return { data, meta: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 } };
  }

  // ---------------------------------------------------------------------------
  // Validación de accesos en portería (flujo en 2 pasos):
  //   1. check(run)               → ¿tiene visita hoy? ¿entra o sale? tarjetas disponibles
  //   2. validate(run, cardNumber) → entrada: asigna tarjeta y marca arrivalHour
  //                                  salida:  marca exitHour y libera la tarjeta
  // ---------------------------------------------------------------------------

  // Visita vigente hoy para el RUN (su período incluye hoy) que todavía puede registrar movimientos
  private async findTodayVisit(companyId: string, run: string) {
    const normalizedRun = normalizeRun(run);
    if (!normalizedRun) {
      throw new HttpException('Debes indicar el RUN', 400);
    }
    const today = getToday();
    const visits = await this.visitors(companyId)
      .where({ run: normalizedRun })
      .where((v) => v.date.lte(today))
      .where((v) => v.endDate.gte(today))
      .orderBy((v) => v.startHour.asc())
      .include('department', (d) => d.select('id', 'name'))
      .all();
    if (visits.length === 0) {
      throw new HttpException('La persona no tiene visita programada para hoy', 400);
    }
    // En portería solo cuentan las solicitudes aprobadas por SEGURIDAD
    const approved = visits.filter((v) => v.status === VISIT_STATUS.APPROVED);
    if (approved.length === 0) {
      if (visits.some((v) => v.status === VISIT_STATUS.PENDING)) {
        throw new HttpException('La solicitud de visita aún no ha sido aprobada por Seguridad', 400);
      }
      const rejected = visits.find((v) => v.status === VISIT_STATUS.REJECTED);
      throw new HttpException(
        `La solicitud de visita fue rechazada por Seguridad${rejected?.rejectionReason ? `: ${rejected.rejectionReason}` : ''}`,
        400,
      );
    }
    // Un solo día: queda pendiente hasta registrar entrada y salida.
    // Período (arriendo): sigue vigente todos los días del rango, con entradas y salidas repetidas.
    const pending = approved.find((v) => isPeriod(v) || !v.isExitValidated);
    if (!pending) {
      throw new HttpException('La visita de hoy ya fue completada (registró entrada y salida)', 400);
    }
    return pending;
  }

  // ¿Corresponde registrar una entrada o una salida?
  // Un solo día: entra la primera vez y sale la segunda. Período: se alterna según esté dentro o fuera.
  private nextAction(v: { date: string; endDate?: string | null; isInside: boolean; isArrivalValidated: boolean }) {
    if (isPeriod(v)) return v.isInside ? ('EXIT' as const) : ('ENTRY' as const);
    return v.isArrivalValidated ? ('EXIT' as const) : ('ENTRY' as const);
  }

  // Tarjetas que están en uso: las de personas que hoy siguen dentro del recinto
  private async getCardsInUse(companyId: string): Promise<number[]> {
    const inside = await this.visitors(companyId)
      .where({ isInside: true })
      .where((v) => v.date.lte(getToday()))
      .where((v) => v.endDate.gte(getToday()))
      .select('id', 'cardNumber')
      .all();
    return inside
      .map((v) => v.cardNumber)
      .filter((card): card is number => typeof card === 'number');
  }

  // Paso 1: consulta sin modificar nada
  async check(companyId: string, run: string) {
    const visitor = await this.findTodayVisit(companyId, run);
    // La hora de llegada del acceso es informativa: no bloquea el ingreso
    const action: 'ENTRY' | 'EXIT' = this.nextAction(visitor);

    // Si la visita no usa tarjeta no hay nada que asignar: no se ofrecen tarjetas
    const cardsEnabled = await this.cardsEnabled(companyId);
    const usesCard = cardsEnabled && visitor.usesCard !== false;
    const inUse = usesCard ? await this.getCardsInUse(companyId) : [];
    const availableCards = usesCard ? ALL_CARDS.filter((card) => !inUse.includes(card)) : [];

    return { action, visitor, usesCard, cardsEnabled, availableCards, totalCards: ALL_CARDS.length };
  }

  // Paso 2: confirma la entrada (con tarjeta, si la visita usa) o la salida
  async validate(companyId: string, run: string, cardNumber?: number) {
    const visitor = await this.findTodayVisit(companyId, run);
    const currentHour = getCurrentHour();

    if (this.nextAction(visitor) === 'ENTRY') {
      // ENTRADA SIN TARJETA: la visita se creó indicando que no usará tarjeta
      if (!(await this.cardsEnabled(companyId)) || visitor.usesCard === false) {
        await this.visitors(companyId).where({ id: visitor.id }).update({
          arrivalHour: currentHour,
          isArrivalValidated: true,
          isInside: true,
          cardNumber: null,
          // En un período cada entrada abre un nuevo ciclo: se limpia la salida anterior
          ...(isPeriod(visitor) ? { exitHour: null, isExitValidated: false } : {}),
        });
        return { action: 'ENTRY' as const, visitor: await this.findOne(companyId, visitor.id) };
      }

      // ENTRADA CON TARJETA: requiere una tarjeta disponible
      const card = Number(cardNumber);
      if (!Number.isInteger(card) || !ALL_CARDS.includes(card)) {
        throw new HttpException(`Debes asignar una tarjeta entre 1 y ${ALL_CARDS.length}`, 400);
      }
      const inUse = await this.getCardsInUse(companyId);
      if (inUse.includes(card)) {
        throw new HttpException(`La tarjeta ${card} ya está en uso`, 400);
      }
      await this.visitors(companyId).where({ id: visitor.id }).update({
        arrivalHour: currentHour,
        isArrivalValidated: true,
        isInside: true,
        cardNumber: card,
        ...(isPeriod(visitor) ? { exitHour: null, isExitValidated: false } : {}),
      });
      return { action: 'ENTRY' as const, visitor: await this.findOne(companyId, visitor.id) };
    }

    // SALIDA: la tarjeta queda registrada en la visita, pero se libera (isInside = false)
    await this.visitors(companyId).where({ id: visitor.id }).update({
      exitHour: currentHour,
      isExitValidated: true,
      isInside: false,
    });
    return { action: 'EXIT' as const, visitor: await this.findOne(companyId, visitor.id) };
  }

  async findOne(companyId: string, id: string, actor?: VisitorActor) {
    const visitor = await this.visitors(companyId)
      .where({ id })
      .include('department', (d) => d.select('id', 'name'))
      .include('creator', (u) => u.select('id', 'username'))
      .include('reviewer', (u) => u.select('id', 'username'))
      .first();
    if (!visitor) {
      throw new NotFoundException('Visita no encontrada');
    }
    // El PROPIETARIO solo puede ver los accesos de sus departamentos
    if (actor && isOwner(actor.role) && !(await this.ownerDepartmentIds(actor.userId)).includes(visitor.departmentId)) {
      throw new NotFoundException('Visita no encontrada');
    }
    return visitor;
  }

  // ---------------------------------------------------------------------------
  // Cierre diario (lo ejecuta VisitorsScheduler a las 00:00 hora de Chile):
  // visitas de días anteriores sin ingreso, pendientes o aprobadas → CERRADA.
  // Recorre todas las empresas. Devuelve cuántas cerró.
  // ---------------------------------------------------------------------------
  async closeNoShows(): Promise<number> {
    const today = getToday();
    const closed = await this.prisma.db.orm.visitors_db.Visitor
      .where({ isActive: true, isArrivalValidated: false })
      // Se cierra cuando ya terminó su período (en visitas de un solo día, el día anterior)
      .where((v) => v.endDate.lt(today))
      .where((v) => or(v.status.eq(VISIT_STATUS.PENDING), v.status.eq(VISIT_STATUS.APPROVED)))
      .updateAndCount({ status: VISIT_STATUS.CLOSED, closedAt: new Date() });
    return closed;
  }

  // ---------------------------------------------------------------------------
  // Reporte por rango de fechas (ADMIN / SUPERADMIN): resumen + detalle
  // ---------------------------------------------------------------------------
  async report(companyId: string, startDate: string, endDate: string) {
    if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
      throw new HttpException('Debes indicar fecha de inicio y término (YYYY-MM-DD)', 400);
    }
    if (endDate < startDate) {
      throw new HttpException('La fecha de término no puede ser anterior a la de inicio', 400);
    }

    const rows = await this.visitors(companyId)
      // Incluye las visitas cuyo período se superpone con el rango
      .where((v) => v.endDate.gte(startDate))
      .where((v) => v.date.lte(endDate))
      .orderBy([(v) => v.date.asc(), (v) => v.startHour.asc()])
      .limit(REPORT_MAX_ROWS + 1)
      .select(
        'id', 'name', 'lastnames', 'run', 'date', 'endDate', 'startHour', 'arrivalHour', 'exitHour',
        'cardNumber', 'usesCard', 'isInside', 'isArrivalValidated', 'isExitValidated', 'status', 'reviewedAt',
        'rejectionReason', 'createdAt',
      )
      .include('department', (d) => d.select('id', 'name'))
      .include('creator', (u) => u.select('id', 'username'))
      .include('reviewer', (u) => u.select('id', 'username'))
      .all();

    const truncated = rows.length > REPORT_MAX_ROWS;
    const data = truncated ? rows.slice(0, REPORT_MAX_ROWS) : rows;
    const today = getToday();

    const summary = {
      total: data.length,
      pending: data.filter((v) => v.status === VISIT_STATUS.PENDING).length,
      approved: data.filter((v) => v.status === VISIT_STATUS.APPROVED).length,
      rejected: data.filter((v) => v.status === VISIT_STATUS.REJECTED).length,
      arrived: data.filter((v) => v.isArrivalValidated).length,
      exited: data.filter((v) => v.isExitValidated).length,
      inside: data.filter((v) => v.isInside).length,
      // Cerradas a las 00:00 sin ingreso (o aprobadas de días pasados que aún no se cierran)
      noShow: data.filter(
        (v) =>
          v.status === VISIT_STATUS.CLOSED ||
          (v.status === VISIT_STATUS.APPROVED && !v.isArrivalValidated && lastDay(v) < today),
      ).length,
      closed: data.filter((v) => v.status === VISIT_STATUS.CLOSED).length,
    };

    const byDayMap = new Map<string, { date: string; total: number; arrived: number }>();
    const byDepartmentMap = new Map<string, { department: string; total: number; arrived: number }>();
    for (const v of data) {
      const day = byDayMap.get(v.date) ?? { date: v.date, total: 0, arrived: 0 };
      day.total += 1;
      if (v.isArrivalValidated) day.arrived += 1;
      byDayMap.set(v.date, day);

      const departmentName = v.department?.name ?? 'Sin departamento';
      const department = byDepartmentMap.get(departmentName) ?? { department: departmentName, total: 0, arrived: 0 };
      department.total += 1;
      if (v.isArrivalValidated) department.arrived += 1;
      byDepartmentMap.set(departmentName, department);
    }

    return {
      range: { startDate, endDate },
      summary,
      byDay: [...byDayMap.values()],
      byDepartment: [...byDepartmentMap.values()].sort((a, b) => b.total - a.total),
      data,
      truncated,
    };
  }

  // Editar visita
  async update(companyId: string, id: string, dto: EditVisitorDto) {
    const {
      name, run, paternal_lastname, maternal_lastname, departmentId,
      access_date, end_date, access_hour, uses_card,
    } = dto;

    if ((paternal_lastname === undefined) !== (maternal_lastname === undefined)) {
      throw new HttpException('Debes enviar ambos apellidos (paterno y materno) para editarlos', 400);
    }
    if (run !== undefined && !isValidRun(run)) throw new HttpException(INVALID_RUN_MESSAGE, 400);
    if (departmentId !== undefined) await this.assertDepartment(companyId, departmentId);
    const settings = await this.companySettings(companyId);
    const cardsOn = uses_card === undefined ? true : settings.cardsEnabled;

    // Fechas: se valida el período completo contra lo que ya estaba guardado
    let dates: { date?: string; endDate?: string } = {};
    if (access_date !== undefined || end_date !== undefined) {
      const current = await this.visitors(companyId).where({ id }).select('id', 'date', 'endDate').first();
      if (!current) {
        throw new NotFoundException('Visita no encontrada');
      }
      if (access_date !== undefined && !isIsoDate(access_date)) {
        throw new HttpException('La fecha de ingreso debe tener formato YYYY-MM-DD', 400);
      }
      if (end_date && !isIsoDate(end_date)) {
        throw new HttpException('La fecha de término debe tener formato YYYY-MM-DD', 400);
      }
      const newDate = access_date ?? current.date;
      let newEnd: string;
      if (!settings.allowsDateRange) {
        newEnd = newDate; // sin períodos: la visita vale un solo día
      } else if (end_date !== undefined) {
        newEnd = end_date || newDate; // vacío = un solo día
      } else {
        // Si era de un solo día y cambia la fecha, el término la acompaña; si era un período, se mantiene
        newEnd = lastDay(current) > current.date ? lastDay(current) : newDate;
      }
      if (newEnd < newDate) {
        throw new HttpException('La fecha de término no puede ser anterior a la fecha de inicio', 400);
      }
      dates = { date: newDate, endDate: newEnd };
    }

    // El acceso solo tiene hora de llegada
    const hours: { startHour?: string } =
      access_hour !== undefined ? { startHour: toTime(access_hour, 'La hora de llegada') } : {};

    const data = {
      ...(name !== undefined && { name }),
      ...(run !== undefined && { run: normalizeRun(run) }),
      ...(paternal_lastname !== undefined && { lastnames: `${paternal_lastname} ${maternal_lastname}` }),
      ...(departmentId !== undefined && { departmentId }),
      ...dates,
      // Si la empresa no usa tarjetas se ignora: ninguna de sus visitas las usa
      ...(uses_card !== undefined && cardsOn && { usesCard: uses_card }),
      ...hours,
    };

    if (Object.keys(data).length === 0) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }

    // Si la visita todavía no ingresa, cualquier cambio la deja otra vez PENDIENTE
    // para que Seguridad revise los datos nuevos.
    const existing = await this.visitors(companyId)
      .where({ id })
      .select('id', 'isArrivalValidated', 'usesCard')
      .first();
    if (!existing) {
      throw new NotFoundException('Visita no encontrada');
    }
    // Una vez que ingresó, la tarjeta ya se entregó (o no): no se puede cambiar
    if (uses_card !== undefined && cardsOn && existing.isArrivalValidated && uses_card !== existing.usesCard) {
      throw new HttpException('La visita ya ingresó: no se puede cambiar si usa tarjeta', 400);
    }
    // Solo en empresas con Seguridad: al editar antes de ingresar se vuelve a pedir aprobación
    const reviewReset =
      existing.isArrivalValidated || !settings.requiresApproval
        ? {}
        : { status: VISIT_STATUS.PENDING, reviewedBy: null, reviewedAt: null, rejectionReason: null };

    const updated = await this.visitors(companyId).where({ id }).update({ ...data, ...reviewReset });
    if (!updated) {
      throw new NotFoundException('Visita no encontrada');
    }
    return updated;
  }

  // Eliminar visita (soft delete)
  async remove(companyId: string, id: string) {
    const deleted = await this.visitors(companyId).where({ id }).update({ isActive: false });
    if (!deleted) {
      throw new NotFoundException('Visita no encontrada');
    }
    return { message: 'Visita eliminada correctamente', id };
  }
}
