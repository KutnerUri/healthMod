// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

// Deployment parameters live in .env (see .env.example). In CI they come from
// GitHub repository variables (Settings → Secrets and variables → Variables).
const env = { ...loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), ''), ...process.env };

export default defineConfig({
  site: env.SITE_URL || undefined,
  base: env.BASE_PATH || '/',
});
