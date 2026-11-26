import { Module } from '@nestjs/common';
import { VisitorsService } from './visitors.service';
import { VisitorsController } from './visitors.controller';
import { VisitorsScheduler } from './visitors.scheduler';

@Module({
  controllers: [VisitorsController],
  // VisitorsScheduler: cierre automático a las 00:00 de las visitas en que la persona no llegó
  providers: [VisitorsService, VisitorsScheduler],
})
export class VisitorsModule {}
