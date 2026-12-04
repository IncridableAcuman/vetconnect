import { z } from 'zod';

export const vetProfileSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, 'Ism kiritilishi shart')
    .max(100, 'Ism 100 belgidan oshmasligi kerak'),
  lastName: z
    .string()
    .trim()
    .min(1, 'Familiya kiritilishi shart')
    .max(100, 'Familiya 100 belgidan oshmasligi kerak'),
  professionalTitle: z
    .string()
    .trim()
    .min(1, 'Kasbiy unvon kiritilishi shart')
    .max(150, 'Kasbiy unvon 150 belgidan oshmasligi kerak'),
  specialization: z
    .string()
    .trim()
    .min(1, 'Mutaxassislik kiritilishi shart')
    .max(100, 'Mutaxassislik 100 belgidan oshmasligi kerak'),
  experienceYears: z
    .number({ invalid_type_error: 'Tajriba yillari kiritilishi shart' })
    .int('Tajriba yillari butun son bo\'lishi kerak')
    .min(0, 'Tajriba yillari 0 dan kichik bo\'lishi mumkin emas')
    .max(80, 'Tajriba yillari 80 dan katta bo\'lishi mumkin emas'),
  education: z.string().trim().max(2000, 'Ma\'lumotnoma 2000 belgidan oshmasligi kerak').optional(),
  description: z.string().trim().max(5000, 'Tavsif 5000 belgidan oshmasligi kerak').optional(),
  phone: z
    .string()
    .trim()
    .min(1, 'Telefon raqami kiritilishi shart')
    .max(32, 'Telefon raqami juda uzun'),
  regionId: z.string().min(1, 'Viloyat tanlanishi shart'),
  districtId: z.string().min(1, 'Tuman tanlanishi shart'),
  address: z
    .string()
    .trim()
    .min(1, 'Manzil kiritilishi shart')
    .max(255, 'Manzil 255 belgidan oshmasligi kerak'),
});

export type VetProfileFormValues = z.infer<typeof vetProfileSchema>;

export const emptyVetProfileValues: VetProfileFormValues = {
  firstName: '',
  lastName: '',
  professionalTitle: '',
  specialization: '',
  experienceYears: 0,
  education: '',
  description: '',
  phone: '',
  regionId: '',
  districtId: '',
  address: '',
};
