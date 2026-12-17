import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { Pool } from 'pg';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';

describe('Authentication (e2e)', () => {
  let app: INestApplication<App>;
  const emails: string[] = [];

  const credentials = () => {
    const email = `auth-${randomUUID()}@example.com`;
    emails.push(email);
    return { email, password: 'correct-horse-battery-staple' };
  };

  const expectJwt = (body: unknown) => {
    expect(body).toHaveProperty('access_token');
    const token = (body as { access_token: unknown }).access_token;
    expect(typeof token).toBe('string');
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const payload = new JwtService({ secret: process.env.JWT_SECRET }).verify<{
      sub: string;
      email: string;
    }>(token as string);
    expect(payload.sub).toBeTruthy();
    expect(emails).toContain(payload.email);
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await pool.query('DELETE FROM users WHERE email = ANY($1::text[])', [
        emails,
      ]);
    } finally {
      await pool.end();
    }
    await app.close();
  });

  it('registers a user, returns a JWT, and permits that user to log in', async () => {
    const user = credentials();

    const registration = await request(app.getHttpServer())
      .post('/auth/register')
      .send(user)
      .expect(201);
    expectJwt(registration.body);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send(user)
      .expect(200);
    expectJwt(login.body);

    const token = (login.body as { access_token: string }).access_token;
    const profile = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = profile.body as { id: string; email: string };
    expect(typeof body.id).toBe('string');
    expect(body.email).toBe(user.email);
    expect(Object.keys(body).sort()).toEqual(['email', 'id']);
  });

  it('normalizes email when registering and logging in', async () => {
    const user = credentials();
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...user, email: user.email.toUpperCase() })
      .expect(201);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send(user)
      .expect(200);
  });

  it('rejects a profile request when the user has been deleted', async () => {
    const user = credentials();
    const registration = await request(app.getHttpServer())
      .post('/auth/register')
      .send(user)
      .expect(201);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await pool.query('DELETE FROM users WHERE email = $1', [user.email]);
    } finally {
      await pool.end();
    }
    const token = (registration.body as { access_token: string }).access_token;
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('rejects profile requests without a valid token', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
  });

  it('rejects registration with an email that is already registered', async () => {
    const user = credentials();

    await request(app.getHttpServer())
      .post('/auth/register')
      .send(user)
      .expect(201);
    await request(app.getHttpServer())
      .post('/auth/register')
      .send(user)
      .expect(409);
  });

  it('rejects an incorrect password', async () => {
    const user = credentials();

    await request(app.getHttpServer())
      .post('/auth/register')
      .send(user)
      .expect(201);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ ...user, password: 'incorrect-password' })
      .expect(401);
  });

  it('rejects an unknown user without creating an account', async () => {
    const user = credentials();

    await request(app.getHttpServer())
      .post('/auth/login')
      .send(user)
      .expect(401);
    await request(app.getHttpServer())
      .post('/auth/register')
      .send(user)
      .expect(201);
  });

  it('rejects invalid registration data', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email', password: '' })
      .expect(400);
  });
});
