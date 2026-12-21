import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import type { Request } from 'express';
import { MeetingsRepository } from './meetings.repository';
import { RecordingsUploadService } from './recordings-upload.service';

describe('Recording multipart size limit', () => {
  let directory: string;
  const service = new RecordingsUploadService({} as MeetingsRepository);
  const receive = (req: Request, path: string, max: number) =>
    (
      service as unknown as {
        receive(
          req: Request,
          path: string,
          max: number,
        ): Promise<{ size: number }>;
      }
    ).receive(req, path, max);
  const createRequest = () =>
    Object.assign(new PassThrough(), {
      headers: { 'content-type': 'multipart/form-data; boundary=test' },
    });
  const prefix =
    '--test\r\nContent-Disposition: form-data; name="file"; filename="video.mp4"\r\nContent-Type: video/mp4\r\n\r\n';

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'recording-size-'));
  });
  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('accepts a file exactly at the limit', async () => {
    const input = createRequest();
    const path = join(directory, 'file');
    await writeFile(path, '');
    const result = receive(input as unknown as Request, path, 16);
    input.end(
      Buffer.concat([
        Buffer.from(prefix),
        Buffer.alloc(16, 1),
        Buffer.from('\r\n--test--\r\n'),
      ]),
    );
    await expect(result).resolves.toMatchObject({ size: 16 });
    expect((await readFile(path)).length).toBe(16);
  });

  it('rejects one byte over the limit before the request ends', async () => {
    const input = createRequest();
    const path = join(directory, 'file');
    await writeFile(path, '');
    const result = receive(input as unknown as Request, path, 16);
    input.write(Buffer.concat([Buffer.from(prefix), Buffer.alloc(17, 1)]));
    await expect(result).rejects.toMatchObject({ status: 413 });
    expect(input.writableEnded).toBe(false);
    input.destroy();
  });

  it('limits the whole multipart request even when it contains no file', async () => {
    const input = createRequest();
    const path = join(directory, 'file');
    await writeFile(path, '');
    const result = receive(input as unknown as Request, path, 16);
    const header =
      '--test\r\nContent-Disposition: form-data; name="extra"\r\n\r\n';
    input.write(
      Buffer.concat([Buffer.from(header), Buffer.alloc(1024 * 1024 + 17)]),
    );
    await expect(result).rejects.toMatchObject({ status: 413 });
    expect(input.writableEnded).toBe(false);
    input.destroy();
  });
});
