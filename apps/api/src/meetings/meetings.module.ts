import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MeetingsController } from './meetings.controller';
import { MeetingsRepository } from './meetings.repository';
import { RecordingsController } from './recordings.controller';
import { RecordingsUploadService } from './recordings-upload.service';

@Module({
  imports: [AuthModule],
  controllers: [MeetingsController, RecordingsController],
  providers: [MeetingsRepository, JwtAuthGuard, RecordingsUploadService],
})
export class MeetingsModule {}
