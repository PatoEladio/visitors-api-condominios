import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateBooklogDto } from './dto/create-booklog.dto';
import { UpdateBooklogDto } from './dto/update-booklog.dto';

const TIMEZONE = 'America/Santiago';

// Diferencia (en ms) entre la hora UTC y la hora de Chile en un instante dado (cambia con el horario de verano)
function getTimezoneOffsetMs(instant: Date): number {
  const utc = new Date(instant.toLocaleString('en-US', { timeZone: 'UTC' }));
  const local = new Date(instant.toLocaleString('en-US', { timeZone: TIMEZONE }));
  return utc.getTime() - local.getTime();
}

// Inicio y fin (instantes UTC) de un día calendario en Chile
function getDayRange(date: string) {
  const startGuess = new Date(`${date}T00:00:00Z`);
  const start = new Date(startGuess.getTime() + getTimezoneOffsetMs(startGuess));
  const endGuess = new Date(startGuess.getTime() + 24 * 60 * 60 * 1000);
  const end = new Date(endGuess.getTime() + getTimezoneOffsetMs(endGuess));
  return { start, end };
}

// Todos los métodos trabajan solo con novedades de la empresa del usuario autenticado
@Injectable()
export class BooklogService {
  constructor(private readonly prisma: PrismaService) {}

  // Registros activos (soft delete) de la empresa
  private booklogs(companyId: string) {
    return this.prisma.db.orm.visitors_db.Booklog.where({ isActive: true, companyId });
  }

  async create(companyId: string, dto: CreateBooklogDto, userId: string) {
    const action = dto.action?.trim();
    if (!action) {
      throw new HttpException('Debes ingresar el texto de la novedad', 400);
    }
    // Si la novedad se asocia a una visita, debe ser de la misma empresa
    if (dto.visitorId) {
      const visitor = await this.prisma.db.orm.visitors_db.Visitor
        .where({ id: dto.visitorId, companyId, isActive: true })
        .select('id')
        .first();
      if (!visitor) {
        throw new HttpException('La visita seleccionada no existe', 400);
      }
    }
    return this.prisma.db.orm.visitors_db.Booklog.create({
      visitorId: dto.visitorId || null,
      action,
      companyId,
      createdBy: userId,
    });
  }

  // Con `date` (YYYY-MM-DD) solo las novedades de ese día (hora de Chile)
  async findAll(companyId: string, date?: string) {
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpException('La fecha debe tener formato YYYY-MM-DD', 400);
    }
    let query = this.booklogs(companyId);
    if (date) {
      const { start, end } = getDayRange(date);
      query = query.where((b) => b.createdAt.gte(start)).where((b) => b.createdAt.lt(end));
    }
    return query
      .orderBy((b) => b.createdAt.desc())
      .include('creator', (u) => u.select('id', 'username'))
      .include('visitor', (v) => v.select('id', 'name', 'lastnames', 'run'))
      .all();
  }

  async findOne(companyId: string, id: string) {
    const log = await this.booklogs(companyId)
      .where({ id })
      .include('creator', (u) => u.select('id', 'username'))
      .include('visitor', (v) => v.select('id', 'name', 'lastnames', 'run'))
      .first();
    if (!log) {
      throw new NotFoundException('Registro de bitácora no encontrado');
    }
    return log;
  }

  async update(companyId: string, id: string, dto: UpdateBooklogDto) {
    if (dto.action === undefined) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }
    const log = await this.booklogs(companyId).where({ id }).update({ action: dto.action });
    if (!log) {
      throw new NotFoundException('Registro de bitácora no encontrado');
    }
    return log;
  }

  // Eliminar registro (soft delete)
  async remove(companyId: string, id: string) {
    const log = await this.booklogs(companyId).where({ id }).update({ isActive: false });
    if (!log) {
      throw new NotFoundException('Registro de bitácora no encontrado');
    }
    return { message: 'Registro de bitácora eliminado correctamente', id };
  }
}
