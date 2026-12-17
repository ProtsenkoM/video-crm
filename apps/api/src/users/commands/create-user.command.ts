import { Command } from '@nestjs/cqrs';
import { User } from '../user';

export class CreateUserCommand extends Command<User | undefined> {
  constructor(
    public readonly email: string,
    public readonly passwordHash: string,
  ) {
    super();
  }
}
