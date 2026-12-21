import { Pool } from 'pg';
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
import { TranscriptionWorker } from './worker';

async function main() {
  const { DATABASE_URL, RECORDINGS_DIR, TRANSCRIPTION_COMMAND } = process.env;
  if (!DATABASE_URL || !RECORDINGS_DIR || !TRANSCRIPTION_COMMAND)
    throw new Error(
      'DATABASE_URL, RECORDINGS_DIR and TRANSCRIPTION_COMMAND are required',
    );
  // Do not consume queued jobs when the bundled adapter cannot start.
  if (basename(TRANSCRIPTION_COMMAND) === 'transcribe-whisper.sh') {
    const check = spawnSync(TRANSCRIPTION_COMMAND, ['--check'], {
      stdio: 'inherit',
    });
    if (check.error || check.status !== 0)
      throw new Error('Whisper adapter configuration check failed');
  }
  const pool = new Pool({ connectionString: DATABASE_URL });
  const worker = new TranscriptionWorker(
    pool,
    RECORDINGS_DIR,
    TRANSCRIPTION_COMMAND,
  );
  process.once('SIGTERM', () => worker.stop());
  process.once('SIGINT', () => worker.stop());
  try {
    await worker.run();
  } finally {
    await pool.end();
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
