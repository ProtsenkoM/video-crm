import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { UsersRepository } from './users.repository';
import { CreateUserHandler } from './commands/create-user.handler';
import { FindUserByEmailHandler } from './queries/find-user-by-email.handler';
import { FindUserProfileHandler } from './queries/find-user-profile.handler';

@Module({
  imports: [CqrsModule],
  providers: [
    UsersRepository,
    CreateUserHandler,
    FindUserByEmailHandler,
    FindUserProfileHandler,
  ],
})
export class UsersModule {}
