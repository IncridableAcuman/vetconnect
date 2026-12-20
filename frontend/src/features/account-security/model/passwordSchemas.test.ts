import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from './passwordSchemas';

const STRONG = 'Password123';

describe('passwordSchemas', () => {
  it('accepts a valid change-password payload', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: STRONG,
      confirmPassword: STRONG,
    });
    expect(result.success).toBe(true);
  });

  it('rejects a weak new password', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: 'short',
      confirmPassword: 'short',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toContain(
        'Parol kamida 8 ta belgidan iborat bo‘lishi kerak',
      );
    }
  });

  it('rejects a password without a digit', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: 'OnlyLetters',
      confirmPassword: 'OnlyLetters',
    });
    expect(result.success).toBe(false);
  });

  it('reports a confirmation mismatch on the confirmation field', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: STRONG,
      confirmPassword: 'Different123',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['confirmPassword']);
      expect(result.error.issues[0]?.message).toBe('Parollar mos kelmadi');
    }
  });

  it('validates the forgot-password email', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
    expect(forgotPasswordSchema.safeParse({ email: 'user@example.com' }).success).toBe(true);
  });

  it('requires a token for reset', () => {
    const result = resetPasswordSchema.safeParse({
      token: '',
      newPassword: STRONG,
      confirmPassword: STRONG,
    });
    expect(result.success).toBe(false);
  });
});
