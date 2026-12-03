import { describe, expect, it } from 'vitest';
import { loginSchema } from './loginSchema';

describe('loginSchema', () => {
  it('accepts a normalized Uzbekistan phone number and password', () => {
    const result = loginSchema.safeParse({
      phoneNumber: '+998901234567',
      password: 'Password123',
    });

    expect(result.success).toBe(true);
  });

  it('rejects missing credentials with Uzbek messages', () => {
    const result = loginSchema.safeParse({ phoneNumber: '', password: '' });

    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toContain('Telefon raqami kiritilishi shart');
      expect(messages).toContain('Parol kiritilishi shart');
    }
  });

  it('rejects a phone number that is not in +998XXXXXXXXX format', () => {
    const result = loginSchema.safeParse({
      phoneNumber: '901234567',
      password: 'Password123',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        'Telefon raqami +998XXXXXXXXX formatida bo‘lishi kerak',
      );
    }
  });
});
