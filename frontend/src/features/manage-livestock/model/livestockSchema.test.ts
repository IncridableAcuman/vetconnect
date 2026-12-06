import { describe, expect, it } from 'vitest';
import { livestockSchema, numberInputValue } from './livestockSchema';

const valid = {
  title: 'Qoramol sotiladi', description: 'Sog\'lom', livestockType: 'CATTLE' as const, breed: 'Holstein',
  gender: 'FEMALE' as const, ageInMonths: 24, quantity: 1, price: 1000000, currency: 'UZS' as const,
  regionId: 'r', districtId: 'd', address: '12 Navoi', contactPhone: '+998901234567',
};

describe('livestockSchema', () => {
  it('accepts valid listing', () => expect(livestockSchema.safeParse(valid).success).toBe(true));
  it('requires title', () => expect(livestockSchema.safeParse({ ...valid, title: ' ' }).success).toBe(false));
  it('requires description', () => expect(livestockSchema.safeParse({ ...valid, description: '' }).success).toBe(false));
  it('requires type', () => expect(livestockSchema.safeParse({ ...valid, livestockType: 'X' }).success).toBe(false));
  it('requires gender', () => expect(livestockSchema.safeParse({ ...valid, gender: 'X' }).success).toBe(false));
  it('requires region/district', () => {
    expect(livestockSchema.safeParse({ ...valid, regionId: '' }).success).toBe(false);
    expect(livestockSchema.safeParse({ ...valid, districtId: '' }).success).toBe(false);
  });
  it('requires contact phone', () => expect(livestockSchema.safeParse({ ...valid, contactPhone: '' }).success).toBe(false));
  it('quantity positive integer', () => {
    expect(livestockSchema.safeParse({ ...valid, quantity: 0 }).success).toBe(false);
    expect(livestockSchema.safeParse({ ...valid, quantity: 1.5 }).success).toBe(false);
  });
  it('price non-negative', () => expect(livestockSchema.safeParse({ ...valid, price: -1 }).success).toBe(false));
  it('requires quantity and price instead of defaulting them', () => {
    expect(livestockSchema.safeParse({ ...valid, quantity: undefined }).success).toBe(false);
    expect(livestockSchema.safeParse({ ...valid, price: undefined }).success).toBe(false);
  });
  it('maps empty numeric inputs to undefined, not NaN', () => {
    expect(numberInputValue('')).toBeUndefined();
    expect(numberInputValue('12')).toBe(12);
    expect(livestockSchema.safeParse({ ...valid, ageInMonths: numberInputValue('') }).success).toBe(true);
    expect(livestockSchema.safeParse({ ...valid, weightKg: numberInputValue('') }).success).toBe(true);
  });
  it('ageInMonths optional non-negative int', () => {
    expect(livestockSchema.safeParse({ ...valid, ageInMonths: undefined }).success).toBe(true);
    expect(livestockSchema.safeParse({ ...valid, ageInMonths: -1 }).success).toBe(false);
  });
  it('weight optional', () => expect(livestockSchema.safeParse({ ...valid, weightKg: undefined }).success).toBe(true));
  it('currency UZS only', () => expect(livestockSchema.safeParse({ ...valid, currency: 'USD' }).success).toBe(false));
  it('no moderation/owner fields', () => {
    const r = livestockSchema.safeParse({ ...valid, moderationStatus: 'APPROVED', ownerUserId: 'x' });
    if (r.success) { expect(r.data).not.toHaveProperty('moderationStatus'); expect(r.data).not.toHaveProperty('ownerUserId'); }
  });
});
