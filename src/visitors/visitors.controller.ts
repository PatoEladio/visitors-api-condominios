import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { VisitorsService } from './visitors.service';
import { UpdateVisitorDTO } from './dto/UpdateVisitor.dto';
import { CreateVisitorDto } from './dto/create-visitor.dto';
import { EditVisitorDto } from './dto/edit-visitor.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { OWNER_ROLE } from 'src/common/profile-rules';

// Todo se filtra por la empresa del usuario autenticado (@CurrentUser('companyId'))
@Controller('visitors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'CONSERJE') // por defecto
export class VisitorsController {
  constructor(private readonly visitorsService: VisitorsService) { }

  // Crear accesos: ADMIN y PROPIETARIO (el PROPIETARIO solo en sus departamentos). Editar y eliminar: solo ADMIN.
  // CONSERJE solo consulta y valida.
  @Post()
  @Roles('ADMIN', OWNER_ROLE)
  async create(
    @Body() dto: CreateVisitorDto,
    @CurrentUser('userId') userId: string,
    @CurrentUser('companyId') companyId: string,
    @CurrentUser('profile') role: string,
  ) {
    return this.visitorsService.create(companyId, dto, userId, role);
  }

  @Get('getTotalQty')
  async getTotalQuantity(@CurrentUser('companyId') companyId: string) {
    return this.visitorsService.getTotalQuantity(companyId);
  }

  // El PROPIETARIO también ve el listado, pero solo los accesos de sus departamentos
  @Get('/findAllByDate')
  @Roles('ADMIN', 'CONSERJE', OWNER_ROLE)
  getAll(
    @CurrentUser('companyId') companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('profile') role: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
    return this.visitorsService.findAllByDate(
      companyId, startDate, endDate, pageNum, limitNum, search, status, { userId, role },
    );
  }

  // Reporte por rango de fechas: GET /visitors/report?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
  @Get('/report')
  @Roles('ADMIN')
  report(
    @CurrentUser('companyId') companyId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.visitorsService.report(companyId, startDate, endDate);
  }

  @Get('/getTodayQty')
  async getTodayQty(@CurrentUser('companyId') companyId: string) {
    return this.visitorsService.getTodayTotalQuantity(companyId);
  }

  @Get('/getInsideQty')
  async getInsideQty(@CurrentUser('companyId') companyId: string) {
    return this.visitorsService.getPersonsInsideQty(companyId);
  }

  @Get('/lastVisitors')
  async lastVisitors(@CurrentUser('companyId') companyId: string) {
    return this.visitorsService.getFiveRecentVisitors(companyId);
  }

  // Paso 1 de portería: GET /visitors/check?run=12345678-9
  // Indica si tiene visita hoy, si corresponde ENTRY o EXIT y las tarjetas disponibles. No modifica nada.
  @Get('/check')
  check(@Query('run') run: string, @CurrentUser('companyId') companyId: string) {
    return this.visitorsService.check(companyId, run);
  }

  // Paso 2 de portería: PUT /visitors/validate { run, cardNumber }
  // Entrada: registra arrivalHour (y asigna tarjeta si corresponde). Salida: registra exitHour y libera la tarjeta.
  @Put('/validate')
  validate(@Body() dto: UpdateVisitorDTO, @CurrentUser('companyId') companyId: string) {
    return this.visitorsService.validate(companyId, dto.run, dto.cardNumber);
  }

  // Las rutas con :id van al final para no capturar las rutas fijas de arriba
  @Get(':id')
  @Roles('ADMIN', 'CONSERJE', OWNER_ROLE)
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('companyId') companyId: string,
    @CurrentUser('userId') userId: string,
    @CurrentUser('profile') role: string,
  ) {
    return this.visitorsService.findOne(companyId, id, { userId, role });
  }

  @Put(':id')
  @Roles('ADMIN')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditVisitorDto,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.visitorsService.update(companyId, id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('companyId') companyId: string) {
    return this.visitorsService.remove(companyId, id);
  }
}
