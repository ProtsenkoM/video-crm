import { ConflictException } from '@nestjs/common';
import { CommandBus, CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuthResult } from '../auth-result';
import { AuthService } from '../auth.service';
import { CreateUserCommand } from '../../users/commands/create-user.command';
import { RegisterCommand } from './register.command';

@CommandHandler(RegisterCommand)
export class RegisterHandler implements ICommandHandler<RegisterCommand> {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly auth: AuthService,
  ) {}

  async execute(command: RegisterCommand): Promise<AuthResult> {
    const passwordHash = await this.auth.hashPassword(command.password);
    const user = await this.commandBus.execute(
      new CreateUserCommand(command.email.toLowerCase(), passwordHash),
    );
    if (!user) throw new ConflictException('Email is already registered');
    return this.auth.token(user.id, user.email);
  }
}
