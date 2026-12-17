import { Command } from '@nestjs/cqrs';
import { AuthResult } from '../auth-result';

export class LoginCommand extends Command<AuthResult> {
  constructor(
    public readonly email: string,
    public readonly password: string,
  ) {
    super();
  }
}
