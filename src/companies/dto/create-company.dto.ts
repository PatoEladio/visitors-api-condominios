// Al crear una empresa se crea también su primer usuario ADMIN
export class CreateCompanyDto {
  name: string;
  location: string;
  pageUrl?: string;
  photoUrl?: string;
  requiresApproval?: boolean; // ¿las visitas requieren aprobación de SEGURIDAD? Por defecto true; false para condominios
  allowsDateRange?: boolean; // ¿las visitas pueden valer por un período (inicio y término)? Por defecto false; true para condominios
  cardsEnabled?: boolean; // ¿entrega tarjetas de acceso en portería? Por defecto true (empresas); false para condominios
  admin: {
    username: string;
    password: string;
  };
}
