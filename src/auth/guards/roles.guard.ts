import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Si la ruta o clase no especifica @Roles(...), no se restringe por rol
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user || !user.profile) {
      throw new ForbiddenException('No tienes un perfil asignado para acceder a este recurso');
    }

    // Normalizar a mayúsculas para comparar de forma segura (ej: "Admin" o "ADMIN")
    const userRole = String(user.profile).toUpperCase();
    // SUPERADMIN tiene además todos los permisos de ADMIN dentro de su empresa
    const effectiveRoles = userRole === 'SUPERADMIN' ? ['SUPERADMIN', 'ADMIN'] : [userRole];
    const allowed = requiredRoles.some((role) => effectiveRoles.includes(role.toUpperCase()));

    if (!allowed) {
      throw new ForbiddenException(`No tienes permisos suficientes (Rol requerido: ${requiredRoles.join(', ')})`);
    }

    return true;
  }
}

