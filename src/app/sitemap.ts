import type { MetadataRoute } from 'next';
import { MARKETING_ORIGIN, marketingPaths } from '@/lib/marketing.mjs';
export default function sitemap(): MetadataRoute.Sitemap {
  return marketingPaths.map(path => ({ url: new URL(path, MARKETING_ORIGIN).href }));
}
