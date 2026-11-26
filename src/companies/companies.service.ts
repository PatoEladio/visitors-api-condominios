import { ConflictException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';

const COMPANY_FIELDS = [
  'id', 'name', 'location', 'pageUrl', 'photoUrl', 'createdAt', 'isActive', 'cardsEnabled',
  'requiresApproval', 'allowsDateRange',
] as const;

// Administración de empresas: solo SUPERADMIN (ver CompaniesController)
@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  private get companies() {
    return this.prisma.db.orm.visitors_db.Company;
  }

  // Lista todas las empresas (activas e inactivas, para poder reactivarlas) con su cantidad de usuarios activos
  async findAll(page: number = 1, limit: number = 10) {
    const offset = (page - 1) * limit;
    const [rows, { total }] = await Promise.all([
      this.companies
        .orderBy((c) => c.name.asc())
        .limit(limit)
        .offset(offset)
        .select(...COMPANY_FIELDS)
        .include('users', (u) => u.where({ isActive: true }).count())
        .all(),
      this.companies.aggregate((a) => ({ total: a.count() })),
    ]);
    const data = rows.map(({ users, ...company }) => ({ ...company, usersCount: users }));
    const totalPages = Math.ceil(total / limit);
    return { data, meta: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 } };
  }

  async findOne(id: string) {
    const company = await this.companies.where({ id }).select(...COMPANY_FIELDS).first();
    if (!company) {
      throw new NotFoundException('Empresa no encontrada');
    }
    return company;
  }

  // Crea la empresa y su primer usuario ADMIN en una sola transacción
  async create(dto: CreateCompanyDto) {
    const name = dto.name?.trim();
    const location = dto.location?.trim();
    const username = dto.admin?.username?.trim();
    const password = dto.admin?.password ?? '';

    if (!name || !location) {
      throw new HttpException('Debes ingresar el nombre y la ubicación de la empresa', 400);
    }
    if (!username) {
      throw new HttpException('Debes ingresar el usuario administrador de la empresa', 400);
    }
    if (password.length < 6) {
      throw new HttpException('La contraseña del administrador debe tener al menos 6 caracteres', 400);
    }

    const existingUser = await this.prisma.db.orm.visitors_db.User
      .where((u) => u.username.eq(username))
      .first();
    if (existingUser) {
      throw new ConflictException('El nombre de usuario del administrador ya está en uso');
    }

    const adminProfile = await this.prisma.db.orm.visitors_db.Profile
      .where((p) => p.name.ilike('ADMIN'))
      .where({ isActive: true })
      .first();
    if (!adminProfile) {
      throw new HttpException('No existe el perfil ADMIN', 500);
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    return this.prisma.db.transaction(async (tx) => {
      const company = await tx.orm.visitors_db.Company.create({
        name,
        location,
        pageUrl: dto.pageUrl?.trim() ?? '',
        photoUrl: dto.photoUrl?.trim() ?? '',
        cardsEnabled: dto.cardsEnabled !== false,
        requiresApproval: dto.requiresApproval !== false,
        allowsDateRange: dto.allowsDateRange === true,
      });
      const admin = await tx.orm.visitors_db.User.create({
        username,
        password: hashedPassword,
        profileId: adminProfile.id,
        companyId: company.id,
      });
      return {
        message: 'Empresa creada correctamente',
        company: {
          id: company.id,
          name: company.name,
          location: company.location,
          pageUrl: company.pageUrl,
          photoUrl: company.photoUrl,
          createdAt: company.createdAt,
          isActive: company.isActive,
          cardsEnabled: company.cardsEnabled,
          requiresApproval: company.requiresApproval,
          allowsDateRange: company.allowsDateRange,
        },
        admin: { id: admin.id, username: admin.username },
      };
    });
  }

  async update(id: string, dto: UpdateCompanyDto, actorCompanyId: string) {
    if (dto.isActive === false && id === actorCompanyId) {
      throw new HttpException('No puedes desactivar tu propia empresa', 400);
    }
    const data = {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.location !== undefined && { location: dto.location.trim() }),
      ...(dto.pageUrl !== undefined && { pageUrl: dto.pageUrl.trim() }),
      ...(dto.photoUrl !== undefined && { photoUrl: dto.photoUrl.trim() }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.cardsEnabled !== undefined && { cardsEnabled: dto.cardsEnabled }),
      ...(dto.requiresApproval !== undefined && { requiresApproval: dto.requiresApproval }),
      ...(dto.allowsDateRange !== undefined && { allowsDateRange: dto.allowsDateRange }),
    };
    if (Object.keys(data).length === 0) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }
    if (('name' in data && !data.name) || ('location' in data && !data.location)) {
      throw new HttpException('El nombre y la ubicación no pueden quedar vacíos', 400);
    }
    const updated = await this.companies.where({ id }).update(data);
    if (!updated) {
      throw new NotFoundException('Empresa no encontrada');
    }
    // Si la empresa deja de usar Seguridad, las visitas que estaban pendientes quedarían sin nadie que las apruebe:
    // se aprueban automáticamente.
    if (dto.requiresApproval === false) {
      await this.prisma.db.orm.visitors_db.Visitor
        .where({ companyId: id, isActive: true, status: 'PENDIENTE' })
        .updateAndCount({ status: 'APROBADA', reviewedAt: new Date() });
    }
    return this.findOne(id);
  }

  // Desactivar empresa (soft delete): sus usuarios pierden el acceso de inmediato
  async remove(id: string, actorCompanyId: string) {
    if (id === actorCompanyId) {
      throw new HttpException('No puedes desactivar tu propia empresa', 400);
    }
    const updated = await this.companies.where({ id, isActive: true }).update({ isActive: false });
    if (!updated) {
      throw new NotFoundException('Empresa no encontrada o ya desactivada');
    }
    return { message: 'Empresa desactivada correctamente', id };
  }
}
