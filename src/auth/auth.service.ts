import { Injectable, UnauthorizedException, ConflictException, HttpException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from 'src/prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { assertCanManageProfile, isOwner } from 'src/common/profile-rules';
import { departmentsByUser, normalizeDepartmentIds, setUserDepartments } from 'src/common/user-departments';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) { }

  // El usuario nuevo queda siempre en la empresa de quien lo crea
  async register(dto: RegisterDto, companyId: string, creatorRole: string) {
    if (!dto.password || !dto.username) {
      throw new HttpException('Debes ingresar el body correctamente', 400);
    }
    if (!dto.profileId) {
      throw new HttpException('Debes asignar un perfil al usuario', 400);
    }

    // El perfil debe existir y estar activo
    const profile = await this.prisma.db.orm.visitors_db.Profile
      .where({ id: dto.profileId, isActive: true })
      .first();
    if (!profile) {
      throw new HttpException('El perfil seleccionado no existe', 400);
    }
    // ADMIN puede crear ADMIN, PROPIETARIO y CONSERJE
    assertCanManageProfile(creatorRole, profile.name);

    // Departamentos del usuario (uno o más). El PROPIETARIO necesita al menos uno para poder crear accesos.
    const departmentIds = await normalizeDepartmentIds(this.prisma, companyId, dto.departmentIds ?? []);
    if (isOwner(profile.name) && departmentIds.length === 0) {
      throw new HttpException('Un usuario PROPIETARIO debe tener al menos un departamento asignado', 400);
    }

    // Verificar si el username ya existe
    const existing = await this.prisma.db.orm.visitors_db.User
      .where((u) => u.username.eq(dto.username))
      .first();

    if (existing) {
      throw new ConflictException('El nombre de usuario ya está en uso');
    }

    // Hashear la contraseña
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Crear el usuario
    const user = await this.prisma.db.orm.visitors_db.User.create({
      username: dto.username,
      password: hashedPassword,
      profileId: dto.profileId,
      companyId,
    });
    await setUserDepartments(this.prisma, user.id, departmentIds);
    const departments = (await departmentsByUser(this.prisma, [user.id])).get(user.id) ?? [];

    return {
      message: 'Usuario registrado exitosamente',
      user: {
        id: user.id,
        username: user.username,
        created_at: user.createdAt,
        profile: { id: profile.id, name: profile.name },
        departments,
      },
    };
  }

  async login(dto: LoginDto) {
    if (!dto.password || !dto.username) {
      throw new HttpException('Debes ingresar el body correctamente', 400);
    }

    // Buscar usuario por username e incluir el perfil
    const user = await this.prisma.db.orm.visitors_db.User
      .where((u) => u.username.eq(dto.username))
      .where({ isActive: true }) // usuarios eliminados no pueden iniciar sesión
      .include('profile')
      .first();

    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // Verificar contraseña
    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    // La app funciona por empresa: un usuario sin empresa no puede operar
    if (!user.companyId) {
      throw new UnauthorizedException('El usuario no tiene una empresa asignada. Contacta al administrador.');
    }
    const company = await this.prisma.db.orm.visitors_db.Company
      .where({ id: user.companyId, isActive: true })
      .select('id', 'name', 'cardsEnabled', 'requiresApproval', 'allowsDateRange')
      .first();
    if (!company) {
      throw new UnauthorizedException('La empresa está deshabilitada. Contacta al administrador.');
    }

    const profileName = user.profile?.name ?? null;

    // Generar JWT incluyendo el rol/profile en el payload
    const payload = {
      sub: user.id,
      username: user.username,
      profile: profileName,
    };
    const access_token = await this.jwtService.signAsync(payload);
    const departments = (await departmentsByUser(this.prisma, [user.id])).get(user.id) ?? [];

    return {
      access_token,
      user: {
        id: user.id,
        username: user.username,
        profile: user.profile
          ? {
            id: user.profile.id,
            name: user.profile.name,
          }
          : null,
        departments,
        company: {
          id: company.id,
          name: company.name,
          cardsEnabled: company.cardsEnabled,
          requiresApproval: company.requiresApproval,
          allowsDateRange: company.allowsDateRange,
        },
      },
    };
  }

  // Datos actuales del usuario autenticado y de su empresa (incluye la configuración de la empresa).
  // El frontend lo consulta al cargar para reflejar cambios sin tener que volver a iniciar sesión.
  async me(userId: string) {
    const user = await this.prisma.db.orm.visitors_db.User
      .where({ id: userId, isActive: true })
      .include('profile', (p) => p.select('id', 'name'))
      .include('company', (c) => c.select('id', 'name', 'cardsEnabled', 'requiresApproval', 'allowsDateRange'))
      .first();
    if (!user || !user.company) {
      throw new UnauthorizedException('Usuario no encontrado');
    }
    return {
      id: user.id,
      username: user.username,
      profile: user.profile ? { id: user.profile.id, name: user.profile.name } : null,
      departments: (await departmentsByUser(this.prisma, [user.id])).get(user.id) ?? [],
      company: {
        id: user.company.id,
        name: user.company.name,
        cardsEnabled: user.company.cardsEnabled,
        requiresApproval: user.company.requiresApproval,
        allowsDateRange: user.company.allowsDateRange,
      },
    };
  }
}
