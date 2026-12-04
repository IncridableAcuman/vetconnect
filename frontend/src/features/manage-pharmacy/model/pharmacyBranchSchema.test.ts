import { describe, expect, it } from 'vitest';
import { pharmacyBranchSchema } from './pharmacyBranchSchema';

const valid = {
  name: 'Markaziy dorixona',
  description: 'Veterinariya dorixonasi',
  phone: '+998901234567',
  regionId: 'region-1',
  districtId: 'district-1',
  address: '12 Navoi street',
  workingHours: '09:00-21:00',
};

describe('pharmacyBranchSchema', () => {
  it('accepts a complete valid branch', () => {
    expect(pharmacyBranchSchema.safeParse(valid).success).toBe(true);
  });

  it('requires pharmacy name', () => {
    const result = pharmacyBranchSchema.safeParse({ ...valid, name: '   ' });
    expect(result.success).toBe(false);
  });

  it('requires phone number', () => {
    expect(pharmacyBranchSchema.safeParse({ ...valid, phone: '' }).success).toBe(false);
  });

  it('requires region selection', () => {
    expect(pharmacyBranchSchema.safeParse({ ...valid, regionId: '' }).success).toBe(false);
  });

  it('requires district selection', () => {
    expect(pharmacyBranchSchema.safeParse({ ...valid, districtId: '' }).success).toBe(false);
  });

  it('requires address', () => {
    expect(pharmacyBranchSchema.safeParse({ ...valid, address: ' ' }).success).toBe(false);
  });

  it('requires working hours', () => {
    expect(pharmacyBranchSchema.safeParse({ ...valid, workingHours: '' }).success).toBe(false);
  });

  it('makes description optional', () => {
    const { description, ...rest } = valid;
    expect(pharmacyBranchSchema.safeParse(rest).success).toBe(true);
    expect(pharmacyBranchSchema.safeParse({ ...valid, description: '' }).success).toBe(true);
  });

  it('rejects overly long name', () => {
    expect(pharmacyBranchSchema.safeParse({ ...valid, name: 'a'.repeat(151) }).success).toBe(false);
  });

  it('never includes moderation or identity fields in output', () => {
    const result = pharmacyBranchSchema.safeParse({ ...valid, approvalStatus: 'APPROVED', providerUserId: 'x' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty('approvalStatus');
      expect(result.data).not.toHaveProperty('providerUserId');
    }
  });
});
