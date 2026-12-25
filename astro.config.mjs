// @ts-check
import { defineConfig, envField } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

// Astro loads .env for pages and astro:env, but not for this file, which is read first.
// So read it with Vite's loader (Vite is Astro's build engine, installed with it), as the Astro docs do:
// .env, .env.local, .env.[mode] and real environment variables, with the usual precedence.
const { SITE_URL: site } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
if (!site) throw new Error('SITE_URL is not set. Put it in .env, e.g. SITE_URL=https://example.nefzen.dev');

/** The film for the GLP-1 video is a tool for recording, so only the dev server has it. */
const reelFilm = {
  name: 'reel-film',
  hooks: {
    /** @param {{ command: string, injectRoute: (route: { pattern: string, entrypoint: string }) => void }} options */
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command === 'dev') injectRoute({ pattern: '/glp1-reel', entrypoint: './src/experiments/glp1/reel/reel.astro' });
    },
  },
};

const { origin, pathname } = new URL(site);

export default defineConfig({
  site: origin,
  // A site in a folder, like https://name.github.io/project/, has that folder in front of every address.
  base: pathname.replace(/\/?$/, '/'),
  // Writes sitemap-index.xml (and sitemap-0.xml) from every page at build time, using `site`.
  integrations: [sitemap(), reelFilm],
  env: {
    schema: {
      SITE_NAME: envField.string({ context: 'server', access: 'public' }),
      // The "CODE" in CODE.goatcounter.com. Leave empty to turn analytics off.
      GOATCOUNTER_CODE: envField.string({ context: 'server', access: 'public', optional: true }),
    },
  },
});
