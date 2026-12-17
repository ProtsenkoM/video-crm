import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

describe('Meetings (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let otherToken: string;
  const emails = [
    `meetings-${randomUUID()}@example.com`,
    `meetings-${randomUUID()}@example.com`,
  ];
  const meeting = {
    title: 'Project kickoff',
    date: '2030-06-15T10:00:00.000Z',
    participants: ['alice@example.com', 'bob@example.com'],
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();

    const tokens: string[] = [];
    for (const email of emails) {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ email, password: 'correct-horse-battery-staple' })
        .expect(201);
      tokens.push((response.body as { access_token: string }).access_token);
    }
    [token, otherToken] = tokens;
  });

  afterAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [
        emails,
      ]);
    } finally {
      await pool.end();
      await app?.close();
    }
  });

  it('creates a meeting for the authenticated user', async () => {
    const response = await request(app.getHttpServer())
      .post('/meetings')
      .auth(token, { type: 'bearer' })
      .send(meeting)
      .expect(201);

    expect(response.body).toEqual(expect.objectContaining(meeting));
    expect((response.body as { id: unknown }).id).toEqual(expect.any(String));
  });

  it('lists only meetings belonging to the current user', async () => {
    const own = await request(app.getHttpServer())
      .post('/meetings')
      .auth(token, { type: 'bearer' })
      .send(meeting)
      .expect(201);
    const other = await request(app.getHttpServer())
      .post('/meetings')
      .auth(otherToken, { type: 'bearer' })
      .send({ ...meeting, title: 'Another user meeting' })
      .expect(201);

    const response = await request(app.getHttpServer())
      .get('/meetings')
      .auth(token, { type: 'bearer' })
      .expect(200);

    const ids = (response.body as { id: string }[]).map(({ id }) => id);
    expect(ids).toContain((own.body as { id: string }).id);
    expect(ids).not.toContain((other.body as { id: string }).id);
  });

  it('returns a meeting by id to its owner', async () => {
    const created = await request(app.getHttpServer())
      .post('/meetings')
      .auth(token, { type: 'bearer' })
      .send(meeting)
      .expect(201);

    const id = (created.body as { id: string }).id;
    const response = await request(app.getHttpServer())
      .get(`/meetings/${id}`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(response.body).toEqual(expect.objectContaining({ ...meeting, id }));
  });

  it('returns 404 for a nonexistent meeting', async () => {
    await request(app.getHttpServer())
      .get(`/meetings/${randomUUID()}`)
      .auth(token, { type: 'bearer' })
      .expect(404);
  });

  it('does not expose another user’s meeting by id', async () => {
    const created = await request(app.getHttpServer())
      .post('/meetings')
      .auth(otherToken, { type: 'bearer' })
      .send(meeting)
      .expect(201);

    await request(app.getHttpServer())
      .get(`/meetings/${(created.body as { id: string }).id}`)
      .auth(token, { type: 'bearer' })
      .expect(404);
  });

  it('rejects invalid meeting data and invalid tokens', async () => {
    await request(app.getHttpServer())
      .post('/meetings')
      .auth(token, { type: 'bearer' })
      .send({ ...meeting, date: 'invalid' })
      .expect(400);
    await request(app.getHttpServer())
      .get('/meetings')
      .auth('invalid-token', { type: 'bearer' })
      .expect(401);
  });

  it('requires authentication for every meetings route', async () => {
    await request(app.getHttpServer())
      .post('/meetings')
      .send(meeting)
      .expect(401);
    await request(app.getHttpServer()).get('/meetings').expect(401);
    await request(app.getHttpServer())
      .get(`/meetings/${randomUUID()}`)
      .expect(401);
  });
});
