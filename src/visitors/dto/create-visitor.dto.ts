export class CreateVisitorDto {
  name: string;
  run: string;
  paternal_lastname: string;
  maternal_lastname: string;
  departmentId: string; // UUID del departamento que recibe la visita (un PROPIETARIO solo puede usar los suyos)
  // The company is not sent: it is always the authenticated user's company
  access_date: string; // YYYY-MM-DD → fecha de ingreso (inicio de la visita)
  end_date?: string; // YYYY-MM-DD → fecha de término (períodos / arriendos). Solo en empresas que lo permiten; por defecto = access_date
  access_hour: string; // HH:mm:ss → hora de llegada
  uses_card?: boolean; // ¿se le entregará tarjeta al ingresar? Por defecto: true. Si es false, en portería no se asigna tarjeta
}
