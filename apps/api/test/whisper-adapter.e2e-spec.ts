import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';

const exec = promisify(execFile);

// Excluded at the user's request: these scenarios concern ffmpeg and whisper-cli.
describe.skip('Whisper adapter', () => {
  it('converts audio, saves text and reuses the durable result', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'whisper-adapter-'));
    try {
      const calls = join(dir, 'calls');
      const commands: Record<string, string> = {
        flock: '#!/bin/sh\nshift 2\nexec "$@"\n',
        ffmpeg: `#!/bin/sh\nprintf 'ffmpeg\\n' >> '${calls}'\nfor last do :; done\noutput=$(printf '%s' "$last" | sed 's/%06d/000000/')\nprintf 'audio' > "$output"\n`,
        'whisper-cli': `#!/bin/sh\nprintf 'whisper\\n' >> '${calls}'\nwhile [ "$#" -gt 0 ]; do if [ "$1" = '-of' ]; then shift; printf 'hello' > "$1.txt"; fi; shift; done\n`,
      };
      for (const [name, contents] of Object.entries(commands))
        await writeFile(join(dir, name), contents, { mode: 0o700 });
      const env = {
        ...process.env,
        PATH: `${dir}:${process.env.PATH ?? ''}`,
        TRANSCRIPTION_STATE_DIR: dir,
        WHISPER_MODEL: 'test-model',
      };
      const script = resolve(__dirname, '../scripts/transcribe-whisper.sh');
      const id = randomUUID();
      const first = await exec(script, [id, join(dir, 'input.mp4')], { env });
      const second = await exec(script, [id, join(dir, 'input.mp4')], { env });
      expect(first.stdout).toBe('hello\n');
      expect(second.stdout).toBe(first.stdout);
      expect(await readFile(calls, 'utf8')).toBe('ffmpeg\nwhisper\n');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
