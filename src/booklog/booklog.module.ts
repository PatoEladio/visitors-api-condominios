import { Module } from '@nestjs/common';
import { BooklogService } from './booklog.service';
import { BooklogController } from './booklog.controller';

@Module({
  providers: [BooklogService],
  controllers: [BooklogController],
  exports: [BooklogService],
})
export class BooklogModule {}

