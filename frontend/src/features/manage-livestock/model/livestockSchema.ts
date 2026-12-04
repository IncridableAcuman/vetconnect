import { z } from 'zod';

export const LIVESTOCK_TYPES = ['CATTLE', 'SHEEP', 'GOAT', 'HORSE', 'OTHER'] as const;
export const LIVESTOCK_GENDERS = ['MALE', 'FEMALE', 'MIXED'] as const;

export const livestockSchema = z.object({
  title: z.string().trim().min(1, 'Sarlavha kiritilishi shart').max(160, 'Sarlavha 160 belgidan oshmasligi kerak'),
  description: z.string().trim().min(1, 'Tavsif kiritilishi shart').max(5000, 'Tavsif juda uzun'),
  livestockType: z.enum(LIVESTOCK_TYPES, { errorMap: () => ({ message: 'Chorva turi tanlanishi shart' }) }),
  breed: z.string().trim().max(100, 'Turkum juda uzun').optional().or(z.literal('')),
  gender: z.enum(LIVESTOCK_GENDERS, { errorMap: () => ({ message: 'Jins tanlanishi shart' }) }),
  ageInMonths: z
    .number({ invalid_type_error: 'Yosh kiritilishi shart' })
    .int('Yosh butun son bo\'lishi kerak')
    .min(0, 'Yosh 0 dan kichik bo\'lishi mumkin emas')
    .max(600, 'Yosh juda katta')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  weightKg: z
    .number({ invalid_type_error: 'Vazn noto\'g\'ri' })
    .min(0, 'Vazn 0 dan kichik bo\'lishi mumkin emas')
    .optional()
    .or(z.literal('').transform(() => undefined)),
  quantity: z.number({ invalid_type_error: 'Soni kiritilishi shart' }).int('Soni butun son bo\'lishi kerak').min(1, 'Soni kamida 1 bo\'lishi kerak').max(10000, 'Soni juda katta'),
  price: z.number({ invalid_type_error: 'Narx kiritilishi shart' }).min(0, 'Narx 0 dan kichik bo\'lishi mumkin emas'),
  currency: z.literal('UZS').default('UZS'),
  regionId: z.string().min(1, 'Viloyat tanlanishi shart'),
  districtId: z.string().min(1, 'Tuman tanlanishi shart'),
  address: z.string().trim().max(255, 'Manzil juda uzun').optional().or(z.literal('')),
  contactPhone: z.string().trim().min(1, 'Telefon raqami kiritilishi shart').max(32, 'Telefon raqami juda uzun'),
});

export type LivestockFormValues = z.infer<typeof livestockSchema>;

export const emptyLivestockValues: LivestockFormValues = {
  title: '', description: '', livestockType: 'CATTLE', breed: '', gender: 'MALE',
  ageInMonths: undefined, weightKg: undefined, quantity: 1, price: 0, currency: 'UZS',
  regionId: '', districtId: '', address: '', contactPhone: '',
};
