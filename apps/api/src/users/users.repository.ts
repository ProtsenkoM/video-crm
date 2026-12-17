import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { User } from './user';

@Injectable()
export class UsersRepository implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is required');
    this.pool = new Pool({ connectionString });
  }

  async create(email: string, passwordHash: string): Promise<User | undefined> {
    const result = await this.pool.query<User>(
      `INSERT INTO users (email, password_hash) VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, password_hash AS "passwordHash"`,
      [email, passwordHash],
    );
    return result.rows[0];
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const result = await this.pool.query<User>(
      'SELECT id, email, password_hash AS "passwordHash" FROM users WHERE email = $1',
      [email],
    );
    return result.rows[0];
  }

  async findProfileById(
    id: string,
  ): Promise<{ id: string; email: string } | undefined> {
    const result = await this.pool.query<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE id = $1',
      [id],
    );
    return result.rows[0];
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
