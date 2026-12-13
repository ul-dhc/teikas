import { defineConfig } from 'astro/config';

// The site is plain static files served under https://dhc.lu.lv/teikas/.
// `npm run build` writes them to build/.
export default defineConfig({
  site: 'https://dhc.lu.lv',
  base: '/teikas',
  output: 'static',
  outDir: './build',
  trailingSlash: 'always',
});
