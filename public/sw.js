const CACHE='tolu-2026.12.26-v26';
const CORE=[
  '/', '/packs/','/bill/','/privacy/','/manifest.webmanifest',
  '/family/','/family/app.js','/family/family.css','/family/family-words.js','/lib/errand.js',
  '/family/milk.svg','/family/tea.svg','/family/soap.svg','/family/cover.jpg',
  '/demo/','/demo/demo.css','/demo/app.js','/assets/share.jpg',
  '/practice/','/practice/shop.css','/practice/shop.js','/lib/practice.js','/assets/milk-carton.svg',
  '/list/saved-clip.js','/assets/voice/shopping-hi.mp3','/list/shared-note.js','/list/note-words.js','/list/note.js','/list/note.css','/lib/note-list.js',
  '/list/','/list/list.css','/list/app.js','/list/words.js','/lib/list.js','/lib/list-target.js','/lib/trip-words.js',
  '/packs/shelf-book.js','/lib/shelf-samples.js','/lib/example-words.js',
  '/assets/scripts/arabic.woff2','/assets/scripts/meetei-mayek.woff2','/assets/scripts/ol-chiki.woff2',
  '/landing.css','/landing.js','/landing-words.js','/packs/packs.css','/packs/weight.css','/packs/counter.css','/packs/counter.js','/packs/app.js','/packs/words.js',
  '/bill/bill.css','/bill/cashier.css','/bill/cashier.js','/bill/confirmation.js','/bill/app.js','/bill/words.js','/bill/amount-words.js','/bill/replay-words.js','/bill/paper.js','/privacy/privacy.css','/privacy/clear.js',
  '/lib/check-example.js','/lib/counter-questions.js','/lib/language.js','/lib/media.js','/lib/assist.js','/lib/review.js','/lib/questions.js','/lib/readout.js','/lib/help-words.js','/lib/assist.css','/lib/optimizer.js','/lib/loose.js','/lib/loose-words.js','/lib/weight-questions.js','/lib/weigh-review.js','/packs/weigh.js','/lib/weigh-order.js','/lib/weigh-row.js','/lib/audit.js',
  ...['font.woff2','title.woff2','logo.svg','landing-market.svg','landing-atta.svg','tolu.webp',
    'detective.webp','icon-192.png','icon-512.png','voice/atta.json','cashier.json','bill.jpg','bill-179.jpg','shelf.jpg'].map(x=>'/assets/'+x)
];
// A failed image, font or install icon must not block offline shopping.
// Keep documents, code and the saved language data on one atomic version.
const essential=path=>path.endsWith('/')||/\.(?:css|js|json)$/.test(path);
const required=CORE.filter(essential);
const optional=CORE.filter(path=>!essential(path));
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await c.addAll(required);
  // Give the remaining public art a short window on slow connections.
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),2500);
  try {
    await Promise.allSettled(optional.map(path=>
      c.add(new Request(path,{signal:controller.signal}))));
  } finally {
    clearTimeout(timer);
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for (const k of await caches.keys())if(k.startsWith('tolu-')&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const r=event.request,url=new URL(r.url);
  if(r.method!=='GET'||url.origin!==self.location.origin||!CORE.includes(url.pathname))return;
  // Only the public Hindi example is eligible for audio caching.
  // Never cache API requests, user data, query strings, or private media.
  event.respondWith((async()=>{
    const c=await caches.open(CACHE);
    const cached=await c.match(url.pathname);
    return cached||fetch(r);
  })());
});
