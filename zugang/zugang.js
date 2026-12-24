// Asien-Auszeit – Zugangsdienst (Cloudflare Worker mit einem Durable Object)
//
// Zweck: Geräte gleichen über diesen Dienst mit dem privaten GitHub-Repository ab, ohne selbst einen GitHub-Token zu haben.
// Jedes Gerät hat einen eigenen Zugang, der sich einzeln sperren lässt. Neue Geräte kommen per Einladung dazu.
//
// Der Dienst sieht nie Reisedaten im Klartext: Alles ist schon in der App verschlüsselt (AES-256-GCM). Auch der Inhalt einer
// Einladung (der Datenschlüssel) liegt hier nur verschlüsselt; geöffnet wird er mit einem Geheimnis aus dem Link und dem Code.
//
// Einzige Einstellung unter Settings › Variables and Secrets: SETUP_CODE (erzeugt die App bei der Einrichtung).
// Statt des Codes genügt SETUP_HASH, sein SHA-256-Prüfwert. Aus ihm lässt sich der Code (40 zufällige Zeichen) nicht errechnen.
// Repository und GitHub-Token schickt die App beim Einrichten; sie liegen nur im Speicher des Durable Object.

const GH = 'https://api.github.com/repos/';
const MAX_BODY = 1 << 20;
const te = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha = async t => hex(await crypto.subtle.digest('SHA-256', te.encode(String(t))));
const rnd = n => { const u = crypto.getRandomValues(new Uint8Array(n)); let s = ''; u.forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const same = (a, b) => { a = String(a); b = String(b); let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i % (b.length || 1)) || 0); return d === 0; };
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;

// Nur diese Teile der GitHub-Schnittstelle, und nur für das eine Repository
const GH_OK = [
  ['GET', /^$/],
  ['GET', /^\/contents(\/[A-Za-z0-9._~%@:+=,/-]*)?$/],
  ['PUT', /^\/contents\/[A-Za-z0-9._~%@:+=,/-]+$/],
  ['DELETE', /^\/contents\/[A-Za-z0-9._~%@:+=,/-]+$/],
  ['GET', /^\/git\/(blobs|trees)\/[0-9a-f]{7,64}$/],
  ['GET', /^\/commits(\/[0-9a-f]{7,64})?$/]
];
const ghAllowed = (m, p) => { let d = p; try { d = decodeURIComponent(p); } catch (e) { return false; } return !/(^|\/)\.\.?(\/|$)|\/\/|\\/.test(d) && GH_OK.some(([a, r]) => a === m && r.test(p)); };

async function github(repo, token, method, path, search, body, accept) {
  const h = { authorization: 'Bearer ' + token, accept: accept || 'application/vnd.github+json', 'user-agent': 'auszeit-zugang', 'x-github-api-version': '2022-11-28' };
  if (body) h['content-type'] = 'application/json';
  return fetch(GH + repo + path + (search || ''), { method, headers: h, body: body || undefined, redirect: 'manual' });
}
// Ablaufdatum des Tokens steht in jeder Antwort von GitHub; fehlt die Angabe, läuft er nicht ab (0)
const ghExp = r => { const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d)\s*(UTC|Z|[+-]\d\d:?\d\d)?/.exec(r.headers.get('github-authentication-token-expiration') || ''); if (!m) return 0; const z = !m[3] || m[3] === 'UTC' || m[3] === 'Z' ? 'Z' : m[3].replace(/^(...)(\d\d)$/, '$1:$2'); return Date.parse(m[1] + 'T' + m[2] + z) || 0; };
async function ghCheck(repo, token) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !str(token, 400)) return 'Repository oder Token fehlt.';
  let r; try { r = await github(repo, token, 'GET', ''); } catch (e) { return 'GitHub ist gerade nicht erreichbar.'; }
  if (r.status === 401) return 'GitHub kennt diesen Token nicht, oder er ist abgelaufen.';
  if (!r.ok) return 'Der Token hat keinen Zugriff auf dieses Repository.';
  const j = await r.json().catch(() => null);
  return j && j.private === true ? { exp: ghExp(r) } : 'Das Repository muss privat sein.';
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), o = req.headers.get('origin') || '';
    const allow = String(env.ORIGINS || '').split(/[\s,]+/).filter(Boolean);
    const cors = allow.includes(o) ? { 'access-control-allow-origin': o, 'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-max-age': '86400', vary: 'Origin' } : { vary: 'Origin' };
    const out = r => { const h = new Headers(r.headers); for (const k in cors) h.set(k, cors[k]); h.set('x-content-type-options', 'nosniff'); return new Response(r.body, { status: r.status, headers: h }); };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const st = env.ZUGANG.get(env.ZUGANG.idFromName('auszeit'));
      if (u.pathname === '/gh' || u.pathname.startsWith('/gh/')) {
        // Erst den Zugang prüfen, dann an GitHub durchreichen (Inhalte laufen als Strom, ohne Zwischenspeicher)
        const p = u.pathname.slice(3);
        if (!ghAllowed(req.method, p)) return out(J({ error: 'nicht erlaubt' }, 405));
        const a = await st.fetch('https://intern/auth', { headers: { authorization: req.headers.get('authorization') || '' } });
        if (!a.ok) return out(a);
        const { repo, token, exp, bad } = await a.json();
        const r = await github(repo, token, req.method, p, u.search, req.method === 'GET' ? null : await req.arrayBuffer(), req.headers.get('accept'));
        // Ablaufdatum und Zustand des Tokens nur bei Änderungen speichern
        const neu = r.status === 401 ? (bad ? null : { bad: 1 }) : r.ok && (bad || exp !== ghExp(r)) ? { exp: ghExp(r) } : null;
        if (neu) await st.fetch('https://intern/exp', { method: 'POST', headers: { authorization: req.headers.get('authorization') || '' }, body: JSON.stringify(neu) }).catch(() => {});
        // Ein Problem mit dem GitHub-Token ist kein Problem mit dem Zugang des Geräts
        if (r.status === 401) return out(J({ error: 'github', message: 'Der GitHub-Token im Zugangsdienst ist ungültig oder abgelaufen.' }, 502));
        return out(new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' } }));
      }
      if (+(req.headers.get('content-length') || 0) > MAX_BODY) return out(J({ error: 'zu groß' }, 413));
      return out(await st.fetch(new Request('https://do' + u.pathname, { method: req.method, headers: { authorization: req.headers.get('authorization') || '', 'content-type': 'application/json' }, body: req.method === 'GET' ? undefined : await req.text() })));
    } catch (e) {
      return out(J({ error: 'Der Zugangsdienst hat gerade ein Problem.' }, 500));
    }
  }
};

