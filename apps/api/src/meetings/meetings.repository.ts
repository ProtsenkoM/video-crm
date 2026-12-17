import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { CreateMeetingDto } from './meetings.dto';

export interface MeetingRow {
  id: string;
  title: string;
  date: Date;
  participants: string[];
}

@Injectable()
export class MeetingsRepository implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is required');
    this.pool = new Pool({ connectionString });
  }

  async create(userId: string, input: CreateMeetingDto): Promise<MeetingRow> {
    const result = await this.pool.query<MeetingRow>(
      `INSERT INTO meetings (user_id, title, date, participants)
       VALUES ($1, $2, $3, $4) RETURNING id, title, date, participants`,
      [userId, input.title, input.date, input.participants],
    );
    return result.rows[0];
  }

  async findAll(userId: string): Promise<MeetingRow[]> {
    const result = await this.pool.query<MeetingRow>(
      'SELECT id, title, date, participants FROM meetings WHERE user_id = $1 ORDER BY date, id',
      [userId],
    );
    return result.rows;
  }

  async findOne(userId: string, id: string): Promise<MeetingRow | undefined> {
    const result = await this.pool.query<MeetingRow>(
      'SELECT id, title, date, participants FROM meetings WHERE user_id = $1 AND id = $2',
      [userId, id],
    );
    return result.rows[0];
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
