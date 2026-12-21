// Test-only servers: never point at the application's database or recordings.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, delimiter, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const temporary = mkdtempSync(join(tmpdir(), 'video-crm-browser-'));
const bin = join(temporary, 'bin');
mkdirSync(bin);
writeFileSync(
  join(bin, 'ffprobe'),
  '#!/bin/sh\nprintf \'{"streams":[{"codec_type":"video"}]}\'\n',
  { mode: 0o700 },
);
const api = spawn('npm', ['run', 'dev:api'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL:
      process.env.TEST_DATABASE_URL ||
      'postgresql://video_crm:video_crm_local@localhost:5432/video_crm_test',
    JWT_SECRET: 'browser-test-secret-at-least-32-bytes-long',
    RECORDINGS_DIR: join(temporary, 'recordings'),
    PATH: `${bin}${delimiter}${process.env.PATH}`,
    PORT: '3211',
  },
});
const web = spawn('npm', ['run', 'dev:web'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, API_URL: 'http://localhost:3211', PORT: '3210' },
});
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  api.kill('SIGTERM');
  web.kill('SIGTERM');
  rmSync(temporary, { recursive: true, force: true });
}
process.on('SIGINT', () => {
  stop();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stop();
  process.exit(0);
});
for (const child of [api, web])
  child.on('exit', (code) => {
    if (!stopping) {
      stop();
      process.exit(code || 1);
    }
  });
