import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.util';
import { signAuthToken, verifyAuthToken } from './token.util';

describe('auth utils', () => {
  it('genera y verifica hashes de contraseña con scrypt', () => {
    const hash = hashPassword('clave-segura-123');
    expect(verifyPassword('clave-segura-123', hash)).toBe(true);
    expect(verifyPassword('otra-clave', hash)).toBe(false);
  });

  it('firma y valida tokens HMAC con expiración', () => {
    const token = signAuthToken(
      { sub: 'tech-1', username: 'jared', role: 'TECNICO' },
      'test-secret',
      3600,
    );
    const decoded = verifyAuthToken(token, 'test-secret');
    expect(decoded?.sub).toBe('tech-1');
    expect(decoded?.role).toBe('TECNICO');
    expect(verifyAuthToken(token, 'wrong-secret')).toBeNull();
  });
});
