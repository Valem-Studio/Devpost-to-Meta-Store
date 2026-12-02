/* Optional Cloudflare Worker: lets the Store Kit page load Devpost gallery images automatically.
   Devpost's image server does not send CORS headers, so a web page cannot edit those images.
   This Worker fetches ONE public image from Devpost's image server and returns it with a CORS header.
   It only accepts Devpost image URLs, so it cannot be used as an open proxy.
   It never fetches devpost.com pages.

   Deploy: Cloudflare dashboard > Workers & Pages > Create > Worker > paste this file > Deploy.
   Then put the Worker address in config.js (IMAGE_PROXY). */

const ALLOWED_PREFIXES = [
  'https://d112y698adiu2z.cloudfront.net/photos/',
  'https://challengepost-s3-challengepost.netdna-ssl.com/photos/'
];
const MAX_BYTES = 25 * 1024 * 1024;

export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: cors });

    const target = new URL(request.url).searchParams.get('url') || '';
    if (!ALLOWED_PREFIXES.some((p) => target.startsWith(p))) {
      return new Response('Only Devpost gallery images are allowed', { status: 400, headers: cors });
    }

    const upstream = await fetch(target, { cf: { cacheTtl: 86400, cacheEverything: true } });
    const type = upstream.headers.get('content-type') || '';
    const size = Number(upstream.headers.get('content-length') || 0);
    if (!upstream.ok || !type.startsWith('image/') || size > MAX_BYTES) {
      return new Response('Image not available', { status: 502, headers: cors });
    }
    return new Response(upstream.body, {
      headers: { ...cors, 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' }
    });
  }
};
