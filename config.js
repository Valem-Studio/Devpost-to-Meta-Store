/* Store Kit settings.
   Devpost's image server doesn't let other websites edit its images, so the tool loads them through
   wsrv.nl, a free image service. No setup needed.
   IMAGE_PROXY (optional): to use your own Cloudflare Worker instead (worker/image-proxy.js), put its address here,
   for example 'https://store-kit-images.yourname.workers.dev'. */
window.STORE_KIT_CONFIG = {
  IMAGE_PROXY: ''
};
