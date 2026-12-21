import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Pool } from 'pg';
import { MeetingsRepository } from '../src/meetings/meetings.repository';

describe('Transcription queue (e2e)', () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const email = `${randomUUID()}@example.com`;
  let userId: string;
  let meetingId: string;
  let repository: MeetingsRepository;

  beforeAll(async () => {
    const user = await pool.query<{ id: string }>(
      "INSERT INTO users (email, password_hash) VALUES ($1, 'test') RETURNING id",
      [email],
    );
    userId = user.rows[0].id;
    const meeting = await pool.query<{ id: string }>(
      "INSERT INTO meetings (user_id, title, date, participants) VALUES ($1, 'test', now(), '{}') RETURNING id",
      [userId],
    );
    meetingId = meeting.rows[0].id;
    repository = new MeetingsRepository();
  });

  afterAll(async () => {
    if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await repository?.onModuleDestroy();
    await pool.end();
  });

  it('creates exactly one queued job with the winning recording', async () => {
    const publish = () =>
      repository.publishRecording(
        userId,
        meetingId,
        'video.mp4',
        10,
        `recordings/${randomUUID()}.mp4`,
      );
    const results = await Promise.all([publish(), publish()]);
    expect(results.sort()).toEqual([false, true]);
    const jobs = await pool.query(
      `SELECT j.status FROM transcription_jobs j JOIN recordings r ON r.id = j.recording_id WHERE r.meeting_id = $1`,
      [meetingId],
    );
    expect(jobs.rows).toEqual([{ status: 'queued' }]);
  });
});

describe('Transcription migration (e2e)', () => {
  it('backfills existing recordings and rolls back a new job with its recording', async () => {
    const admin = new Pool({ connectionString: process.env.DATABASE_URL });
    const schema = `test_${randomUUID().replace(/-/g, '')}`;
    let pool: Pool | undefined;
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        options: `-c search_path=${schema}`,
      });
      await pool.query('CREATE TABLE recordings (id uuid PRIMARY KEY)');
      const existing = randomUUID();
      await pool.query('INSERT INTO recordings (id) VALUES ($1)', [existing]);
      const migration = await readFile(
        join(__dirname, '../migrations/004_create_transcription_jobs.sql'),
        'utf8',
      );
      await pool.query(migration);
      const jobs = await pool.query(
        'SELECT recording_id, status FROM transcription_jobs',
      );
      expect(jobs.rows).toEqual([{ recording_id: existing, status: 'queued' }]);
      const client = await pool.connect();
      const rolledBack = randomUUID();
      try {
        await client.query('BEGIN');
        await client.query('INSERT INTO recordings (id) VALUES ($1)', [
          rolledBack,
        ]);
        const inside = await client.query(
          'SELECT 1 FROM transcription_jobs WHERE recording_id = $1',
          [rolledBack],
        );
        expect(inside.rowCount).toBe(1);
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
      const after = await pool.query(
        'SELECT 1 FROM transcription_jobs WHERE recording_id = $1',
        [rolledBack],
      );
      expect(after.rowCount).toBe(0);
    } finally {
      await pool?.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  });
});
