import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MeetingsController } from './meetings.controller';
import { MeetingsRepository } from './meetings.repository';

@Module({
  imports: [AuthModule],
  controllers: [MeetingsController],
  providers: [MeetingsRepository, JwtAuthGuard],
})
export class MeetingsModule {}