// Speicher: cfg {repo,token,ts} · d:<id> {h:Hash,n:Name (verschlüsselt),ts,seen,off,wipe} · i:<id> {h,box,n,exp,ts,try,by}
export class Zugang {
  constructor(state, env) { this.s = state.storage; this.env = env; }
  async dev(req, off) {
    const m = /^Bearer ([\w-]{6,40})\.([\w-]{20,80})$/.exec(req.headers.get('authorization') || '');
    if (!m) return null;
    const h = await sha(m[2]);
    const d = await this.s.get('d:' + m[1]);
    if (!d || !same(d.h, h) || (d.off && !off)) return null;
    if (!d.off && Date.now() - (d.seen || 0) > 6e5) { d.seen = Date.now(); await this.s.put('d:' + m[1], d); }
    return { id: m[1], d };
  }
  async add(n) {
    const id = rnd(9), k = rnd(32), h = await sha(k);
    await this.s.put('d:' + id, { h, n: str(n, 600) ? n : '', ts: Date.now(), seen: Date.now() });
    return { id, token: id + '.' + k };
  }
  // Prüfwert des erwarteten Einrichtungscodes, leer = noch nicht eingerichtet
  async want() { const h = String(this.env.SETUP_HASH || '').trim().toLowerCase(), c = String(this.env.SETUP_CODE || '').trim(); return /^[0-9a-f]{64}$/.test(h) ? h : c.length >= 20 ? await sha(c) : ''; }
  async all(p) { return [...(await this.s.list({ prefix: p })).entries()]; }
  async fetch(req) {
    const u = new URL(req.url), p = u.pathname, m = req.method;
    let b = {};
    if (m !== 'GET') { try { b = JSON.parse((await req.text()) || '{}') || {}; } catch (e) { return J({ error: 'Anfrage nicht lesbar' }, 400); } }

    // ---- ohne Zugang ----
    if (p === '/ping' && m === 'GET') return J({ ok: true, v: 3, dienst: 'auszeit-zugang', code: !!(await this.want()), bereit: !!(await this.s.get('cfg')) });
    if (p === '/claim' && m === 'POST') {
      const w = await this.want();
      if (!w) return J({ error: 'Im Zugangsdienst fehlt SETUP_CODE, oder er ist kürzer als 20 Zeichen.' }, 409);
      if (!same(await sha(String(b.code || '').trim()), w)) return J({ error: 'Der Einrichtungscode stimmt nicht mit dem im Zugangsdienst überein.' }, 403);
      const cfg = await this.s.get('cfg');
      if (b.repo || b.gh || !cfg) { const e = await ghCheck(b.repo, b.gh); if (typeof e === 'string') return J({ error: e }, 400); await this.s.put('cfg', { repo: b.repo, token: b.gh, ts: Date.now(), exp: e.exp }); }
      return J(await this.add(b.n));
    }
    let r = /^\/invites\/([\w-]{8,40})\/redeem$/.exec(p);
    if (r && m === 'POST') {
      const h = await sha(String(b.auth || '')), k = 'i:' + r[1];
      const i = await this.s.get(k);
      if (!i || i.exp < Date.now()) { if (i) await this.s.delete(k); return J({ error: 'Die Einladung gibt es nicht mehr. Sie gilt nur einmal und nur für kurze Zeit.', weg: 1 }, 410); }
      if (!same(i.h, h)) {
        i.try = (i.try || 0) + 1;
        if (i.try >= 5) { await this.s.delete(k); return J({ error: 'Zu oft falsch. Die Einladung ist gelöscht, bitte eine neue erstellen.', weg: 1 }, 410); }
        await this.s.put(k, i); return J({ error: 'Der Code stimmt nicht.', rest: 5 - i.try }, 403);
      }
      await this.s.delete(k);
      return J({ ...(await this.add(b.n)), box: i.box });
    }

    // ---- mit Zugang ----
    const me = await this.dev(req);
    if (!me) {
      const x = await this.dev(req, true);
      if (x && !x.d.got) { x.d.got = Date.now(); await this.s.put('d:' + x.id, x.d); }
      return J(x ? { error: 'Dieses Gerät wurde abgemeldet.', ab: 1, wipe: x.d.wipe ? 1 : 0 } : { error: 'Kein Zugang.' }, 401);
    }
    // Nur für den Worker selbst (Adresse „intern“); von außen kommt niemand an Repository und Token
    if (u.host === 'intern' && p === '/exp') { const c = await this.s.get('cfg'); if (c) { if (b.bad) c.bad = c.bad || Date.now(); else { c.exp = +b.exp || 0; delete c.bad; } await this.s.put('cfg', c); } return J({ ok: 1 }); }
    if (u.host === 'intern') { const c = await this.s.get('cfg'); return c ? J(c) : J({ error: 'Der Zugangsdienst ist noch nicht eingerichtet.' }, 409); }
    if (p === '/list' && m === 'GET') {
      const now = Date.now(), D = [], I = [];
      for (const [k, d] of await this.all('d:')) { if (d.off && now - d.off > 90 * 864e5) { await this.s.delete(k); continue; } D.push({ id: k.slice(2), n: d.n, ts: d.ts, seen: d.seen, off: d.off || 0, wipe: d.wipe ? 1 : 0, got: d.got || 0 }); }
      for (const [k, i] of await this.all('i:')) { if (i.exp < now) { await this.s.delete(k); continue; } I.push({ id: k.slice(2), n: i.n, exp: i.exp }); }
      const c = (await this.s.get('cfg')) || {};
      return J({ me: me.id, D, I, gh: { exp: c.exp === undefined ? null : c.exp, bad: c.bad || 0, ts: c.ts || 0 } });
    }
    if (p === '/me' && m === 'PATCH') { if (!str(b.n, 600)) return J({ error: 'Name fehlt' }, 400); me.d.n = b.n; await this.s.put('d:' + me.id, me.d); return J({ ok: 1 }); }
    if (p === '/me' && m === 'DELETE') { await this.s.delete('d:' + me.id); return J({ ok: 1 }); }
    if (p === '/invites' && m === 'POST') {
      if (!/^[\w-]{8,40}$/.test(b.id || '') || !/^[0-9a-f]{64}$/.test(b.h || '') || !str(b.box, 60000)) return J({ error: 'Einladung unvollständig' }, 400);
      if ((await this.all('i:')).length >= 20) return J({ error: 'Es sind schon 20 Einladungen offen.' }, 409);
      if (await this.s.get('i:' + b.id)) return J({ error: 'Kennung schon vergeben' }, 409);
      const exp = Date.now() + Math.min(Math.max(+b.min || 10, 1), 1440) * 6e4;
      await this.s.put('i:' + b.id, { h: b.h, box: b.box, n: str(b.n, 600) ? b.n : '', exp, ts: Date.now(), by: me.id }); return J({ exp });
    }
    r = /^\/invites\/([\w-]{8,40})$/.exec(p);
    if (r && m === 'DELETE') { await this.s.delete('i:' + r[1]); return J({ ok: 1 }); }
    r = /^\/devices\/([\w-]{6,40})$/.exec(p);
    if (r && m === 'DELETE') {
      const d = await this.s.get('d:' + r[1]); if (!d) return J({ ok: 1 });
      if (d.off && b.forget) await this.s.delete('d:' + r[1]); else { d.off = Date.now(); d.wipe = b.wipe ? 1 : 0; await this.s.put('d:' + r[1], d); }
      return J({ ok: 1 });
    }
    if (p === '/github' && m === 'PUT') { const c = await this.s.get('cfg'); const repo = c && c.repo; const e = await ghCheck(repo, b.gh); if (typeof e === 'string') return J({ error: e }, 400); await this.s.put('cfg', { repo, token: b.gh, ts: Date.now(), exp: e.exp }); return J({ ok: 1, exp: e.exp }); }
    return J({ error: 'unbekannt' }, 404);
  }
}
