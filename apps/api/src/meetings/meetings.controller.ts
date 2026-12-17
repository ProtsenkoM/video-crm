import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { CreateMeetingDto } from './meetings.dto';
import { MeetingsRepository } from './meetings.repository';

@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class MeetingsController {
  constructor(private readonly meetings: MeetingsRepository) {}

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    input: CreateMeetingDto,
  ) {
    return this.meetings.create(request.user.id, input);
  }

  @Get()
  findAll(@Req() request: AuthenticatedRequest) {
    return this.meetings.findAll(request.user.id);
  }

  @Get(':id')
  async findOne(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    if (!isUUID(id)) throw new NotFoundException();
    const meeting = await this.meetings.findOne(request.user.id, id);
    if (!meeting) throw new NotFoundException();
    return meeting;
  }
}
