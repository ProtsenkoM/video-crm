import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';
import { TranscriptionWorker } from '../src/transcription/worker';

describe('Transcription worker (e2e)', () => {
  it('handles competing workers, expired leases and adapter errors', async () => {
    const admin = new Pool({ connectionString: process.env.DATABASE_URL });
    const schema = `test_${randomUUID().replace(/-/g, '')}`;
    const dir = await mkdtemp(join(tmpdir(), 'transcription-test-'));
    let pool: Pool | undefined;
    const workers: TranscriptionWorker[] = [];
    const runs: Promise<void>[] = [];
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        options: `-c search_path=${schema}`,
      });
      await pool.query(`CREATE TABLE recordings (id uuid PRIMARY KEY, storage_key text NOT NULL);
        CREATE TABLE transcription_jobs (id uuid PRIMARY KEY, recording_id uuid NOT NULL,
          status text NOT NULL, transcript text, lease_token uuid, lease_expires_at timestamptz)`);
      const recordingIds = [randomUUID(), randomUUID(), randomUUID()];
      const jobIds = [randomUUID(), randomUUID(), randomUUID()];
      for (let i = 0; i < recordingIds.length; i++) {
        await pool.query('INSERT INTO recordings VALUES ($1, $2)', [
          recordingIds[i],
          `recordings/${randomUUID()}.mp4`,
        ]);
        await pool.query(
          `INSERT INTO transcription_jobs (id, recording_id, status, lease_token, lease_expires_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            jobIds[i],
            recordingIds[i],
            i === 1 ? 'processing' : 'queued',
            i === 1 ? randomUUID() : null,
            i === 1 ? new Date(0) : null,
          ],
        );
      }
      const adapter = join(dir, 'adapter');
      const calls = join(dir, 'calls');
      await writeFile(
        adapter,
        `#!/bin/sh\nprintf '%s\\n' "$1" >> '${calls}'\n[ "$1" = '${jobIds[2]}' ] && exit 1\nprintf 'transcribed text'\n`,
        { mode: 0o700 },
      );
      workers.push(
        new TranscriptionWorker(pool, dir, adapter),
        new TranscriptionWorker(pool, dir, adapter),
      );
      runs.push(...workers.map((worker) => worker.run()));
      let jobs: { id: string; status: string; transcript: string | null }[] =
        [];
      for (let i = 0; i < 100; i++) {
        const result = await pool.query<{
          id: string;
          status: string;
          transcript: string | null;
        }>('SELECT id, status, transcript FROM transcription_jobs');
        jobs = result.rows;
        if (
          jobs.length === 3 &&
          jobs.every((job) => ['completed', 'failed'].includes(job.status))
        )
          break;
        await delay(50);
      }
      expect(jobs).toEqual(
        expect.arrayContaining([
          {
            id: jobIds[0],
            status: 'completed',
            transcript: 'transcribed text',
          },
          {
            id: jobIds[1],
            status: 'completed',
            transcript: 'transcribed text',
          },
          { id: jobIds[2], status: 'failed', transcript: null },
        ]),
      );
      expect((await readFile(calls, 'utf8')).trim().split('\n').sort()).toEqual(
        [...jobIds].sort(),
      );
    } finally {
      workers.forEach((worker) => worker.stop());
      await Promise.all(runs);
      await pool?.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
      await rm(dir, { recursive: true, force: true });
    }
  }, 15000);
});
