import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { AuthResult } from './auth-result';

const scrypt = promisify(scryptCallback);

@Injectable()
export class AuthService {
  constructor(private readonly jwt: JwtService) {}

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const hash = (await scrypt(password, salt, 64)) as Buffer;
    return `${salt}:${hash.toString('hex')}`;
  }

  async verifyPassword(
    password: string,
    passwordHash: string,
  ): Promise<boolean> {
    const [salt, storedHash] = passwordHash.split(':');
    const hash = (await scrypt(password, salt, 64)) as Buffer;
    const expected = Buffer.from(storedHash, 'hex');
    return hash.length === expected.length && timingSafeEqual(hash, expected);
  }

  async token(id: string, email: string): Promise<AuthResult> {
    return { access_token: await this.jwt.signAsync({ sub: id, email }) };
  }
}
