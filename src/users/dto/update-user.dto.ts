// Todos los campos son opcionales: solo se actualiza lo que venga en el body.
// La empresa no se puede cambiar: un usuario siempre pertenece a la empresa de quien lo creó.
export class UpdateUserDto {
  username?: string;
  password?: string; // se guarda hasheada
  profileId?: string | null;
  departmentIds?: string[]; // reemplaza los departamentos del usuario (uno o más)
}
