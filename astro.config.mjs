// @ts-check
import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

// Astro loads .env for pages and astro:env, but not for this file, which is read first.
// So read it with Vite's loader (Vite is Astro's build engine, installed with it), as the Astro docs do:
// .env, .env.local, .env.[mode] and real environment variables, with the usual precedence.
const { SITE_URL: site } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
if (!site) throw new Error('SITE_URL is not set. Put it in .env, e.g. SITE_URL=https://example.nefzen.dev');

export default defineConfig({
  site,
  // Writes sitemap-index.xml (and sitemap-0.xml) from every page at build time, using `site`.
  integrations: [sitemap()],
  env: {
    schema: {
      SITE_NAME: envField.string({ context: 'server', access: 'public' }),
      // The "CODE" in CODE.goatcounter.com. Leave empty to turn analytics off.
      GOATCOUNTER_CODE: envField.string({ context: 'server', access: 'public', optional: true }),
    },
  },
});
