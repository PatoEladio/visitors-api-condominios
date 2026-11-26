// Body de PUT /visitors/validate
export class UpdateVisitorDTO {
  run: string;         // RUN leído del QR de la cédula
  cardNumber?: number; // tarjeta asignada (1..10): obligatoria para la entrada, no se usa en la salida
}
