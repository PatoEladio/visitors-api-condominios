// Todos los campos son opcionales: solo se actualiza lo que venga en el body.
export class UpdateCompanyDto {
  name?: string;
  location?: string;
  pageUrl?: string;
  photoUrl?: string;
  isActive?: boolean; // true para reactivar una empresa desactivada
  requiresApproval?: boolean; // ¿las visitas requieren aprobación de SEGURIDAD?
  allowsDateRange?: boolean; // ¿las visitas pueden valer por un período (inicio y término)?
  cardsEnabled?: boolean; // ¿entrega tarjetas de acceso en portería? (false para condominios)
}
