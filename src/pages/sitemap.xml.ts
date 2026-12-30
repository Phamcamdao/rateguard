import type { APIRoute } from 'astro';

const ROUTES = [
  '/',
  '/upwork-fee-calculator',
  '/fiverr-fee-calculator',
  '/scope-creep-calculator',
];

export const GET: APIRoute = ({ site }) => {
  const baseUrl = (site?.toString() ?? 'https://rateguard.kinhku.workers.dev').replace(/\/$/, '');
  const lastmod = new Date().toISOString().split('T')[0];

  const urls = ROUTES.map(
    (route) => `  <url>
    <loc>${baseUrl}${route}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>${route === '/' ? '1.0' : '0.8'}</priority>
  </url>`
  ).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
    },
  });
};
