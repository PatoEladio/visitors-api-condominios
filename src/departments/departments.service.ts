import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { isOwner } from 'src/common/profile-rules';

// Todos los métodos trabajan solo con departamentos de la empresa del usuario autenticado
@Injectable()
export class DepartmentsService {
  constructor(private readonly prisma: PrismaService) {}

  // Departamentos activos (soft delete) de la empresa
  private departments(companyId: string) {
    return this.prisma.db.orm.visitors_db.Department.where({ isActive: true, companyId });
  }

  async create(companyId: string, dto: CreateDepartmentDto) {
    const name = dto.name?.trim();
    if (!name) {
      throw new HttpException('Debes ingresar el nombre del departamento', 400);
    }
    // El nombre no se repite dentro del condominio
    const pattern = name.replace(/[\\%_]/g, (c) => `\\${c}`);
    const duplicated = await this.departments(companyId)
      .where((d) => d.name.ilike(pattern))
      .first();
    if (duplicated) {
      throw new HttpException('Ya existe un departamento con ese nombre', 409);
    }
    return this.prisma.db.orm.visitors_db.Department.create({
      name,
      location: dto.location?.trim() ?? '',
      companyId,
    });
  }

  // El PROPIETARIO solo ve los departamentos que tiene asignados; los demás perfiles ven todos
  async findAll(companyId: string, userId: string, role: string) {
    if (isOwner(role)) {
      const ids = await this.userDepartmentIds(userId);
      if (ids.length === 0) return [];
      return this.departments(companyId)
        .where((d) => d.id.in(ids))
        .orderBy((d) => d.name.asc())
        .all();
    }
    return this.departments(companyId)
      .orderBy((d) => d.name.asc())
      .all();
  }

  // Ids de los departamentos asignados a un usuario
  async userDepartmentIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.db.orm.visitors_db.UserDepartment.where({ userId }).all();
    return rows.map((r) => r.departmentId);
  }

  async findOne(companyId: string, id: string) {
    const department = await this.departments(companyId).where({ id }).first();
    if (!department) {
      throw new NotFoundException('Departamento no encontrado');
    }
    return department;
  }

  async update(companyId: string, id: string, dto: UpdateDepartmentDto) {
    if (dto.name !== undefined && !dto.name.trim()) {
      throw new HttpException('El nombre del departamento no puede estar vacío', 400);
    }
    const data = {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.location !== undefined && { location: dto.location.trim() }),
    };
    if (Object.keys(data).length === 0) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }
    const department = await this.departments(companyId).where({ id }).update(data);
    if (!department) {
      throw new NotFoundException('Departamento no encontrado');
    }
    return department;
  }

  // Eliminar departamento (soft delete). Se quita de los usuarios que lo tenían asignado.
  async remove(companyId: string, id: string) {
    const department = await this.departments(companyId).where({ id }).update({ isActive: false });
    if (!department) {
      throw new NotFoundException('Departamento no encontrado');
    }
    await this.prisma.db.orm.visitors_db.UserDepartment.where({ departmentId: id }).deleteAll();
    return { message: 'Departamento eliminado correctamente', id };
  }
}
