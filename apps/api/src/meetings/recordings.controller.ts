import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { MeetingsRepository, RecordingRow } from './meetings.repository';
import { RecordingsUploadService } from './recordings-upload.service';

@Controller('meetings/:id/recording')
@UseGuards(JwtAuthGuard)
export class RecordingsController {
  constructor(
    private readonly meetings: MeetingsRepository,
    private readonly uploads: RecordingsUploadService,
  ) {}

  @Post()
  upload(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.uploads.upload(req, req.user.id, id);
  }

  private async recording(userId: string, id: string): Promise<RecordingRow> {
    if (!isUUID(id)) throw new NotFoundException();
    const recording = await this.meetings.findRecording(userId, id);
    if (!recording) throw new NotFoundException();
    return recording;
  }

  @Get()
  async metadata(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const recording = await this.recording(req.user.id, id);
    res.setHeader('Cache-Control', 'private, no-store');
    return {
      originalName: recording.original_name,
      sizeBytes: Number(recording.size_bytes),
      transcriptionStatus: recording.transcription_status,
    };
  }

  @Get('file')
  async file(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const recording = await this.recording(req.user.id, id);
    if (
      !/^recordings\/[0-9a-f-]{36}\.mp4$/i.test(recording.storage_key) ||
      !process.env.RECORDINGS_DIR
    )
      throw new NotFoundException();
    const handle = await open(
      join(process.env.RECORDINGS_DIR, recording.storage_key),
      'r',
    ).catch(() => {
      throw new NotFoundException();
    });
    const stat = await handle.stat().catch(async () => {
      await handle.close();
      throw new NotFoundException();
    });
    if (!stat.isFile() || stat.size !== Number(recording.size_bytes)) {
      await handle.close();
      throw new NotFoundException();
    }
    const size = stat.size;
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Accept-Ranges', 'bytes');
    let start = 0;
    let end = size - 1;
    const range = req.headers.range;
    if (range && !range.includes(',')) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match && (match[1] || match[2])) {
        if (!match[1]) start = Math.max(size - Number(match[2]), 0);
        else start = Number(match[1]);
        if (match[1] && match[2]) end = Math.min(Number(match[2]), end);
        if (
          start >= size ||
          start > end ||
          (!match[1] && Number(match[2]) === 0)
        ) {
          await handle.close();
          res.status(416).setHeader('Content-Range', `bytes */${size}`);
          res.end();
          return;
        }
        res
          .status(206)
          .setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      }
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', end - start + 1);
    if (download === '1') {
      const safe = recording.original_name.replace(/[^\x20-\x7e]|["\\]/g, '_');
      const encoded = encodeURIComponent(recording.original_name).replace(
        /['()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safe}"; filename*=UTF-8''${encoded}`,
      );
    }
    if (req.method === 'HEAD') {
      await handle.close();
      res.end();
      return;
    }
    const stream = handle.createReadStream({ start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => {
      stream.destroy();
    });
    stream.pipe(res);
  }
}
