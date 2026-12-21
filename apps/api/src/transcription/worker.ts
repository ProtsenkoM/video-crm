import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Pool } from 'pg';

interface Job {
  id: string;
  storage_key: string;
  lease_token: string;
}

const leaseMs = 60_000;
const heartbeatMs = 15_000;
const pollMs = 2_000;
const maxOutput = 10 * 1024 * 1024;

export class TranscriptionWorker {
  private stopping = false;
  private child?: ChildProcess;

  constructor(
    private readonly pool: Pool,
    private readonly root: string,
    private readonly command: string,
  ) {}

  stop() {
    this.stopping = true;
    this.child?.kill('SIGTERM');
  }

  async run() {
    while (!this.stopping) {
      try {
        const job = await this.claim();
        if (job && !this.stopping) await this.process(job);
        else await delay(pollMs);
      } catch (error) {
        console.error('Transcription worker database error:', error);
        await delay(pollMs);
      }
    }
  }

  private async claim(): Promise<Job | undefined> {
    const token = randomUUID();
    const result = await this.pool.query<Job>(
      `WITH candidate AS (
         SELECT id FROM transcription_jobs
         WHERE status = 'queued' OR (status = 'processing' AND lease_expires_at < now())
         ORDER BY id FOR UPDATE SKIP LOCKED LIMIT 1
       ), claimed AS (
         UPDATE transcription_jobs j
         SET status = 'processing', lease_token = $1,
             lease_expires_at = now() + $2 * interval '1 millisecond'
         FROM candidate c WHERE j.id = c.id
         RETURNING j.id, j.recording_id, j.lease_token
       )
       SELECT c.id, c.lease_token, r.storage_key
       FROM claimed c JOIN recordings r ON r.id = c.recording_id`,
      [token, leaseMs],
    );
    return result.rows[0];
  }

  private async process(job: Job) {
    if (!/^recordings\/[0-9a-f-]{36}\.mp4$/i.test(job.storage_key)) {
      await this.finish(job, null);
      return;
    }
    let lost = false;
    let pendingHeartbeat: Promise<void> | undefined;
    const heartbeat = setInterval(() => {
      if (pendingHeartbeat) return;
      pendingHeartbeat = this.pool
        .query(
          `UPDATE transcription_jobs SET lease_expires_at = now() + $3 * interval '1 millisecond'
         WHERE id = $1 AND lease_token = $2 AND status = 'processing' AND lease_expires_at > now()`,
          [job.id, job.lease_token, leaseMs],
        )
        .then((result) => {
          if (result.rowCount !== 1) {
            lost = true;
            this.child?.kill('SIGTERM');
          }
        })
        .catch(() => {
          lost = true;
          this.child?.kill('SIGTERM');
        })
        .finally(() => {
          pendingHeartbeat = undefined;
        });
    }, heartbeatMs);
    let transcript: string | null;
    try {
      transcript = await this.execute(job);
    } catch (error) {
      console.error(`Transcription job ${job.id} failed:`, error);
      transcript = null;
    } finally {
      clearInterval(heartbeat);
      // Do not let an old renewal kill a later job or race with its completion.
      await pendingHeartbeat;
    }
    // A database failure while saving must leave the lease recoverable, not mark
    // a successfully transcribed job as failed.
    if (!lost && !this.stopping) await this.finish(job, transcript);
  }

  private execute(job: Job): Promise<string> {
    return new Promise((resolve, reject) => {
      // The adapter must implement durable idempotency for job.id, including after lost responses.
      const child = spawn(
        this.command,
        [job.id, join(this.root, job.storage_key)],
        {
          stdio: ['ignore', 'pipe', 'pipe'],
        },
      );
      this.child = child;
      const chunks: Buffer[] = [];
      let size = 0;
      let overflow = false;
      let spawnError: Error | undefined;
      child.stdout.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxOutput) {
          overflow = true;
          child.kill('SIGTERM');
        } else chunks.push(chunk);
      });
      // Drain stderr without persisting potentially sensitive provider output.
      child.stderr.resume();
      child.once('error', (error) => {
        spawnError = error;
      });
      child.once('close', (code) => {
        this.child = undefined;
        if (spawnError) reject(spawnError);
        else if (code === 0 && !overflow)
          resolve(Buffer.concat(chunks).toString('utf8'));
        else
          reject(
            new Error(
              overflow
                ? 'Transcript exceeds output limit'
                : `Adapter exited with code ${code}`,
            ),
          );
      });
    });
  }

  private async finish(job: Job, transcript: string | null) {
    await this.pool.query(
      `UPDATE transcription_jobs
       SET status = $3, transcript = $4, lease_token = NULL, lease_expires_at = NULL
       WHERE id = $1 AND lease_token = $2 AND status = 'processing' AND lease_expires_at > now()`,
      [
        job.id,
        job.lease_token,
        transcript === null ? 'failed' : 'completed',
        transcript,
      ],
    );
  }
}
