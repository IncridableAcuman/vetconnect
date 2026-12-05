import { z } from 'zod';

export const profileSchema = z.object({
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
  email: z
    .string()
    .trim()
    .max(255, 'Elektron pochta juda uzun')
    .email('Elektron pochta manzili noto‘g‘ri')
    .optional()
    .or(z.literal('')),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;
