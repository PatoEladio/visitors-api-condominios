// Todos los campos son opcionales: solo se actualiza lo que venga en el body.
export class EditVisitorDto {
  name?: string;
  run?: string;
  paternal_lastname?: string; // debe venir junto con maternal_lastname
  maternal_lastname?: string; // debe venir junto con paternal_lastname
  departmentId?: string; // UUID del departamento
  access_date?: string; // YYYY-MM-DD
  end_date?: string | null; // YYYY-MM-DD → fecha de término (vacío / null = un solo día)
  access_hour?: string; // HH:mm:ss → hora de llegada
  uses_card?: boolean; // ¿se le entregará tarjeta? No se puede cambiar una vez que la visita ya ingresó
}
