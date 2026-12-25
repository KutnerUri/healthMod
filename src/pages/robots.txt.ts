// robots.txt, built from `site` (SITE_URL) so the sitemap line is always the full URL of this deploy.
// As in the Astro docs: https://docs.astro.build/en/guides/integrations-guide/sitemap/#sitemap-link-in-robotstxt
import type { APIRoute } from 'astro';

const getRobotsTxt = (sitemapURL: URL) => `
User-agent: *
Allow: /

Sitemap: ${sitemapURL.href}
`;

export const GET: APIRoute = ({ site }) => {
  const sitemapURL = new URL(`${import.meta.env.BASE_URL}sitemap-index.xml`, site);
  return new Response(getRobotsTxt(sitemapURL));
};
