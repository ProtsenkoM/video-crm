import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import Busboy from 'busboy';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, open, readdir, rename, stat, unlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import type { Request } from 'express';
import { isUUID } from 'class-validator';
import { MeetingsRepository } from './meetings.repository';

const MAX_SIZE = 1_000_000_000;
const MAX_UPLOADS = 3;
const MULTIPART_ALLOWANCE = 1024 * 1024;
const exec = promisify(execFile);

@Injectable()
export class RecordingsUploadService implements OnModuleInit, OnModuleDestroy {
  private readonly active = new Set<string>();
  private sweepTimer?: NodeJS.Timeout;
  private sweeping = false;
  private probes = 0;

  constructor(private readonly meetings: MeetingsRepository) {}

  onModuleInit() {
    void this.sweep();
    this.sweepTimer = setInterval(
      () => {
        void this.sweep();
      },
      60 * 60 * 1000,
    );
    this.sweepTimer.unref();
  }

  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  private async sweep() {
    const root = process.env.RECORDINGS_DIR;
    if (!root || this.sweeping) return;
    this.sweeping = true;
    try {
      await this.meetings.checkConnection();
      for (const directory of ['tmp', 'recordings']) {
        const dir = join(root, directory);
        const entries = await readdir(dir, { withFileTypes: true }).catch(
          () => [],
        );
        for (const entry of entries) {
          const match =
            /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(upload|mp4)$/i.exec(
              entry.name,
            );
          if (
            !entry.isFile() ||
            !match ||
            (directory === 'tmp'
              ? match[2] !== 'upload'
              : match[2] !== 'mp4') ||
            this.active.has(match[1])
          )
            continue;
          const path = join(dir, entry.name);
          const info = await stat(path).catch(() => undefined);
          if (
            !info ||
            Date.now() - info.mtimeMs < 24 * 60 * 60 * 1000 ||
            this.active.has(match[1])
          )
            continue;
          // A database error must prevent deletion: the file may have been published.
          if (
            directory === 'recordings' &&
            (await this.meetings.recordingKeyExists(`recordings/${entry.name}`))
          )
            continue;
          if (!this.active.has(match[1]))
            await unlink(path).catch(() => undefined);
        }
      }
    } catch {
      // Retry on the next sweep; keep files when their status is uncertain.
    } finally {
      this.sweeping = false;
    }
  }

