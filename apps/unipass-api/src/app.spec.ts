import { requireAdmin, requireAuth } from './middleware/auth.middleware';
import { requireAbac } from './middleware/abac.middleware';
import { csrfProtection } from './middleware/csrf.middleware';
import { hashPassword, verifyPassword, sha256, sha256Base64Url } from './infrastructure/crypto/hashing';
import { encrypt, decrypt } from './infrastructure/crypto/encryption';

describe('UniPass Security & Middleware', () => {
  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await hashPassword('StrongPass123!');
    expect(await verifyPassword('StrongPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('encrypts and decrypts secrets with AES-256-GCM', () => {
    const secret = 'JBSWY3DPEHPK3PXP';
    const encrypted = encrypt(secret);
    expect(encrypted).not.toBe(secret);
    expect(decrypt(encrypted)).toBe(secret);
  });

  it('computes SHA-256 and PKCE S256 base64url digests', () => {
    expect(sha256('hello')).toHaveLength(64);
    expect(sha256Base64Url('verifier')).not.toContain('=');
  });

  it('enforces requireAuth and requireAdmin RBAC', () => {
    const next = jest.fn();
    requireAuth({} as never, {} as never, next);
    expect(next.mock.calls[0][0].statusCode).toBe(401);

    const nextAdmin = jest.fn();
    requireAdmin(
      { user: { id: '1', email: 'u@test.com', role: 'user', firstName: '', lastName: '', mfaEnabled: false } } as never,
      {} as never,
      nextAdmin
    );
    expect(nextAdmin.mock.calls[0][0].statusCode).toBe(403);
  });

  it('enforces ABAC MFA policy', () => {
    const next = jest.fn();
    const guard = requireAbac({ requireMfa: true });
    guard(
      { user: { id: '1', email: 'u@test.com', role: 'user', firstName: '', lastName: '', mfaEnabled: false } } as never,
      {} as never,
      next
    );
    expect(next.mock.calls[0][0].code).toBe('MFA_REQUIRED');

    const nextOk = jest.fn();
    guard(
      { user: { id: '1', email: 'u@test.com', role: 'user', firstName: '', lastName: '', mfaEnabled: true } } as never,
      {} as never,
      nextOk
    );
    expect(nextOk).toHaveBeenCalledWith();
  });

  it('allows GET requests in CSRF middleware', () => {
    const next = jest.fn();
    csrfProtection({ method: 'GET', path: '/api/clients', headers: {} } as never, {} as never, next);
    expect(next).toHaveBeenCalledWith();
  });
});
