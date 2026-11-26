import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateBlacklistDto } from './dto/create-blacklist.dto';
import { UpdateBlacklistDto } from './dto/update-blacklist.dto';

// Todos los métodos trabajan solo con la lista negra de la empresa del usuario autenticado
@Injectable()
export class BlacklistService {
  constructor(private readonly prisma: PrismaService) {}

  // Registros activos (soft delete) de la empresa
  private blacklist(companyId: string) {
    return this.prisma.db.orm.visitors_db.Blacklist.where({ isActive: true, companyId });
  }

  create(companyId: string, dto: CreateBlacklistDto, userId: string) {
    return this.prisma.db.orm.visitors_db.Blacklist.create({
      name: dto.name,
      run: dto.run,
      reason: dto.reason,
      companyId,
      createdBy: userId,
    });
  }

  findAll(companyId: string) {
    return this.blacklist(companyId)
      .orderBy((b) => b.createdAt.desc())
      .include('creator', (u) => u.select('id', 'username'))
      .all();
  }

  async findOne(companyId: string, id: string) {
    const bl = await this.blacklist(companyId)
      .where({ id })
      .include('creator', (u) => u.select('id', 'username'))
      .first();
    if (!bl) {
      throw new NotFoundException('Registro de blacklist no encontrado');
    }
    return bl;
  }

  async update(companyId: string, id: string, dto: UpdateBlacklistDto) {
    const data = {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.run !== undefined && { run: dto.run }),
      ...(dto.reason !== undefined && { reason: dto.reason }),
    };
    if (Object.keys(data).length === 0) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }
    const bl = await this.blacklist(companyId).where({ id }).update(data);
    if (!bl) {
      throw new NotFoundException('Registro de blacklist no encontrado');
    }
    return bl;
  }

  // Eliminar registro (soft delete)
  async remove(companyId: string, id: string) {
    const bl = await this.blacklist(companyId).where({ id }).update({ isActive: false });
    if (!bl) {
      throw new NotFoundException('Registro de blacklist no encontrado');
    }
    return { message: 'Registro de blacklist eliminado correctamente', id };
  }
}
