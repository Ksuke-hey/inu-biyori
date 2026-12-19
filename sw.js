// Keep the app shell current, but do not block artwork on a network request.
const SHELL='ito-v264', IMAGES='ito-images-v260';
const CORE=['./','index.html','manifest.json','memory-v22.js?v=260'];
const scope=new URL(self.registration.scope);
const legacyName=async()=>(await caches.keys()).filter(k=>/^ito-v\d+$/.test(k)&&k!==SHELL).sort((a,b)=>Number(b.slice(5))-Number(a.slice(5)))[0];
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(SHELL);
  await cache.addAll(CORE.map(path=>new Request(new URL(path,scope),{cache:'reload'})));
  const images=await caches.open(IMAGES);
  await Promise.allSettled(['assets/preview/weather-unavailable.jpg?v=231','assets/preview/undiscovered.jpg?v=231'].map(path=>images.add(new Request(new URL(path,scope),{cache:'reload'}))));
  await self.skipWaiting();
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const previous=await legacyName();
  // Retain one previous cache for images available offline from Ver.2.3.
  for(const name of await caches.keys())if(/^ito-v\d+$/.test(name)&&name!==SHELL&&name!==previous)await caches.delete(name);
  await self.clients.claim();
 })());
});
async function legacyImage(request){
 const previous=await legacyName();
 if(previous)return (await caches.open(previous)).match(request,{ignoreSearch:true});
}
async function originalForPreview(url){
 const u=new URL(url);u.pathname=u.pathname.replace('/assets/preview/','/assets/');u.search='';
 const request=new Request(u);
 const cache=await caches.open(IMAGES);
 const found=await cache.match(request,{ignoreSearch:true})||await legacyImage(request);
 if(found)return found;
 try{
  const response=await fetch(request);
  if(response.ok){try{await cache.put(request,response.clone());}catch(_){}return response;}
 }catch(_){}
 return Response.error();
}
async function imageResponse(request){
 const cache=await caches.open(IMAGES);
 const found=await cache.match(request);
 if(found)return found;
 const url=new URL(request.url),preview=url.pathname.includes('/assets/preview/');
 // All originals are unchanged from 2.3, so reuse the previous cache too.
 if(!preview&&!url.pathname.includes('/assets/ui/')){
  const old=await legacyImage(request);
  if(old){try{await cache.put(request,old.clone());}catch(_){}return old;}
 }
 try{
  const response=await fetch(request);
  if(!response.ok)throw Error('image');
  try{await cache.put(request,response.clone());}catch(_){}
  return response;
 }catch(_){
  // If a new preview is not yet cached, use the existing original while offline.
  return preview?originalForPreview(url):Response.error();
 }
}
async function shellResponse(request){
 const cache=await caches.open(SHELL);
 try{
  const response=await fetch(request,{cache:'no-cache'});
  if(!response.ok)throw Error('network');
  try{await cache.put(request,response.clone());}catch(_){}
  return response;
 }catch(_){
  return (await cache.match(request,{ignoreSearch:true}))||(request.mode==='navigate'?await cache.match(new URL('index.html',scope)):undefined)||Response.error();
 }
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
 if(/\/(?:version\.json|widget\.js)$/.test(url.pathname)){event.respondWith(fetch(request,{cache:'no-store'}));return;}
 if(/\/assets\/.*\.(?:jpe?g|png|webp|svg|gif|ico)$/i.test(url.pathname)){
  event.respondWith(imageResponse(request));
 }else if(request.mode==='navigate'||/\/(?:index\.html|manifest\.json|memory-v22\.js)$/.test(url.pathname)){
  event.respondWith(shellResponse(request));
 }
});
