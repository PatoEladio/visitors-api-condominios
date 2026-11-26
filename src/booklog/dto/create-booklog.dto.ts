export class CreateBooklogDto {
  action: string;     // texto de la novedad, ej. "Llegó producto afuera", "Pasa policía preguntando por..."
  visitorId?: string; // UUID del visitante (opcional: solo si la novedad tiene que ver con una visita)
  // La empresa y el creador se toman del usuario autenticado (token JWT)
}
