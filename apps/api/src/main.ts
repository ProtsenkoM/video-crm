import { NestFactory } from '@nestjs/core';
import type { Server } from 'node:http';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const timeout = Number(
    process.env.RECORDINGS_REQUEST_TIMEOUT_MS ?? 3_600_000,
  );
  if (!Number.isSafeInteger(timeout) || timeout <= 0)
    throw new Error('RECORDINGS_REQUEST_TIMEOUT_MS must be a positive integer');
  // Node's total request timeout must allow slow 1 GB uploads to finish.
  (app.getHttpServer() as Server).requestTimeout = timeout;
  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
