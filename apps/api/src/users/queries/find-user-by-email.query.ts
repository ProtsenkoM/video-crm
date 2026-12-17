import { Query } from '@nestjs/cqrs';
import { User } from '../user';

export class FindUserByEmailQuery extends Query<User | undefined> {
  constructor(public readonly email: string) {
    super();
  }
}
