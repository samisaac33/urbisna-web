import type { AgencyStoreContext } from '@/lib/marketing-b2c/types';

export function loadAgencyStoreContext(storeId?: string): AgencyStoreContext {
  const slug = process.env.MARKETING_AGENCY_SLUG?.trim() || 'urbisna';
  const id = storeId?.trim() || process.env.MARKETING_AGENCY_ID?.trim() || slug;

  return {
    storeId: id,
    name: process.env.MARKETING_AGENCY_NAME?.trim() || 'Urbisna Inmobiliaria',
    slug,
    tagline:
      process.env.MARKETING_AGENCY_TAGLINE?.trim() ||
      'Compra, venta y alquiler en Manabí con acompañamiento profesional',
    logoUrl: process.env.MARKETING_AGENCY_LOGO_URL?.trim() || '/logo.png',
    serviceArea:
      process.env.MARKETING_AGENCY_SERVICE_AREA?.trim() ||
      'Portoviejo · Manta · Manabí',
    instagramUrl: process.env.MARKETING_INSTAGRAM_URL?.trim(),
  };
}