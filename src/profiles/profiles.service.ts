import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) { }

  // Solo perfiles no eliminados (soft delete)
  private get profiles() {
    return this.prisma.db.orm.visitors_db.Profile.where({ isActive: true });
  }

  async findAll(page: number = 1, limit: number = 10) {
    const offset = (page - 1) * limit;

    const [data, { total }] = await Promise.all([
      this.profiles
        .orderBy((p) => p.createdAt.desc())
        .limit(limit)
        .offset(offset)
        .all(),
      this.profiles.aggregate((a) => ({
        total: a.count(),
      })),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async update(id: string, dto: UpdateProfileDto) {
    if (dto.name === undefined) {
      throw new HttpException('No se enviaron campos para actualizar', 400);
    }
    const profile = await this.profiles.where({ id }).update({ name: dto.name });
    if (!profile) {
      throw new NotFoundException('Perfil no encontrado');
    }
    return profile;
  }

  // Eliminar perfil (soft delete). No se permite si hay usuarios activos con este perfil.
  async remove(id: string) {
    const inUse = await this.prisma.db.orm.visitors_db.User
      .where({ profileId: id, isActive: true })
      .first();
    if (inUse) {
      throw new HttpException('No se puede eliminar el perfil: hay usuarios activos que lo tienen asignado', 400);
    }
    const profile = await this.profiles.where({ id }).update({ isActive: false });
    if (!profile) {
      throw new NotFoundException('Perfil no encontrado');
    }
    return { message: 'Perfil eliminado correctamente', id };
  }
}
