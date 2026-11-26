import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { CurrentUser } from './decorators/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // Solo el ADMIN registra usuarios (PROPIETARIO y CONSERJE no pueden). Requiere autenticación con JWT.
  @Post('register')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  register(
    @Body() dto: RegisterDto,
    @CurrentUser('companyId') companyId: string,
    @CurrentUser('profile') profile: string,
  ) {
    return this.authService.register(dto, companyId, profile);
  }

  // Usuario autenticado + su empresa (cualquier perfil)
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser('userId') userId: string) {
    return this.authService.me(userId);
  }

  // Login público
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }
}
