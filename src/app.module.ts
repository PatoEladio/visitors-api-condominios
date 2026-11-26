import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module.js';
import { ProfilesModule } from './profiles/profiles.module';
import { AuthModule } from './auth/auth.module';
import { VisitorsModule } from './visitors/visitors.module';
import { DepartmentsModule } from './departments/departments.module';
import { BlacklistModule } from './blacklist/blacklist.module';
import { BooklogModule } from './booklog/booklog.module';
import { UsersModule } from './users/users.module';
import { CompaniesModule } from './companies/companies.module';

@Module({
  imports: [
    PrismaModule,
    ProfilesModule,
    AuthModule,
    VisitorsModule,
    DepartmentsModule,
    BlacklistModule,
    BooklogModule,
    UsersModule,
    CompaniesModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule { }
