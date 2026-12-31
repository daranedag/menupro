import type { MetadataRoute } from 'next';
import { MARKETING_ORIGIN, isNonProduction } from '@/lib/marketing.mjs';
export default function robots(): MetadataRoute.Robots {
  if (isNonProduction()) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/app', '/api/'] }, sitemap: new URL('/sitemap.xml', MARKETING_ORIGIN).href };
}
