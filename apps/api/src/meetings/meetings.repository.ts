import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { CreateMeetingDto } from './meetings.dto';

export interface MeetingRow {
  id: string;
  title: string;
  date: Date;
  participants: string[];
}

export interface RecordingRow {
  original_name: string;
  size_bytes: string;
  storage_key: string;
  transcription_status: 'queued' | 'processing' | 'completed' | 'failed';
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

  async findRecording(
    userId: string,
    id: string,
  ): Promise<RecordingRow | undefined> {
    const result = await this.pool.query<RecordingRow>(
      `SELECT r.original_name, r.size_bytes, r.storage_key, j.status AS transcription_status
       FROM recordings r JOIN meetings m ON m.id = r.meeting_id
       JOIN transcription_jobs j ON j.recording_id = r.id
       WHERE m.user_id = $1 AND m.id = $2`,
      [userId, id],
    );
    return result.rows[0];
  }

  async publishRecording(
    userId: string,
    meetingId: string,
    name: string,
    size: number,
    key: string,
  ): Promise<boolean> {
    const result = await this.pool.query(
      `INSERT INTO recordings (meeting_id, original_name, size_bytes, storage_key)
       SELECT id, $3, $4, $5 FROM meetings WHERE id = $2 AND user_id = $1
       ON CONFLICT (meeting_id) DO NOTHING RETURNING id`,
      [userId, meetingId, name, size, key],
    );
    return result.rowCount === 1;
  }

  async recordingKeyExists(key: string): Promise<boolean> {
    const result = await this.pool.query(
      'SELECT 1 FROM recordings WHERE storage_key = $1',
      [key],
    );
    return result.rowCount !== 0;
  }

  async checkConnection(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
