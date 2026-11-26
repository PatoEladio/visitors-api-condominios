import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { BooklogService } from './booklog.service';
import { CreateBooklogDto } from './dto/create-booklog.dto';
import { UpdateBooklogDto } from './dto/update-booklog.dto';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';

// Todo se filtra por la empresa del usuario autenticado (@CurrentUser('companyId'))
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'CONSERJE')
@Controller('booklog')
export class BooklogController {
  constructor(private readonly service: BooklogService) {}

  @Post()
  create(
    @Body() dto: CreateBooklogDto,
    @CurrentUser('userId') userId: string,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.service.create(companyId, dto, userId);
  }

  // GET /booklog?date=YYYY-MM-DD → novedades de ese día (sin date: todas)
  @Get()
  findAll(@CurrentUser('companyId') companyId: string, @Query('date') date?: string) {
    return this.service.findAll(companyId, date);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('companyId') companyId: string) {
    return this.service.findOne(companyId, id);
  }

  // Editar y eliminar registros de bitácora: solo ADMIN
  @Put(':id')
  @Roles('ADMIN')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBooklogDto,
    @CurrentUser('companyId') companyId: string,
  ) {
    return this.service.update(companyId, id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('companyId') companyId: string) {
    return this.service.remove(companyId, id);
  }
}
