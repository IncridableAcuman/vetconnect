import { describe, expect, it } from 'vitest';
import { providerApplicationSchema } from './providerApplicationSchema';

describe('providerApplicationSchema', () => {
  it('accepts an empty or missing note because the backend treats it as optional', () => {
    expect(providerApplicationSchema.parse({ applicationNote: '' })).toEqual({
      applicationNote: '',
    });
    expect(providerApplicationSchema.parse({})).toEqual({});
    expect(providerApplicationSchema.parse({ applicationNote: '   ' })).toEqual({
      applicationNote: '',
    });
  });

  it('trims surrounding whitespace from the note', () => {
    expect(
      providerApplicationSchema.parse({ applicationNote: '  Beshta yillik tajriba  ' }),
    ).toEqual({ applicationNote: 'Beshta yillik tajriba' });
  });

  it('rejects a note longer than the backend limit of 2000 characters', () => {
    let message: string | undefined;
    try {
      providerApplicationSchema.parse({ applicationNote: 'a'.repeat(2001) });
    } catch (error) {
      message = (error as { issues: { message: string }[] }).issues[0]?.message;
    }

    expect(message).toBe('Izoh 2000 belgidan oshmasligi kerak');
  });

  it('accepts a note of exactly 2000 characters', () => {
    expect(
      providerApplicationSchema.parse({ applicationNote: 'a'.repeat(2000) }).applicationNote,
    ).toHaveLength(2000);
  });
});
