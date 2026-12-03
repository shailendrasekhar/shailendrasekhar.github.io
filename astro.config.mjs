// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import preact from '@astrojs/preact';

export default defineConfig({
  site: 'https://shailendrasekhar.github.io',
  trailingSlash: 'ignore',
  // Preact renders the private life-game app, which loads only after sign-in.
  integrations: [preact(), sitemap({ filter: (page) => !new URL(page).pathname.startsWith('/private') })],
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  // The Drive page now lives in the home hero; old links land there.
  redirects: { '/drive': '/' },
});
