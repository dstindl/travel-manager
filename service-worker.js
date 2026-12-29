// Asien-Auszeit 2027 – Service Worker (Netz zuerst, bei Offline aus dem Speicher)
const CACHE='auszeit-0.95_39';
const CORE=['./','index.html','manifest.json','icon-192.png','icon-512.png','lib/pdf.min.mjs','lib/pdf.worker.min.mjs','lib/leaflet/leaflet.js','lib/leaflet/leaflet.css','https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='auszeit-share'&&x!==TILE_C&&x!=='auszeit-maps'&&x!=='auszeit-bilder').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// ---------- Kartenkacheln: angesehene Ausschnitte behalten (kein Vorabladen) ----------
// Mit Netz immer frisch vom Kartendienst; die Antwort wird nebenbei gespeichert. Ohne Netz kommt die gespeicherte Kachel.
const TILE_C='auszeit-tiles',TILE_MAX=8000,TILE_HOSTS=['server.arcgisonline.com','services.arcgisonline.com','tile.openstreetmap.org'];let TILE_N=0;
async function tileTrim(c){try{const k=await c.keys();if(k.length>TILE_MAX){for(const x of k.slice(0,k.length-TILE_MAX+400))await c.delete(x)}}catch(e){}}
async function tileFetch(r,u){let c=null;try{c=await caches.open(TILE_C)}catch(e){}
 try{const res=await fetch(u.href,{mode:'cors',credentials:'omit'});if(res&&res.ok){if(c){const cp=res.clone();c.put(u.href,cp).then(()=>{if(++TILE_N%100===0)tileTrim(c)}).catch(()=>{})}return res}
  const m=c&&await c.match(u.href);return m||res}
 catch(err){const m=c&&await c.match(u.href);if(m)return m;try{return await fetch(r)}catch(e2){return Response.error()}}}
// Seiten unter ihrem eigenen Pfad speichern (Hauptordner = index.html), damit /alt/ die neue App nie überschreibt
const pageKey=u=>{const base=self.registration.scope;let p=u.href.split('#')[0].split('?')[0];if(p.endsWith('/'))p+='index.html';return p.startsWith(base)?p:base+'index.html'};
// ---------- Teilen an die App ----------
let SHQ=null,SHP=null;
async function shPersist(Q){const c=await caches.open('auszeit-share');const meta=Object.assign({},Q.meta,{files:[]});
 for(let k=0;k<Q.files.length;k++){const x=Q.files[k];const key='./share-file-'+k;await c.put(key,new Response(x,{headers:{'Content-Type':x.type||'application/octet-stream'}}));meta.files.push({key,name:x.name||'datei',type:x.type||''})}
 await c.put('./share-meta',new Response(JSON.stringify(meta),{headers:{'Content-Type':'application/json'}}))}
// ---------- App-Sperre: Schlüssel über ein Neuladen reichen ----------
// Nur im Arbeitsspeicher, höchstens 20 Sekunden und genau einmal abholbar; nie auf die Platte.
let SFK=null,SFT=0;
self.addEventListener('message',e=>{const d=e.data||{};const re=m=>{try{if(e.ports&&e.ports[0])e.ports[0].postMessage(m)}catch(err){}};
 if(d.t==='safePut'){SFK=d.k||null;const t=SFT=Date.now();re({ok:1});e.waitUntil(new Promise(r=>setTimeout(()=>{if(SFT===t)SFK=null;r()},20000)))}
 else if(d.t==='safeGet'){const k=SFK&&Date.now()-SFT<20000?SFK:null;SFK=null;re({k})}});
self.addEventListener('message',e=>{const d=e.data||{};if(d.t!=='shareGet')return;const src=e.source;
 e.waitUntil((async()=>{let Q=SHQ;if(!Q&&SHP){try{Q=await SHP}catch(err){Q=null}}
  if(Q&&!Q.claimed&&(!d.sid||Q.id===d.sid)){Q.claimed=true;clearTimeout(Q.tm);try{src.postMessage({t:'shareFiles',sid:Q.id,meta:Object.assign({},Q.meta,{files:[]}),files:Q.files})}catch(err){Q.claimed=false;return}if(Q.res)Q.res();if(SHQ===Q)SHQ=null;if(SHP)SHP=null}
  else{try{src.postMessage({t:'shareNone',sid:d.sid})}catch(err){}}})())});
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);
 if(r.method==='POST'&&u.origin===location.origin&&u.pathname.endsWith('/share-target')){
  // Wie bisher erst die Dateien entgegennehmen (sicher auf allen Geräten), dann aber sofort zur App – ohne jede Datei vorher einzeln zu speichern.
  // Die App holt die Dateien direkt hier ab; holt sie sie nicht ab, landen sie nach 40 s wie früher im Speicher „auszeit-share“.
  const id=Date.now().toString(36);let fin;e.waitUntil(new Promise(res=>{fin=res}));
  e.respondWith((async()=>{try{const f=await r.formData();const meta={title:f.get('title')||'',text:f.get('text')||'',url:f.get('url')||'',files:[],t:Date.now()};
    const files=f.getAll('file').filter(x=>x&&typeof x!=='string'&&x.size);const Q=SHQ={id,meta,files,claimed:false,res:fin};
    Q.tm=setTimeout(async()=>{if(!Q.claimed){try{await shPersist(Q)}catch(err){}if(SHQ===Q)SHQ=null}fin()},40000)}catch(err){fin()}
   return Response.redirect('./?shared=2&sid='+id,303)})());
  return}
 if(r.method!=='GET')return;
 if(TILE_HOSTS.includes(u.hostname)&&/\/tile\/|\.png$/.test(u.pathname)){e.respondWith(tileFetch(r,u));return}
 // Offline-Kartendateien (Repo travel-maps): die App legt sie selbst in „auszeit-maps“ ab – hier nichts zusätzlich speichern
 if(u.pathname.startsWith('/travel-maps/'))return;
 const mine=u.origin===location.origin&&!u.pathname.endsWith('version.json');const lib=u.hostname==='cdnjs.cloudflare.com'||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';
 if(!mine&&!lib)return;
 const nav=r.mode==='navigate';const key=nav?pageKey(u):r;
 // App-Seite sofort aus dem Speicher (schneller Start, auch beim Teilen und offline); die neue Fassung wird nebenbei geholt.
 // Neu laden mit ?fresh=… (nach einem Update) holt die Seite direkt aus dem Netz.
 if(nav&&mine&&!/[?&]fresh=/.test(u.search)){e.respondWith(caches.match(key).then(m=>{
   const upd=fetch(u.href,{cache:'no-cache',credentials:'same-origin'}).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(key,cp))}return res});
   if(m){e.waitUntil(upd.catch(()=>{}));return m}
   return upd.catch(()=>caches.match(self.registration.scope+'index.html').then(x=>x||caches.match('index.html')).then(x=>x||Response.error()))}));return}
 const net=mine?fetch(nav?u.href:r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r);
 e.respondWith(net.then(res=>{if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(CACHE).then(c=>c.put(key,cp))}return res})
  .catch(()=>caches.match(key).then(m=>m||(nav?caches.match(self.registration.scope+'index.html').then(x=>x||caches.match('index.html')):Response.error()))))});
