import type { NextConfig } from "next";

/** Caché agresiva: 1 año en CDN/navegador; SWR de 7 días para revalidación en segundo plano. */
const SUPABASE_IMAGE_CACHE_CONTROL =
  "public, max-age=31536000, stale-while-revalidate=604800, immutable";

/** Alineado con app/sitemap.ts revalidate = 300 (5 minutos). */
const SITEMAP_CACHE_CONTROL =
  "public, max-age=300, s-maxage=300, stale-while-revalidate=60";

/** Redirecciones 301 de filtros ?q= hacia landing pages SEO por ciudad. */
const CITY_QUERY_REDIRECTS = [
  { q: "Portoviejo", slug: "portoviejo" },
  { q: "Manta", slug: "manta" },
  { q: "Montecristi", slug: "montecristi" },
  { q: "Santa Ana", slug: "santa-ana" },
  { q: "Crucita", slug: "crucita" },
  { q: "Jipijapa", slug: "jipijapa" },
  { q: "Pedernales", slug: "pedernales" },
  { q: "Bahía de Caráquez", slug: "bahia-de-caraquez" },
  { q: "Chone", slug: "chone" },
  { q: "El Carmen", slug: "el-carmen" },
  { q: "Jaramijó", slug: "jaramijo" },
] as const;

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.urbisna.com" }],
        destination: "https://urbisna.com/:path*",
        permanent: true,
      },
      ...CITY_QUERY_REDIRECTS.map(({ q, slug }) => ({
        source: "/propiedades",
        has: [{ type: "query" as const, key: "q", value: q }],
        destination: `/propiedades/ciudad/${slug}`,
        permanent: true,
      })),
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
    /** TTL del caché interno de next/image para URLs remotas (incluye bucket Supabase). */
    minimumCacheTTL: 31536000,
  },
  async headers() {
    const headerRules: Awaited<ReturnType<NonNullable<NextConfig["headers"]>>> = [
      {
        source: "/sitemap.xml",
        headers: [
          {
            key: "Cache-Control",
            value: SITEMAP_CACHE_CONTROL,
          },
        ],
      },
      {
        source: "/_next/image",
        has: [
          {
            type: "query",
            key: "url",
            value: "(.*supabase\\.co.*)",
          },
        ],
        headers: [
          {
            key: "Cache-Control",
            value: SUPABASE_IMAGE_CACHE_CONTROL,
          },
        ],
      },
    ];

    return headerRules;
  },
};

export default nextConfig;
