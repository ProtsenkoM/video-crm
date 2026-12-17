import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  it('hashes passwords and verifies valid and invalid passwords', async () => {
    const service = new AuthService(new JwtService());
    const hash = await service.hashPassword('correct-password');

    expect(hash).not.toContain('correct-password');
    await expect(
      service.verifyPassword('correct-password', hash),
    ).resolves.toBe(true);
    await expect(service.verifyPassword('wrong-password', hash)).resolves.toBe(
      false,
    );
  });
});
