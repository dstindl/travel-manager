// Asien-Auszeit – KI-Ersatz (Cloudflare Workers AI)
//
// Zweck: Ist Claude nicht erreichbar oder das Guthaben leer, liest ein kostenloses Modell Buchungen, Belege und Texte.
// Zutritt haben nur Geräte, die der Zugangsdienst kennt. Der Dienst speichert nichts und kennt keine Geheimnisse:
// Er prüft den Zugang beim Zugangsdienst (Service-Bindung ZUGANG) und reicht die Anfrage an das Modell weiter (Bindung AI).
//
// Kosten: Im kostenlosen Cloudflare-Tarif gilt ein Tageskontingent. Ist es verbraucht, lehnt Cloudflare ab, es entstehen keine Kosten.

const MODELL = '@cf/google/gemma-4-26b-a4b-it', NAME = 'Gemma 4';
const MAX_BODY = 8 << 20, MAX_TEXT = 120000, MAX_BILDER = 16, MAX_AUS = 4000;
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// Nur Text und Bilder, sonst nichts
function pruef(b) {
  if (!b || typeof b !== 'object' || !Array.isArray(b.messages) || !b.messages.length || b.messages.length > 40) return 'Anfrage unvollständig';
  let text = String(b.system || '').length, bilder = 0; const M = [];
  if (b.system) M.push({ role: 'system', content: String(b.system) });
  for (const m of b.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant')) return 'Rolle unbekannt';
    if (typeof m.content === 'string') { text += m.content.length; M.push({ role: m.role, content: m.content }); continue; }
    if (!Array.isArray(m.content)) return 'Inhalt unbekannt';
    const C = [];
    for (const c of m.content) {
      if (c && c.type === 'text') { text += String(c.text || '').length; C.push({ type: 'text', text: String(c.text || '') }); }
      else if (c && c.type === 'image' && c.source && c.source.type === 'base64' && /^image\/(jpeg|png|webp)$/.test(c.source.media_type || '') && /^[A-Za-z0-9+/=]+$/.test(c.source.data || '')) { bilder++; C.push({ type: 'image_url', image_url: { url: 'data:' + c.source.media_type + ';base64,' + c.source.data } }); }
      else return 'Nur Text und Bilder';
    }
    M.push({ role: m.role, content: C });
  }
  if (text > MAX_TEXT) return 'Text zu lang';
  if (bilder > MAX_BILDER) return 'Zu viele Bilder';
  return { M, max: Math.min(Math.max(+b.max || 1500, 50), MAX_AUS) };
}
// Antwort des Modells: je nach Modell steht der Text an anderer Stelle
const lies = r => { const c = r && r.choices && r.choices[0]; const t = r && typeof r.response === 'string' ? r.response : c && c.message ? c.message.content : c ? c.text : ''; return typeof t === 'string' ? t : Array.isArray(t) ? t.map(x => x && x.text || '').join('') : t && typeof t === 'object' ? JSON.stringify(t) : ''; };

export default {
  async fetch(req, env) {
    const u = new URL(req.url), o = req.headers.get('origin') || '';
    const allow = String(env.ORIGINS || '').split(/[\s,]+/).filter(Boolean);
    const cors = allow.includes(o) ? { 'access-control-allow-origin': o, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400', vary: 'Origin' } : { vary: 'Origin' };
    const out = r => { const h = new Headers(r.headers); for (const k in cors) h.set(k, cors[k]); h.set('x-content-type-options', 'nosniff'); return new Response(r.body, { status: r.status, headers: h }); };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (u.pathname === '/ping' && req.method === 'GET') return out(J({ ok: true, v: 1, dienst: 'auszeit-ki', modell: NAME }));
      if (u.pathname !== '/lesen' || req.method !== 'POST') return out(J({ error: 'unbekannt' }, 404));
      if (+(req.headers.get('content-length') || 0) > MAX_BODY) return out(J({ error: 'Der Inhalt ist zu groß.' }, 413));
      const a = await env.ZUGANG.fetch('https://zugang/list', { headers: { authorization: req.headers.get('authorization') || '' } });
      if (!a.ok) return out(J({ error: 'Dieses Gerät hat keinen Zugang.' }, 401));
      let b; try { b = await req.json(); } catch (e) { return out(J({ error: 'Anfrage nicht lesbar' }, 400)); }
      const p = pruef(b); if (typeof p === 'string') return out(J({ error: p }, 400));
      const lauf = x => env.AI.run(MODELL, Object.assign({ messages: p.M, max_tokens: p.max }, x));
      // Lehnt das Modell eine Zusatzangabe ab, noch einmal ohne
      let r; try { r = await lauf({ temperature: 0.2, chat_template_kwargs: { enable_thinking: false } }); } catch (e) { if (/4006|neurons|capacity|3040|timeout|overload/i.test(String(e && e.message || e))) throw e; r = await lauf({}); }
      const text = lies(r); if (!text) return out(J({ error: 'Der Ersatz hat nichts geantwortet.' }, 502));
      return out(J({ text, modell: NAME, u: (r && r.usage) || null }));
    } catch (e) {
      const m = String(e && e.message || e);
      if (/4006|daily free allocation|neurons/i.test(m)) return out(J({ error: 'Das kostenlose Tageskontingent ist aufgebraucht. Morgen geht es weiter.', leer: 1 }, 429));
      return out(J({ error: /capacity|3040|timeout|overload/i.test(m) ? 'Der Ersatz ist gerade überlastet.' : 'Der Ersatz hat gerade ein Problem.', d: m.slice(0, 160) }, 503));
    }
  }
};
