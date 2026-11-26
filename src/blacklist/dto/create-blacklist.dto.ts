export class CreateBlacklistDto {
  name: string;
  run: string;
  reason: string;
  // La empresa y el creador se toman del usuario autenticado (token JWT)
}
