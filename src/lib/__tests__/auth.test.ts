import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  loginSchema,
  sanitizeAdminRedirectPath,
} from '@/lib/validators/auth';
import {
  constantTimeCompare,
  formatLockoutRemaining,
  hashPassword,
  verifyAdminCredentials,
} from '@/lib/auth';
import {
  resolveSessionMaxAge,
  signAdminToken,
  verifyAdminToken,
} from '@/lib/auth-edge';
import {
  SESSION_MAX_AGE_SECONDS,
  SESSION_REMEMBER_MAX_AGE_SECONDS,
} from '@/constants/routes';

describe('Admin Auth Validators', () => {
  it('accepts valid login payload with rememberMe and 6-digit TOTP', () => {
    const parsed = loginSchema.safeParse({
      email: '  abhishekgarg959@gmail.com  ',
      password: 'StrongPassword!123',
      rememberMe: true,
      totpCode: '123456',
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.email, 'abhishekgarg959@gmail.com');
      assert.equal(parsed.data.rememberMe, true);
      assert.equal(parsed.data.totpCode, '123456');
      assert.equal(parsed.data.mode, 'login');
    }
  });

  it('rejects malformed email, short password, and non-6-digit TOTP codes', () => {
    assert.equal(
      loginSchema.safeParse({ email: 'not-an-email', password: 'validpassword' }).success,
      false,
    );
    assert.equal(
      loginSchema.safeParse({ email: 'admin@example.com', password: '123' }).success,
      false,
    );
    assert.equal(
      loginSchema.safeParse({
        email: 'admin@example.com',
        password: 'validpassword',
        totpCode: '12ab56',
      }).success,
      false,
    );
  });

  it('sanitizes post-login redirect targets to block open redirects', () => {
    assert.equal(sanitizeAdminRedirectPath('/admin/projects'), '/admin/projects');
    assert.equal(sanitizeAdminRedirectPath('/admin/articles?status=draft'), '/admin/articles?status=draft');
    assert.equal(sanitizeAdminRedirectPath('/admin/login'), '/admin');
    assert.equal(sanitizeAdminRedirectPath('//evil.com/admin'), '/admin');
    assert.equal(sanitizeAdminRedirectPath('https://evil.com/admin'), '/admin');
    assert.equal(sanitizeAdminRedirectPath('/projects'), '/admin');
    assert.equal(sanitizeAdminRedirectPath('/admin\r\nLocation: https://evil.com'), '/admin');
    assert.equal(sanitizeAdminRedirectPath(null), '/admin');
  });
});

describe('Admin Auth Cryptography & Session Tokens', () => {
  it('compares strings in constant time regardless of length', () => {
    assert.equal(constantTimeCompare('admin@example.com', 'admin@example.com'), true);
    assert.equal(constantTimeCompare('admin@example.com', 'admin@example.org'), false);
    assert.equal(constantTimeCompare('short', 'much-longer-string'), false);
  });

  it('verifies matching admin email + bcrypt password and rejects mismatches', async () => {
    const hash = await hashPassword('SuperSecretPass!99');

    const valid = await verifyAdminCredentials(
      'AbhishekGarg959@Gmail.com',
      'abhishekgarg959@gmail.com',
      'SuperSecretPass!99',
      hash,
    );
    assert.equal(valid, true);

    const wrongPassword = await verifyAdminCredentials(
      'abhishekgarg959@gmail.com',
      'abhishekgarg959@gmail.com',
      'WrongPass!99',
      hash,
    );
    assert.equal(wrongPassword, false);

    const wrongEmail = await verifyAdminCredentials(
      'attacker@evil.com',
      'abhishekgarg959@gmail.com',
      'SuperSecretPass!99',
      hash,
    );
    assert.equal(wrongEmail, false);
  });

  it('signs and verifies 7-day standard and 30-day rememberMe JWT sessions', async () => {
    assert.equal(resolveSessionMaxAge(false), SESSION_MAX_AGE_SECONDS);
    assert.equal(resolveSessionMaxAge(true), SESSION_REMEMBER_MAX_AGE_SECONDS);

    const standardToken = await signAdminToken({
      sub: 'admin-primary',
      email: 'abhishekgarg959@gmail.com',
      role: 'admin',
      rememberMe: false,
    });
    const standardSession = await verifyAdminToken(standardToken);
    assert.ok(standardSession);
    assert.equal(standardSession.email, 'abhishekgarg959@gmail.com');
    assert.equal(standardSession.rememberMe, false);
    assert.ok(standardSession.exp && standardSession.iat);
    assert.equal(standardSession.exp - standardSession.iat, SESSION_MAX_AGE_SECONDS);

    const rememberedToken = await signAdminToken({
      sub: 'admin-primary',
      email: 'abhishekgarg959@gmail.com',
      role: 'admin',
      rememberMe: true,
    });
    const rememberedSession = await verifyAdminToken(rememberedToken);
    assert.ok(rememberedSession);
    assert.equal(rememberedSession.rememberMe, true);
    assert.ok(rememberedSession.exp && rememberedSession.iat);
    assert.equal(rememberedSession.exp - rememberedSession.iat, SESSION_REMEMBER_MAX_AGE_SECONDS);

    // Tampered token must fail verification
    const tampered = `${rememberedToken.slice(0, -4)}xxxx`;
    assert.equal(await verifyAdminToken(tampered), null);
  });

  it('formats remaining lockout duration clearly', () => {
    assert.equal(formatLockoutRemaining(45), '45s');
    assert.equal(formatLockoutRemaining(900), '15m');
    assert.equal(formatLockoutRemaining(860), '14m 20s');
    assert.equal(formatLockoutRemaining(0), '1s');
  });
});
