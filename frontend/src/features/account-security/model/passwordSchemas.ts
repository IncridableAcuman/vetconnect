import { z } from 'zod';

/**
 * Password policy mirrored from the backend: 8-72 characters with at least one
 * letter and one digit. Confirmation is checked client-side for fast feedback;
 * the backend re-validates every rule.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;

const newPasswordField = z
  .string()
  .min(1, 'Yangi parol kiritilishi shart')
  .min(PASSWORD_MIN_LENGTH, 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak')
  .max(PASSWORD_MAX_LENGTH, 'Parol 72 tadan ko‘p bo‘lmasligi kerak')
  .regex(PASSWORD_PATTERN, 'Parolda kamida bitta harf va bitta raqam bo‘lishi kerak');

const confirmPasswordField = z.string().min(1, 'Parolni tasdiqlash kiritilishi shart');

const passwordsMatch = (values: { newPassword: string; confirmPassword: string }) =>
  values.newPassword === values.confirmPassword;

const MISMATCH_MESSAGE = 'Parollar mos kelmadi';

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Joriy parol kiritilishi shart'),
    newPassword: newPasswordField,
    confirmPassword: confirmPasswordField,
  })
  .refine(passwordsMatch, {
    path: ['confirmPassword'],
    message: MISMATCH_MESSAGE,
  });

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Elektron pochta kiritilishi shart')
    .email('Elektron pochta manzili noto‘g‘ri'),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Tiklash tokeni topilmadi'),
    newPassword: newPasswordField,
    confirmPassword: confirmPasswordField,
  })
  .refine(passwordsMatch, {
    path: ['confirmPassword'],
    message: MISMATCH_MESSAGE,
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
