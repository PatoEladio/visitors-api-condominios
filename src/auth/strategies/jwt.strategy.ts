import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from 'src/prisma/prisma.service';

export interface JwtPayload {
  sub: string;
  username: string;
  profile?: string | null;
}

// Usuario autenticado disponible en request.user / @CurrentUser()
export interface AuthenticatedUser {
  userId: string;
  username: string;
  profile: string | null;
  companyId: string; // empresa del usuario: todos los datos se filtran por ella
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET ?? 'default_secret',
    });
  }

  // Se consulta la BD en cada petición: así un usuario eliminado (soft delete) pierde
  // el acceso de inmediato y siempre se usa su empresa actual.
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.db.orm.visitors_db.User
      .where({ id: payload.sub, isActive: true })
      .select('id', 'username', 'companyId')
      .first();

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado o deshabilitado');
    }
    if (!user.companyId) {
      throw new UnauthorizedException('El usuario no tiene una empresa asignada');
    }
    // Si la empresa fue desactivada, sus usuarios pierden el acceso de inmediato
    const company = await this.prisma.db.orm.visitors_db.Company
      .where({ id: user.companyId, isActive: true })
      .select('id')
      .first();
    if (!company) {
      throw new UnauthorizedException('La empresa del usuario está deshabilitada');
    }

    return {
      userId: user.id,
      username: user.username,
      profile: payload.profile ?? null,
      companyId: user.companyId,
    };
  }
}
