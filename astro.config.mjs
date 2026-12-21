import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import vue from '@astrojs/vue';
import vercel from '@astrojs/vercel';

// Server code reads secrets from process.env, because Astro writes import.meta.env
// values into the build output. This makes the local .env file available there.
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  integrations: [vue()],
  output: 'server', // Enable server-side rendering for API routes
  adapter: vercel(), // Vercel adapter for deployment
});
