import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { AuthDto } from './auth.dto';
import { LoginCommand } from './commands/login.command';
import { RegisterCommand } from './commands/register.command';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { AuthenticatedRequest } from './jwt-auth.guard';
import { FindUserProfileQuery } from '../users/queries/find-user-profile.query';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Req() request: AuthenticatedRequest) {
    const user = await this.queryBus.execute(
      new FindUserProfileQuery(request.user.id),
    );
    if (!user) throw new UnauthorizedException();
    return user;
  }

  @Post('register')
  register(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    input: AuthDto,
  ) {
    return this.commandBus.execute(
      new RegisterCommand(input.email, input.password),
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
    input: AuthDto,
  ) {
    return this.commandBus.execute(
      new LoginCommand(input.email, input.password),
    );
  }
}
