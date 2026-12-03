import { describe, expect, it } from 'vitest';
import { registerSchema } from './registerSchema';

const validRegistration = {
  firstName: 'Alisher',
  lastName: 'Karimov',
  phoneNumber: '+998901234567',
  email: 'alisher@example.uz',
  password: 'Password123',
  confirmPassword: 'Password123',
};

describe('registerSchema', () => {
  it('accepts valid registration data', () => {
    expect(registerSchema.safeParse(validRegistration).success).toBe(true);
  });

  it('treats an empty email as optional', () => {
    expect(
      registerSchema.safeParse({ ...validRegistration, email: '' }).success,
    ).toBe(true);
  });

  it('requires matching passwords', () => {
    const result = registerSchema.safeParse({
      ...validRegistration,
      confirmPassword: 'Different123',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['confirmPassword']);
      expect(result.error.issues[0]?.message).toBe('Parollar mos kelmadi');
    }
  });

  it('requires a password with a letter and a digit of at least 8 chars', () => {
    const result = registerSchema.safeParse({
      ...validRegistration,
      password: 'short',
      confirmPassword: 'short',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((issue) => issue.message);
      expect(messages).toContain('Parol kamida 8 belgidan iborat bo‘lishi kerak');
      expect(messages).toContain('Parolda kamida bitta raqam bo‘lishi kerak');
    }
  });

  it('rejects an invalid email address', () => {
    const result = registerSchema.safeParse({
      ...validRegistration,
      email: 'not-an-email',
    });

    expect(result.success).toBe(false);
  });
});
