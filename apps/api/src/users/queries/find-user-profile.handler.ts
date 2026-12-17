import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { UsersRepository } from '../users.repository';
import { FindUserProfileQuery } from './find-user-profile.query';

@QueryHandler(FindUserProfileQuery)
export class FindUserProfileHandler implements IQueryHandler<FindUserProfileQuery> {
  constructor(private readonly users: UsersRepository) {}
  execute(query: FindUserProfileQuery) {
    return this.users.findProfileById(query.id);
  }
}
