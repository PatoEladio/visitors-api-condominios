import { ForbiddenException } from '@nestjs/common';

// Perfiles del condominio:
//   SUPERADMIN
//   ADMIN   administra el condominio: departamentos, usuarios, accesos y reportes
//   PROPIETARIO   propietario de uno o más departamentos: crea los accesos (visitas) de sus departamentos
//   CONSERJE valida los ingresos y salidas en portería
export const OWNER_ROLE = 'PROPIETARIO';

// Perfiles que cada rol puede asignar / administrar:
// SUPERADMIN: todos. ADMIN: todos menos SUPERADMIN. PROPIETARIO y CONSERJE: ninguno.
const MANAGEABLE_PROFILES: Record<string, string[] | 'ALL'> = {
  SUPERADMIN: 'ALL',
  ADMIN: ['ADMIN', OWNER_ROLE, 'CONSERJE'],
};

export function canManageProfile(actorRole: string | null | undefined, profileName: string | null | undefined): boolean {
  const allowed = MANAGEABLE_PROFILES[String(actorRole || '').toUpperCase()];
  if (allowed === 'ALL') return true;
  if (!allowed || !profileName) return false;
  return allowed.includes(profileName.toUpperCase());
}

export function assertCanManageProfile(actorRole: string | null | undefined, profileName: string | null | undefined) {
  if (!canManageProfile(actorRole, profileName)) {
    const role = String(actorRole || '').toUpperCase();
    throw new ForbiddenException(
      role === 'ADMIN'
        ? 'Solo un SUPERADMIN puede administrar usuarios SUPERADMIN'
        : 'No tienes permisos para administrar usuarios con este perfil',
    );
  }
}

export const isOwner = (role: string | null | undefined) => String(role || '').toUpperCase() === OWNER_ROLE;
