import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UploadsModule } from '../uploads/uploads.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AvatarController, AvatarService } from './avatar';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    PassportModule,
    UploadsModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET as string,
        signOptions: { expiresIn: (process.env.JWT_EXPIRES_IN ?? '8h') as never },
      }),
    }),
  ],
  controllers: [AuthController, AvatarController],
  providers: [AuthService, AvatarService, JwtStrategy],
})
export class AuthModule {}
