import { z } from 'zod';

export const pharmacyBranchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Dorixona nomi kiritilishi shart')
    .max(150, 'Dorixona nomi 150 belgidan oshmasligi kerak'),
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
  workingHours: z
    .string()
    .trim()
    .min(1, 'Ish vaqti kiritilishi shart')
    .max(150, 'Ish vaqti 150 belgidan oshmasligi kerak'),
});

export type PharmacyBranchFormValues = z.infer<typeof pharmacyBranchSchema>;

export const emptyPharmacyBranchValues: PharmacyBranchFormValues = {
  name: '',
  description: '',
  phone: '',
  regionId: '',
  districtId: '',
  address: '',
  workingHours: '',
};
