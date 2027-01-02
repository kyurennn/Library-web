import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { BookReservationsModule } from './book-reservations/book-reservations.module';
import { BooksModule } from './books/books.module';
import { CategoriesModule } from './categories/categories.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { EventsModule } from './events/events.module';
import { FriendsModule } from './friends/friends.module';
import { LibraryModule } from './library/library.module';
import { LoansModule } from './loans/loans.module';
import { LocationsModule } from './locations/locations.module';
import { MembersModule } from './members/members.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PresenceModule } from './presence/presence.module';
import { RoomsModule } from './rooms/rooms.module';
import { ReservationsModule } from './reservations/reservations.module';
import { SavedBooksModule } from './saved-books/saved-books.module';
import { StaffModule } from './staff/staff.module';
import { UploadsModule } from './uploads/uploads.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { validateEnv } from './config/env.validation';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Batas umum 120 permintaan/menit per IP; login punya batas lebih ketat sendiri.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    AuthModule,
    AiModule,
    BooksModule,
    BookReservationsModule,
    CategoriesModule,
    EventsModule,
    FriendsModule,
    LibraryModule,
    LoansModule,
    LocationsModule,
    MembersModule,
    NotificationsModule,
    PresenceModule,
    RoomsModule,
    ReservationsModule,
    SavedBooksModule,
    StaffModule,
    DashboardModule,
    UploadsModule,
  ],
  controllers: [HealthController],
  providers: [
    // Urutan penting: throttle -> wajib login -> cek peran
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
