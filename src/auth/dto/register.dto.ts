export class RegisterDto {
  username: string;
  password: string;
  profileId: string;  // UUID del perfil (ADMIN, PROPIETARIO, CONSERJE...)
  departmentIds?: string[]; // departamentos del usuario (uno o más). Obligatorio para el perfil PROPIETARIO
  // La empresa no se envía: siempre es la de quien crea el usuario
}
