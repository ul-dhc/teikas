// Runs for every page when the site is built (and in the development server): puts the icons
// into the HTML, see lib/inline-icons.ts.
import { defineMiddleware } from 'astro:middleware';
import { inlineIcons } from './lib/inline-icons';

export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next();
  if (!response.headers.get('content-type')?.includes('text/html')) return response;
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  return new Response(inlineIcons(await response.text()), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
