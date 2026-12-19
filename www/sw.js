const CACHE_PREFIX='luma-shell:'+self.registration.scope+':';
const CACHE_NAME=CACHE_PREFIX+'69a769fa6fe87e52';
const ASSETS=["./","./index.html","./style.css","./demo.jpg","./manifest.webmanifest","./src/action-bar.js","./src/adjustments.js","./src/app.js","./src/color-picker.js","./src/color.js","./src/export-worker.js","./src/fonts.js","./src/geometry.js","./src/gpu-preview.js","./src/heal-worker.js","./src/heal.js","./src/history.js","./src/i18n.js","./src/icons.js","./src/io.js","./src/keyboard.js","./src/layers.js","./src/locales.js","./src/motion.js","./src/native.js","./src/panel.js","./src/preview-worker.js","./src/rendering.js","./src/sliders.js","./src/text-controller.js","./src/text-model.js","./src/text-renderer.js","./src/text-view.js","./icons/icon-192.png","./icons/icon-512.png","./fonts/README.md","./fonts/caveat/license.txt","./fonts/caveat/regular.ttf","./fonts/inter/italic.ttf","./fonts/inter/license.txt","./fonts/inter/regular.ttf","./fonts/lora/italic.ttf","./fonts/lora/license.txt","./fonts/lora/regular.ttf","./fonts/playfairdisplay/italic.ttf","./fonts/playfairdisplay/license.txt","./fonts/playfairdisplay/regular.ttf","./fonts/robotomono/italic.ttf","./fonts/robotomono/license.txt","./fonts/robotomono/regular.ttf"];
const ASSET_URLS=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith(CACHE_PREFIX)&&name!==CACHE_NAME)await caches.delete(name);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!ASSET_URLS.has(event.request.url))return;
  event.respondWith(caches.open(CACHE_NAME).then(cache=>cache.match(event.request)).then(hit=>hit||fetch(event.request)));
});
