// Asien-Auszeit 2027 – Service Worker (Netz zuerst, bei Offline aus dem Speicher)
const CACHE='auszeit-0.92_24';
const CORE=['./','index.html','manifest.json','icon-192.png','icon-512.png','lib/pdf.min.mjs','lib/pdf.worker.min.mjs','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css','https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>Promise.all(CORE.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE&&x!=='auszeit-share').map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
// Seiten unter ihrem eigenen Pfad speichern (Hauptordner = index.html), damit /alt/ die neue App nie überschreibt
const pageKey=u=>{const base=self.registration.scope;let p=u.href.split('#')[0].split('?')[0];if(p.endsWith('/'))p+='index.html';return p.startsWith(base)?p:base+'index.html'};
// ---------- Teilen an die App ----------
// Winzige Zwischenseite: erscheint sofort (das große Startbild verschwindet), zeigt „wird übernommen“ und öffnet dann die App
const shBoot=id=>`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Asien-Auszeit 2027</title><style>
html,body{margin:0;height:100%;background:#121417;color:#E9ECEC;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.w{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:0 32px;text-align:center;box-sizing:border-box}
img{width:72px;height:72px;border-radius:18px}b{font-size:17px}small{color:#8A9196}
.bar{width:220px;height:6px;border-radius:3px;background:#2A2F33;overflow:hidden;position:relative}
.bar i{position:absolute;left:-40%;width:40%;height:100%;background:#8FCFC6;border-radius:3px;animation:a 1.1s ease-in-out infinite}@keyframes a{to{left:100%}}
html.l,html.l body{background:#F7F5F0;color:#1B1F22}html.l .bar{background:#E6E3DC}html.l .bar i{background:#1F6F6B}html.l small{color:#6B7378}
</style><script>try{const t=localStorage.getItem('auszeit27_v2theme');if(t==='light'||(t!=='dark'&&matchMedia('(prefers-color-scheme: light)').matches))document.documentElement.className='l'}catch(e){}</script></head>
<body><div class="w"><img src="icon-192.png" alt=""><b>Geteilte Fotos werden übernommen …</b><div class="bar"><i></i></div><small>Die App öffnet gleich · ${CACHE.replace('auszeit-','')}</small></div>
<script>let go=0;const nx=()=>{if(go++)return;location.replace('./?shared=2&sid=${id}')};requestAnimationFrame(()=>requestAnimationFrame(nx));setTimeout(nx,350)</script></body></html>`;
let SHQ=null,SHP=null;
async function shPersist(Q){const c=await caches.open('auszeit-share');const meta=Object.assign({},Q.meta,{files:[]});
 for(let k=0;k<Q.files.length;k++){const x=Q.files[k];const key='./share-file-'+k;await c.put(key,new Response(x,{headers:{'Content-Type':x.type||'application/octet-stream'}}));meta.files.push({key,name:x.name||'datei',type:x.type||''})}
 await c.put('./share-meta',new Response(JSON.stringify(meta),{headers:{'Content-Type':'application/json'}}))}
self.addEventListener('message',e=>{const d=e.data||{};if(d.t!=='shareGet')return;const src=e.source;
 e.waitUntil((async()=>{let Q=SHQ;if(!Q&&SHP){try{Q=await SHP}catch(err){Q=null}}
  if(Q&&!Q.claimed&&(!d.sid||Q.id===d.sid)){Q.claimed=true;clearTimeout(Q.tm);try{src.postMessage({t:'shareFiles',sid:Q.id,meta:Object.assign({},Q.meta,{files:[]}),files:Q.files})}catch(err){Q.claimed=false;return}if(Q.res)Q.res();if(SHQ===Q)SHQ=null;if(SHP)SHP=null}
  else{try{src.postMessage({t:'shareNone',sid:d.sid})}catch(err){}}})())});
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);
 if(r.method==='POST'&&u.origin===location.origin&&u.pathname.endsWith('/share-target')){
  // Sofort zur App weiterleiten (kein langes Startbild); die Dateien liest der Service Worker danach und gibt sie der App direkt weiter.
  // Holt die App sie nicht ab (z. B. weil sie neu startet), landen sie nach 40 s wie bisher im Speicher „auszeit-share“.
  const id=Date.now().toString(36);
  const job=SHP=(async()=>{const f=await r.formData();const meta={title:f.get('title')||'',text:f.get('text')||'',url:f.get('url')||'',files:[],t:Date.now()};
   const files=f.getAll('file').filter(x=>x&&typeof x!=='string'&&x.size);SHQ={id,meta,files,claimed:false};return SHQ})();
  e.respondWith(new Response(shBoot(id),{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}));
  e.waitUntil(job.then(Q=>new Promise(res=>{Q.res=res;Q.tm=setTimeout(async()=>{if(!Q.claimed){try{await shPersist(Q)}catch(err){}if(SHQ===Q)SHQ=null}res()},40000)})).catch(()=>{}));
  return}
 if(r.method!=='GET')return;
 const mine=u.origin===location.origin&&!u.pathname.endsWith('version.json');const lib=u.hostname==='cdnjs.cloudflare.com'||u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';
 if(!mine&&!lib)return;
 const nav=r.mode==='navigate';const key=nav?pageKey(u):r;
 const net=mine?fetch(nav?u.href:r.url,{cache:'no-cache',credentials:'same-origin'}):fetch(r);
 e.respondWith(net.then(res=>{if(res&&(res.ok||res.type==='opaque')){const cp=res.clone();caches.open(CACHE).then(c=>c.put(key,cp))}return res})
  .catch(()=>caches.match(key).then(m=>m||(nav?caches.match(self.registration.scope+'index.html').then(x=>x||caches.match('index.html')):Response.error()))))});
