import { UnauthorizedException } from '@nestjs/common';
import { CommandHandler, ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { AuthResult } from '../auth-result';
import { AuthService } from '../auth.service';
import { FindUserByEmailQuery } from '../../users/queries/find-user-by-email.query';
import { LoginCommand } from './login.command';

@CommandHandler(LoginCommand)
export class LoginHandler implements ICommandHandler<LoginCommand> {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly auth: AuthService,
  ) {}

  async execute(command: LoginCommand): Promise<AuthResult> {
    const user = await this.queryBus.execute(
      new FindUserByEmailQuery(command.email.toLowerCase()),
    );
    if (
      !user ||
      !(await this.auth.verifyPassword(command.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.auth.token(user.id, user.email);
  }
}
