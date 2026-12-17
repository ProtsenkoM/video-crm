import { Query } from '@nestjs/cqrs';

export class FindUserProfileQuery extends Query<
  { id: string; email: string } | undefined
> {
  constructor(public readonly id: string) {
    super();
  }
}
