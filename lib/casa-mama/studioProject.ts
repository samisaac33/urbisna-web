import { AsyncLocalStorage } from 'node:async_hooks';
import {
  DEFAULT_STUDIO_SLUG,
  normalizeStudioSlug,
} from '@/lib/casa-mama/studioProjectShared';

export {
  DEFAULT_STUDIO_SLUG,
  isValidStudioSlug,
  normalizeStudioSlug,
  slugifyProjectName,
  type StudioProjectMeta,
} from '@/lib/casa-mama/studioProjectShared';

const als = new AsyncLocalStorage<string>();

export function studioSlugFromRequest(request: Request): string {
  const header = request.headers.get('x-studio-project');
  const query = new URL(request.url).searchParams.get('project');
  return normalizeStudioSlug(header || query);
}

export function runWithStudioProject<T>(slug: string, fn: () => T): T {
  return als.run(normalizeStudioSlug(slug), fn);
}

export function getStudioProject(): string {
  return als.getStore() ?? DEFAULT_STUDIO_SLUG;
}
