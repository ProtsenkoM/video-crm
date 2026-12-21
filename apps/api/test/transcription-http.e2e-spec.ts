import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { TranscriptionWorker } from '../src/transcription/worker';

describe('Transcription status (HTTP e2e)', () => {
  it('processes an existing recording and only exposes status to its owner', async () => {
    const originalDatabase = process.env.DATABASE_URL!;
    const admin = new Pool({ connectionString: originalDatabase });
    const schema = `test_${randomUUID().replace(/-/g, '')}`;
    const dir = await mkdtemp(join(tmpdir(), 'transcription-http-'));
    let pool: Pool | undefined;
    let app: INestApplication<App> | undefined;
    let worker: TranscriptionWorker | undefined;
    let running: Promise<void> | undefined;
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      const database = new URL(originalDatabase);
      database.searchParams.set('options', `-c search_path=${schema},public`);
      process.env.DATABASE_URL = database.toString();
      pool = new Pool({ connectionString: process.env.DATABASE_URL });
      for (const migration of [
        '001_create_users.sql',
        '002_create_meetings.sql',
        '003_create_recordings.sql',
        '004_create_transcription_jobs.sql',
      ]) {
        await pool.query(
          await readFile(join(__dirname, '../migrations', migration), 'utf8'),
        );
      }
      const module = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();
      app = module.createNestApplication();
      await app.init();
      const token = async () => {
        const result = await request(app!.getHttpServer())
          .post('/auth/register')
          .send({
            email: `${randomUUID()}@example.com`,
            password: 'correct-horse-battery-staple',
          })
          .expect(201);
        return (result.body as { access_token: string }).access_token;
      };
      const owner = await token();
      const stranger = await token();
      const meeting = await request(app.getHttpServer())
        .post('/meetings')
        .auth(owner, { type: 'bearer' })
        .send({
          title: 'Transcription',
          date: '2030-01-01T00:00:00.000Z',
          participants: [],
        })
        .expect(201);
      const meetingId = (meeting.body as { id: string }).id;
      await pool.query(
        'INSERT INTO recordings (meeting_id, original_name, size_bytes, storage_key) VALUES ($1, $2, $3, $4)',
        [meetingId, 'recording.mp4', 10, `recordings/${randomUUID()}.mp4`],
      );
      const metadata = () =>
        request(app!.getHttpServer())
          .get(`/meetings/${meetingId}/recording`)
          .auth(owner, { type: 'bearer' });
      await metadata().expect(200).expect({
        originalName: 'recording.mp4',
        sizeBytes: 10,
        transcriptionStatus: 'queued',
      });
      await request(app.getHttpServer())
        .get(`/meetings/${meetingId}/recording`)
        .auth(stranger, { type: 'bearer' })
        .expect(404);
      await request(app.getHttpServer())
        .get(`/meetings/${meetingId}/recording`)
        .expect(401);
      const adapter = join(dir, 'adapter');
      await writeFile(adapter, "#!/bin/sh\nprintf 'test transcript'\n", {
        mode: 0o700,
      });
      worker = new TranscriptionWorker(pool, dir, adapter);
      running = worker.run();
      let status = '';
      for (let i = 0; i < 100; i++) {
        const response = await metadata().expect(200);
        status = (response.body as { transcriptionStatus: string })
          .transcriptionStatus;
        if (status === 'completed') break;
        await delay(50);
      }
      expect(status).toBe('completed');
      const transcript = await pool.query<{ transcript: string }>(
        'SELECT transcript FROM transcription_jobs',
      );
      expect(transcript.rows[0].transcript).toBe('test transcript');
    } finally {
      worker?.stop();
      await running;
      await app?.close();
      await pool?.end();
      process.env.DATABASE_URL = originalDatabase;
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
      await rm(dir, { recursive: true, force: true });
    }
  }, 15000);
});
