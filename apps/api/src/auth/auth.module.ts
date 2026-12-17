import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CqrsModule } from '@nestjs/cqrs';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { UsersModule } from '../users/users.module';
import { LoginHandler } from './commands/login.handler';
import { RegisterHandler } from './commands/register.handler';
import { JwtAuthGuard } from './jwt-auth.guard';

@Module({
  imports: [
    CqrsModule,
    UsersModule,
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret || Buffer.byteLength(secret) < 32) {
          throw new Error('JWT_SECRET must be at least 32 bytes');
        }
        return { secret, signOptions: { expiresIn: '1h' } };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, LoginHandler, RegisterHandler, JwtAuthGuard],
  exports: [JwtModule],
})
export class AuthModule {}
