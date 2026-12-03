import { z } from 'zod';
import { UZBEK_PHONE_MESSAGE, UZBEK_PHONE_PATTERN } from '@/shared/lib/phone';

export const loginSchema = z.object({
  phoneNumber: z
    .string()
    .trim()
    .min(1, 'Telefon raqami kiritilishi shart')
    .regex(UZBEK_PHONE_PATTERN, UZBEK_PHONE_MESSAGE),
  password: z.string().min(1, 'Parol kiritilishi shart'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
