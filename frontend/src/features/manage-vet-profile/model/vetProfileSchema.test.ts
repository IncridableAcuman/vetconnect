import { describe, expect, it } from 'vitest';
import { vetProfileSchema } from './vetProfileSchema';

const VALID = {
  firstName: 'Sardor',
  lastName: 'Rahimov',
  professionalTitle: 'Dr. vet. med.',
  specialization: 'Cattle',
  experienceYears: 8,
  education: 'Tashkent Veterinary Institute',
  description: 'Experienced cattle veterinarian',
  phone: '+998901234567',
  regionId: '22222222-2222-2222-2222-222222222222',
  districtId: '33333333-3333-3333-3333-333333333333',
  address: '12 Navoi street',
};

describe('vetProfileSchema', () => {
  it('accepts a valid profile', () => {
    expect(vetProfileSchema.safeParse(VALID).success).toBe(true);
  });

  it('rejects missing firstName', () => {
    const result = vetProfileSchema.safeParse({ ...VALID, firstName: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.firstName).toContain('Ism kiritilishi shart');
    }
  });

  it('rejects missing professionalTitle', () => {
    const result = vetProfileSchema.safeParse({ ...VALID, professionalTitle: '  ' });
    expect(result.success).toBe(false);
  });

  it('rejects missing specialization', () => {
    expect(vetProfileSchema.safeParse({ ...VALID, specialization: '' }).success).toBe(false);
  });

  it('rejects negative experience', () => {
    const result = vetProfileSchema.safeParse({ ...VALID, experienceYears: -1 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.experienceYears?.[0]).toMatch(/0 dan kichik/);
    }
  });

  it('rejects experience above 80', () => {
    expect(vetProfileSchema.safeParse({ ...VALID, experienceYears: 81 }).success).toBe(false);
  });

  it('rejects non-integer experience', () => {
    expect(vetProfileSchema.safeParse({ ...VALID, experienceYears: 3.5 }).success).toBe(false);
  });

  it('rejects missing phone', () => {
    expect(vetProfileSchema.safeParse({ ...VALID, phone: '' }).success).toBe(false);
  });

  it('rejects missing region or district', () => {
    expect(vetProfileSchema.safeParse({ ...VALID, regionId: '' }).success).toBe(false);
    expect(vetProfileSchema.safeParse({ ...VALID, districtId: '' }).success).toBe(false);
  });

  it('rejects missing address', () => {
    expect(vetProfileSchema.safeParse({ ...VALID, address: '' }).success).toBe(false);
  });

  it('allows optional education and description', () => {
    const { education, description, ...rest } = VALID;
    void education; void description;
    expect(vetProfileSchema.safeParse(rest).success).toBe(true);
  });

  it('ignores moderation fields on input (no client-controlled approval)', () => {
    const result = vetProfileSchema.safeParse({ ...VALID, approvalStatus: 'APPROVED', providerUserId: 'x' });
    // schema strips unknown keys; moderation fields are not part of output
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.data as Record<string, unknown>).approvalStatus).toBeUndefined();
      expect((result.data as Record<string, unknown>).providerUserId).toBeUndefined();
    }
  });
});
