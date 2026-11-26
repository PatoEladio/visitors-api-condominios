import { ConflictException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { assertCanManageProfile, isOwner } from 'src/common/profile-rules';
import { departmentsByUser, normalizeDepartmentIds, setUserDepartments } from 'src/common/user-departments';

// Campos públicos del usuario (nunca se devuelve la contraseña)
const PUBLIC_FIELDS = ['id', 'username', 'createdAt', 'profileId', 'companyId'] as const;

// Todos los métodos trabajan solo con usuarios de la empresa del usuario autenticado
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  // Usuarios activos (soft delete) de la empresa
  private users(companyId: string) {
    return this.prisma.db.orm.visitors_db.User.where({ isActive: true, companyId });
  }

  async findAll(companyId: string, page: number = 1, limit: number = 10) {
    const offset = (page - 1) * limit;
    const [rows, { total }] = await Promise.all([
      this.users(companyId)
        .orderBy((u) => u.createdAt.desc())
        .limit(limit)
        .offset(offset)
        .select(...PUBLIC_FIELDS)
        .include('profile', (p) => p.select('id', 'name'))
        .include('company', (c) => c.select('id', 'name'))
        .all(),
      this.users(companyId).aggregate((a) => ({ total: a.count() })),
    ]);
    const departments = await departmentsByUser(this.prisma, rows.map((u) => u.id));
    const data = rows.map((u) => ({ ...u, departments: departments.get(u.id) ?? [] }));
    const totalPages = Math.ceil(total / limit);
    return { data, meta: { total, page, limit, totalPages, hasNextPage: page < totalPages, hasPrevPage: page > 1 } };
  }

  async findOne(companyId: string, id: string) {
    const user = await this.users(companyId)
      .where({ id })
      .select(...PUBLIC_FIELDS)
      .include('profile', (p) => p.select('id', 'name'))
      .include('company', (c) => c.select('id', 'name'))
      .first();
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    const departments = (await departmentsByUser(this.prisma, [user.id])).get(user.id) ?? [];
    return { ...user, departments };
  }

  // Nombre del perfil (ADMIN, PROPIETARIO, CONSERJE...) o null si no existe / no tiene
  private async getProfileName(profileId: string | null | undefined): Promise<string | null> {
    if (!profileId) return null;
    const profile = await this.prisma.db.orm.visitors_db.Profile
      .where({ id: profileId, isActive: true })
      .first();
    return profile?.name ?? null;
  }

  // Verifica que el usuario objetivo sea de la empresa y que quien actúa pueda administrarlo.
  // Devuelve el perfil actual del usuario.
  private async assertCanManageUser(companyId: string, id: string, actorRole: string) {
    const target = await this.users(companyId).where({ id }).select('id', 'profileId').first();
    if (!target) {
      throw new NotFoundException('Usuario no encontrado');
    }
    const profileName = await this.getProfileName(target.profileId);
    assertCanManageProfile(actorRole, profileName);
    return { profileName };
  }

  async update(companyId: string, id: string, dto: UpdateUserDto, actorRole: string) {
    const { username, password, profileId, departmentIds } = dto;

    const current = await this.assertCanManageUser(companyId, id, actorRole);
    let effectiveProfile = current.profileName;
    if (profileId !== undefined) {
      const newProfileName = await this.getProfileName(profileId);
      if (!newProfileName) {
        throw new HttpException('Debes asignar un perfil válido', 400);
      }
      assertCanManageProfile(actorRole, newProfileName);
      effectiveProfile = newProfileName;
    }

    // Departamentos: si no se envían se conservan los actuales. Un PROPIETARIO necesita al menos uno.
    const newDepartmentIds =
      departmentIds !== undefined ? await normalizeDepartmentIds(this.prisma, companyId, departmentIds) : undefined;
    const finalDepartmentIds =
      newDepartmentIds ??
      (await this.prisma.db.orm.visitors_db.UserDepartment.where({ userId: id }).all()).map((r) => r.departmentId);
    if (isOwner(effectiveProfile) && finalDepartmentIds.length === 0) {
      throw new HttpException('Un usuario PROPIETARIO debe tener al menos un departamento asignado', 400);
    }

    if (username !== undefined) {
      if (!username.trim()) {
        throw new HttpException('El nombre de usuario no puede estar vacío', 400);
      }
      // El username es único en todo el sistema (se usa para iniciar sesión)
      const existing = await this.prisma.db.orm.visitors_db.User
        .where((u) => u.username.eq(username))
        .first();
      if (existing && existing.id !== id) {
        throw new ConflictException('El nombre de usuario ya está en uso');
      }
    }
    if (password !== undefined && password.length < 6) {
      throw new HttpException('La contraseña debe tener al menos 6 caracteres', 400);
    }

    const data = {
      ...(username !== undefined && { username: username.trim() }),
      ...(password !== undefined && { password: await bcrypt.hash(password, 10) }),
      ...(profileId !== undefined && { profileId }),
    };
    if (Object.keys(data).length === 0 && newDepartmentIds === undefined) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }

    if (Object.keys(data).length > 0) {
      const updated = await this.users(companyId).where({ id }).update(data);
      if (!updated) {
        throw new NotFoundException('Usuario no encontrado');
      }
    }
    if (newDepartmentIds !== undefined) {
      await setUserDepartments(this.prisma, id, newDepartmentIds);
    }
    return this.findOne(companyId, id);
  }

  // Eliminar usuario (soft delete): pierde el acceso de inmediato
  async remove(companyId: string, id: string, currentUserId: string, actorRole: string) {
    if (id === currentUserId) {
      throw new HttpException('No puedes eliminar tu propio usuario', 400);
    }
    await this.assertCanManageUser(companyId, id, actorRole);
    const deleted = await this.users(companyId).where({ id }).update({ isActive: false });
    if (!deleted) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return { message: 'Usuario eliminado correctamente', id };
  }
}
