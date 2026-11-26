import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { OWNER_ROLE } from 'src/common/profile-rules';

// Todo se filtra por la empresa del usuario autenticado (@CurrentUser('companyId'))
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Post()
  create(@Body() dto: CreateDepartmentDto, @CurrentUser('companyId') companyId: string) {
    return this.departmentsService.create(companyId, dto);
  }

  // CONSERJE y PROPIETARIO también pueden listar (solo lectura). El PROPIETARIO ve únicamente sus departamentos.
  @Get()
  @Roles('ADMIN', 'CONSERJE', OWNER_ROLE)
  findAll(
    @CurrentUser('companyId') companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('profile') role: string,
  ) {
    return this.departmentsService.findAll(companyId, userId, role);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('companyId') companyId: string) {
    return this.departmentsService.findOne(companyId, id);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.departmentsService.update(companyId, id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('companyId') companyId: string) {
    return this.departmentsService.remove(companyId, id);
  }
}
