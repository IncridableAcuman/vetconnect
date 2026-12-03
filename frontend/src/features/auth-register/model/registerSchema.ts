import { z } from 'zod';
import { UZBEK_PHONE_MESSAGE, UZBEK_PHONE_PATTERN } from '@/shared/lib/phone';

export const registerSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, 'Ism kiritilishi shart')
      .max(60, 'Ism 60 belgidan oshmasligi kerak'),
    lastName: z
      .string()
      .trim()
      .min(1, 'Familiya kiritilishi shart')
      .max(60, 'Familiya 60 belgidan oshmasligi kerak'),
    phoneNumber: z
      .string()
      .trim()
      .min(1, 'Telefon raqami kiritilishi shart')
      .regex(UZBEK_PHONE_PATTERN, UZBEK_PHONE_MESSAGE),
    email: z
      .string()
      .trim()
      .max(255, 'Elektron pochta juda uzun')
      .email('Elektron pochta manzili noto‘g‘ri')
      .optional()
      .or(z.literal('')),
    password: z
      .string()
      .min(8, 'Parol kamida 8 belgidan iborat bo‘lishi kerak')
      .max(72, 'Parol 72 belgidan oshmasligi kerak')
      .regex(/[A-Za-z]/, 'Parolda kamida bitta harf bo‘lishi kerak')
      .regex(/\d/, 'Parolda kamida bitta raqam bo‘lishi kerak'),
    confirmPassword: z.string().min(1, 'Parolni tasdiqlang'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Parollar mos kelmadi',
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;
