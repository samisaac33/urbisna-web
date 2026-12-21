export const DEFAULT_STUDIO_SLUG = 'casa-mama';

export const STUDIO_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export type StudioProjectMeta = {
  slug: string;
  name: string;
  createdAt: string | null;
  template: boolean;
  hasCover: boolean;
};

export function normalizeStudioSlug(raw: string | null | undefined): string {
  const s = (raw ?? DEFAULT_STUDIO_SLUG).trim().toLowerCase();
  if (!STUDIO_SLUG_RE.test(s)) return DEFAULT_STUDIO_SLUG;
  return s;
}

export function isValidStudioSlug(raw: string): boolean {
  return STUDIO_SLUG_RE.test(raw.trim().toLowerCase());
}

export function slugifyProjectName(name: string): string {
  const ascii = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
  const slug = ascii.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return (slug.slice(0, 48) || 'proyecto').replace(/^-+|-+$/g, '');
}
