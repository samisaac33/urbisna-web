import { DEFAULT_STUDIO_SLUG } from '@/lib/casa-mama/studioProjectShared';

let clientSlug = DEFAULT_STUDIO_SLUG;

export function setClientStudioProject(slug: string) {
  clientSlug = slug.trim().toLowerCase() || DEFAULT_STUDIO_SLUG;
}

export function getClientStudioProject(): string {
  return clientSlug;
}
