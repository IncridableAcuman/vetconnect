import { z } from 'zod';

export const providerApplicationSchema = z.object({
  applicationNote: z
    .string()
    .trim()
    .max(2000, 'Izoh 2000 belgidan oshmasligi kerak')
    .optional(),
});

export type ProviderApplicationFormValues = z.infer<typeof providerApplicationSchema>;
