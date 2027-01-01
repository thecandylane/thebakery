// The key window's page: it hands what was typed to the app (preload.cjs) and forgets it. It shows only what the app says back, never the key.
const k = document.getElementById('k'), said = document.getElementById('said'), go = document.getElementById('go');
// the maker's words, as the app gives them (key-app.mjs windowSays); the page has the Anthropic ones until then
const q = new URLSearchParams(location.search);
for (const [id, k, how] of [['t', 'title', 'text'], ['lead', 'lead', 'text'], ['k', 'label', 'aria-label'], ['k', 'placeholder', 'placeholder']]) { const v = q.get(k); if (v) { if (how === 'text') document.getElementById(id).textContent = v; else document.getElementById(id).setAttribute(how, v); } }
if (q.get('title')) document.title = q.get('title');
// a sign-in of a name and a password: the name in a field of its own
const n = document.getElementById('n'), pair = q.get('name'); if (pair) { n.hidden = false; n.placeholder = pair; n.setAttribute('aria-label', pair); }
const say = (t, bad) => { said.textContent = t; said.className = bad ? 'bad' : ''; };
document.getElementById('no').onclick = () => window.close();
document.getElementById('f').onsubmit = async (e) => {
  e.preventDefault();
  const key = pair ? (n.value.trim() && k.value ? `${n.value.trim()}:${k.value}` : '') : k.value.trim(); k.value = '';
  if (!key) return say(pair ? 'Type both first.' : 'Paste it first.', true);
  go.disabled = true; say('Saving…');
  const r = await window.bakeryKey.save(key).catch(() => ({ ok: false, said: 'Not saved.' }));
  go.disabled = false; say(r.said, !r.ok);
  if (r.ok && r.close) setTimeout(() => window.close(), 1500);
};
(pair ? n : k).focus();
