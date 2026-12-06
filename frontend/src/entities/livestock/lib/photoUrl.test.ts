import { describe, expect, it } from 'vitest';
import { resolvePhotoUrl, toApiPath } from './photoUrl';

describe('photoUrl', () => {
  it('prefixes root-relative backend photo urls with the API origin', () => {
    expect(resolvePhotoUrl('/api/v1/livestock/1/photos/2')).toBe(
      'http://localhost:8080/api/v1/livestock/1/photos/2',
    );
  });

  it('leaves absolute, blob, data and non-API urls untouched', () => {
    expect(resolvePhotoUrl('https://cdn.example/x.png')).toBe('https://cdn.example/x.png');
    expect(resolvePhotoUrl('blob:abc')).toBe('blob:abc');
    expect(resolvePhotoUrl('data:image/png;base64,xx')).toBe('data:image/png;base64,xx');
    expect(resolvePhotoUrl('/x/p1')).toBe('/x/p1');
    expect(resolvePhotoUrl('')).toBe('');
  });

  it('converts a backend photo url into an API-client path', () => {
    expect(toApiPath('/api/v1/livestock/1/photos/2')).toBe('/livestock/1/photos/2');
    expect(toApiPath('http://localhost:8080/api/v1/livestock/1/photos/2')).toBe('/livestock/1/photos/2');
    expect(toApiPath('/livestock/1/photos/2')).toBe('/livestock/1/photos/2');
  });
});
