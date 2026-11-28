// GitHub Pages controls HTTP cache headers. Revalidate the two entry pages and
// their mutable code on return visits. Leave images, media and other projects
// to the browser's normal cache. Never store HTML in Cache Storage.
const scope = new URL(self.registration.scope);
const pages = new Set(['Double-Study-Journal.html', 'stardust/', 'stardust/index.html']);
const code = /^(?:assets\/collection\/(?:photos\.js|gallery\.(?:css|js))|stardust\/[\w-]+\.(?:css|js))$/;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if ((request.mode === 'navigate' && pages.has(path)) || code.test(path)) {
    event.respondWith(fetch(request, {cache: 'no-cache'}));
  }
});
