export class CreateDepartmentDto {
  name: string; // ej. "Depto 101"
  location?: string; // ej. "Torre A, piso 1" (opcional)
  // La empresa no se envía: siempre es la del usuario autenticado
}