  async upload(req: Request, userId: string, meetingId: string) {
    if (!isUUID(meetingId) || !(await this.meetings.findOne(userId, meetingId)))
      throw new NotFoundException();
    if (await this.meetings.findRecording(userId, meetingId))
      throw new ConflictException('A recording already exists');
    if (req.aborted || req.destroyed)
      throw new BadRequestException('Upload was interrupted');
    const root = process.env.RECORDINGS_DIR;
    if (!root)
      throw new ServiceUnavailableException(
        'Recording storage is not configured',
      );
    const temporary = join(root, 'tmp');
    const permanent = join(root, 'recordings');
    if (this.active.size >= MAX_UPLOADS)
      throw new ServiceUnavailableException('Too many uploads; try again');
    const id = randomUUID();
    const tempPath = join(temporary, `${id}.upload`);
    const key = `recordings/${id}.mp4`;
    const finalPath = join(root, key);
    let finalOwned = false;
    let tempOwned = false;
    let publicationAttempted = false;
    this.active.add(id);
    try {
      await mkdir(temporary, { recursive: true, mode: 0o700 });
      await mkdir(permanent, { recursive: true, mode: 0o700 });
      const temp = await open(tempPath, 'wx', 0o600);
      tempOwned = true;
      await temp.close();
      const { size, name } = await this.receive(req, tempPath);
      await this.validate(tempPath);
      const file = await open(tempPath, 'r+');
      try {
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(tempPath, finalPath);
      tempOwned = false;
      finalOwned = true;
      // Make directory entries durable before a database row can reference them.
      for (const directory of [temporary, permanent, root]) {
        const handle = await open(directory, 'r');
        try {
          await handle.sync();
        } finally {
          await handle.close();
        }
      }
      publicationAttempted = true;
      const published = await this.meetings.publishRecording(
        userId,
        meetingId,
        name,
        size,
        key,
      );
      publicationAttempted = false;
      if (!published) {
        if (!(await this.meetings.findOne(userId, meetingId)))
          throw new NotFoundException();
        throw new ConflictException('A recording already exists');
      }
      finalOwned = false;
      return { originalName: name, sizeBytes: size };
    } finally {
      if (tempOwned) await unlink(tempPath).catch(() => undefined);
      // An interrupted DB response can hide a successful commit. Never delete in that case.
      if (finalOwned && !publicationAttempted)
        await unlink(finalPath).catch(() => undefined);
      this.active.delete(id);
    }
  }

  private async receive(
    req: Request,
    path: string,
    maxSize = MAX_SIZE,
  ): Promise<{ size: number; name: string }> {
    let parser: ReturnType<typeof Busboy>;
    try {
      parser = Busboy({
        headers: req.headers,
        limits: { fileSize: maxSize + 1, files: 1, fields: 0, parts: 2 },
      });
    } catch {
      throw new BadRequestException('Expected multipart form data');
    }
    let size = 0;
    let name = '';
    let invalid = false;
    let tooLarge = false;
    let write: Promise<void> | undefined;
    let requestSize = 0;
    const inputLimit = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        requestSize += chunk.length;
        if (requestSize > maxSize + MULTIPART_ALLOWANCE) {
          tooLarge = true;
          callback(new Error('Multipart request is too large'));
          return;
        }
        callback(null, chunk);
      },
    });
    inputLimit.on('error', (error) => parser.destroy(error));
    parser.on('file', (field, input, info) => {
      if (field !== 'file' || !info.filename) invalid = true;
      name = basename((info.filename ?? '').replace(/\\/g, '/'));
      if (!name || Buffer.byteLength(name) > 1024) invalid = true;
      input.on('limit', () => {
        tooLarge = true;
        setImmediate(() => parser.destroy(new Error('File exceeds 1 GB')));
      });
      const counter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          size += chunk.length;
          callback(null, chunk);
        },
      });
      write = pipeline(
        input,
        counter,
        createWriteStream(path, { flags: 'r+' }),
      );
      // Attach a rejection handler immediately; the parser can finish later.
      void write.catch((error: Error) => parser.destroy(error));
    });
    parser.on('fieldsLimit', () => {
      invalid = true;
    });
    parser.on('filesLimit', () => {
      invalid = true;
    });
    parser.on('partsLimit', () => {
      invalid = true;
    });
    try {
      await new Promise<void>((resolve, reject) => {
        parser.once('close', resolve);
        parser.once('error', reject);
        req.once('aborted', () => {
          parser.destroy(new Error('Upload aborted'));
        });
        req.once('error', (error) => parser.destroy(error));
        if (req.aborted || req.destroyed) {
          parser.destroy(new Error('Upload aborted'));
          return;
        }
        req.pipe(inputLimit).pipe(parser);
      });
      await write;
    } catch {
      req.unpipe(inputLimit);
      inputLimit.unpipe(parser);
      inputLimit.destroy();
      req.resume();
      await write?.catch(() => undefined);
      if (tooLarge) throw new PayloadTooLargeException('File exceeds 1 GB');
      throw new BadRequestException('Upload was interrupted or malformed');
    }
    if (tooLarge || size > maxSize)
      throw new PayloadTooLargeException('File exceeds 1 GB');
    if (invalid || !write || !size)
      throw new BadRequestException(
        'Expected one non-empty file and no other fields',
      );
    return { size, name };
  }

  private async validate(path: string) {
    const file = await open(path, 'r');
    try {
      const header = Buffer.alloc(4096);
      const { bytesRead } = await file.read(header, 0, header.length, 0);
      if (bytesRead < 16 || header.toString('ascii', 4, 8) !== 'ftyp')
        throw new BadRequestException('File is not an MP4');
      const length = header.readUInt32BE(0);
      if (
        length < 16 ||
        length > bytesRead ||
        length % 4 !== 0 ||
        header.toString('ascii', 8, 12) === 'qt  '
      )
        throw new BadRequestException('File is not an MP4');
      const brands = [header.toString('ascii', 8, 12)];
      for (let i = 16; i < length; i += 4)
        brands.push(header.toString('ascii', i, i + 4));
      if (
        !brands.some((brand) =>
          /^(isom|iso[2-9]|mp4[12]|avc1|M4V |M4VH|M4VP|dash|msdh|msix)$/.test(
            brand,
          ),
        )
      )
        throw new BadRequestException('Unsupported MP4 brand');
    } finally {
      await file.close();
    }
    if (this.probes >= 2)
      throw new ServiceUnavailableException(
        'Video validation is busy; try again',
      );
    this.probes++;
    try {
      const { stdout } = await exec(
        'ffprobe',
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'file,pipe',
          '-select_streams',
          'V',
          '-show_entries',
          'stream=codec_type',
          '-of',
          'json',
          path,
        ],
        { timeout: 30_000, maxBuffer: 1024 * 1024, env: { ...process.env } },
      );
      const data: unknown = JSON.parse(stdout);
      if (
        !data ||
        typeof data !== 'object' ||
        !('streams' in data) ||
        !Array.isArray(data.streams) ||
        !data.streams.some(
          (stream: { codec_type?: string }) => stream.codec_type === 'video',
        )
      )
        throw new BadRequestException('MP4 has no video track');
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof (error as { code: unknown }).code === 'number'
      )
        throw new BadRequestException('Invalid or unsupported MP4');
      throw new ServiceUnavailableException('Video validation is unavailable');
    } finally {
      this.probes--;
    }
  }
}
