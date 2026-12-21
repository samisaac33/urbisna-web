import { describe, expect, it } from 'vitest';
import { slugifyProjectName, isValidStudioSlug } from '@/lib/casa-mama/studioProjectShared';

describe('slugifyProjectName', () => {
  it('quita acentos y espacios', () => {
    expect(slugifyProjectName('Casa Mamá Norte')).toBe('casa-mama-norte');
  });
});

describe('isValidStudioSlug', () => {
  it('acepta slugs simples', () => {
    expect(isValidStudioSlug('lote-12')).toBe(true);
    expect(isValidStudioSlug('Casa Mama')).toBe(false);
  });
});
