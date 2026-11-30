// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://machetesystems.com.au',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
