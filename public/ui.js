import { tr, getLang } from './shared.js';
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x != null && x !== false && x !== ''));
  return el;
}
let timer;
export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) document.body.append((t = h('div', { class: 'toast', role: 'status' })));
  t.textContent = msg; t.classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => t.classList.remove('on'), 4000);
}
// ---------- Nouvelle version en ligne ----------
// Une page restée ouverte garde l'ancien code : dès que le serveur annonce une autre version, elle se recharge
// au premier moment sûr (canReload : rien en cours de saisie), ou quand on revient sur la page.
let firstVersion = null, stale = false, canReload = () => false;
export const reloadWhen = (fn) => { canReload = fn; };
function noteVersion(v) {
  if (!v) return;
  if (!firstVersion) firstVersion = v;
  else if (v !== firstVersion) { stale = true; tryReload(); }
}
function tryReload() { if (stale && canReload()) location.reload(); }
// Retour sur la page (téléphone sorti de veille, onglet repris) : on demande au serveur sa version.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !firstVersion) return;
  try { noteVersion((await fetch('/api/public/info', { cache: 'no-store' })).headers.get('x-app-version')); } catch {}
  tryReload();
});
setInterval(tryReload, 5000);
export async function api(path, { method = 'GET', body, headers = {}, raw } = {}) {
  let res;
  try { res = await fetch('/api/' + path, { method, headers: raw ? { 'x-lang': getLang(), ...headers } : { 'content-type': 'application/json', 'x-lang': getLang(), ...headers }, body: raw || (body && JSON.stringify(body)) }); }
  catch { throw new Error(tr('Pas de connexion, réessaie', 'No connection, try again')); }
  noteVersion(res.headers.get('x-app-version')); noteBuilt(res.headers.get('x-app-built'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || tr('Erreur, réessaie', 'Error, try again')), { status: res.status });
  return data;
}
// Ouvre une fenêtre sans placer le curseur dans son premier champ : sur téléphone, le clavier ne s'ouvre
// que si l'on touche un champ (consulter, renommer ou supprimer sans clavier qui surgit).
export function openModal(d) {
  d.tabIndex = -1; d.setAttribute('autofocus', '');
  document.body.append(d); d.showModal();
  if (d.contains(document.activeElement) && document.activeElement !== d) d.focus();
}
export const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
export function stepper(value, set, name, max = 99) {
  return h('div', { class: 'step' },
    value > 0 && h('button', { type: 'button', 'aria-label': `${tr('Retirer', 'Remove')} ${name}`, onclick: () => set(value - 1) }, '−'),
    value > 0 && h('b', {}, String(value)),
    h('button', { type: 'button', class: 'plus', disabled: value >= max, 'aria-label': `${tr('Ajouter', 'Add')} ${name}`, onclick: () => set(value + 1) }, '+'));
}

export const ICONS = {
  lock: '<path fill="currentColor" d="M17 9V7A5 5 0 0 0 7 7v2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2h-1Zm-8 0V7a3 3 0 0 1 6 0v2H9Z"/>',
  phone: '<path fill="currentColor" d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.2.4 2.4.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.4 0 .8-.3 1l-2.2 2.2Z"/>',
  whatsapp: '<path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.200 8.200 0 0 1-4.200-1.150l-.3-.18-3 .8.8-2.900-.2-.3A8.200 8.200 0 1 1 12 20.200Zm4.500-6.100c-.25-.12-1.460-.72-1.690-.8-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.96-.14.17-.29.19-.53.06-.25-.12-1.040-.38-1.980-1.220a7.400 7.400 0 0 1-1.370-1.700c-.14-.25-.01-.38.110-.5l.37-.43c.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43l-.76-1.830c-.2-.48-.4-.41-.56-.42h-.47c-.17 0-.43.06-.66.31-.22.250-.86.850-.86 2.060 0 1.220.89 2.400 1.010 2.560.12.170 1.740 2.660 4.220 3.730.59.250 1.050.4 1.410.520.59.19 1.130.16 1.550.1.480-.07 1.460-.6 1.670-1.180.2-.57.2-1.070.14-1.170-.06-.110-.22-.170-.470-.3Z"/>',
};
export function svg(inner) {
  const t = document.createElement('template');
  t.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  return t.content.firstChild;
}
// ---------- Marque de la production : logo et couleur dominante (réglages > Production) ----------
export const ARKANE = '#0c1cd4';
// Couleur par défaut (Crewbase, nom provisoire) : accueil, connexion, production sans couleur choisie.
export const CREWBASE = '#45de9c';
export const isArkane = (p) => /^arkane/i.test((p || '').trim());
const DEF_LOGO = '/logo_arkane_media.webp';
let brand = { logo: DEF_LOGO, alt: 'Arkane Media', color: ARKANE, inv: true };
const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
export const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// Rapproche une couleur d'une autre jusqu'à être lisible sur un fond donné.
const reach = (c, to, bg, min) => { for (let t = 0; t <= 1.001; t += 0.05) { const x = mix(c, to, t); if (contrast(x, bg) >= min) return x; } return to; };
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
function fromHsl([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => (v + m) * 255);
}
export { hsl, rgb };
const shift = (c, dh, dl) => { const [h, s, l] = hsl(c); return fromHsl([(h + dh + 360) % 360, s, Math.min(0.85, Math.max(0.08, l + dl))]); };
// Toutes les teintes dérivées d'une couleur, pour un fond clair ou sombre.
export function brandVars(color, dark) {
  const c = rgb(color), W = [255, 255, 255], K = [0, 0, 0], DK = [26, 29, 40];
  const on = color.toLowerCase() === CREWBASE ? '#0b2a1d' : contrast(c, W) >= 3 ? '#fff' : '#14172a';
  return {
    '--fill': color, '--on': on, '--brandink': hex(reach(c, K, W, 4.5)),
    '--go': dark ? hex(reach(c, W, DK, 4.5)) : hex(reach(c, K, W, 4.5)),
    '--soft': hex(dark ? mix(c, DK, 0.72) : mix(c, W, 0.88)),
    '--brand2': hex(shift(c, 10, 0.08)), '--brand3': hex(shift(c, 22, 0.14)), '--branddeep': hex(mix(c, K, 0.45)),
    '--brandsh': hex(c) + '45',
  };
}
// Pages des équipes : thème du téléphone (auto), ou forcé clair / sombre dans les réglages.
export const getTheme = () => { try { return JSON.parse(localStorage.getItem('theme')) || 'auto'; } catch { return 'auto'; } };
export function applyTheme(t = getTheme()) {
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('tdark', dark);
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.removeAttribute('media'); m.content = dark ? '#101219' : '#f3f4f7'; });
}
export function setTheme(t) { try { localStorage.setItem('theme', JSON.stringify(t)); } catch {} applyTheme(t); applyBrand(); }
const isDark = () => document.documentElement.classList.contains('dark') || document.documentElement.classList.contains('tdark');
function applyBrand() {
  const st = document.documentElement.style, custom = brand.color.toLowerCase() !== ARKANE;
  for (const [k, v] of Object.entries(brandVars(brand.color, isDark()))) custom ? st.setProperty(k, v) : st.removeProperty(k);
  document.documentElement.classList.toggle('brand-light', custom && contrast(rgb(brand.color), [255, 255, 255]) < 3);
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (document.body?.classList.contains('team')) applyTheme(); applyBrand(); });
// event : réglages du projet (prod, logo = id de l'image envoyée, color = #rrggbb).
// Une autre production sans logo : son nom en texte, et la couleur de l'application à défaut de la sienne.
// Charte Crewbase : la couleur de chaque production est en pause (le logo reste, sur les pages des équipes).
export const BRAND_COLOR_PAUSED = true;
export function setBrand(event) {
  const own = !event || isArkane(event.prod);
  const next = { logo: event?.logo ? '/api/photo/' + event.logo : own ? DEF_LOGO : null, inv: event?.logo ? !!event.logoInv : true, alt: event?.prod || (own ? 'Arkane Media' : ''),
    color: BRAND_COLOR_PAUSED ? CREWBASE : /^#[0-9a-f]{6}$/i.test(event?.color || '') ? event.color : own ? ARKANE : CREWBASE };
  if (JSON.stringify(next) === JSON.stringify(brand)) return;
  brand = next; applyBrand();
}
export const brandInk = () => (brand.color.toLowerCase() === ARKANE ? ARKANE : hex(reach(rgb(brand.color), [0, 0, 0], [255, 255, 255], 4.5)));
export const logo = (onclick) => {
  const img = brand.logo ? h('img', { src: brand.logo, alt: brand.alt, width: 176, height: 75, class: brand.inv ? 'inv' : null }) : h('span', { class: 'logotxt' }, brand.alt || '·');
  return onclick ? h('button', { class: 'logo', 'aria-label': tr('Accueil', 'Home'), title: tr('Accueil', 'Home'), onclick }, img) : img;
};
// Pages sans données (accueil, mentions) : marque lue sur le serveur.
export async function publicBrand() {
  try {
    const e = new URLSearchParams(location.search).get('e');
    const d = await (await fetch('/api/public/info' + (e ? '?e=' + encodeURIComponent(e) : ''))).json();
    setBrand({ logo: d.logo, logoInv: d.logoInv, prod: d.prod, color: d.color });
    document.querySelectorAll('header.brand img').forEach((i) => { if (!brand.logo) return i.replaceWith(logo()); i.src = brand.logo; i.alt = brand.alt; i.classList.toggle('inv', brand.inv); });
    return d;
  } catch { return {}; }
}

// ---------- Footer de toutes les pages ----------
// Rappelé après un changement de langue : le pied de page est alors remplacé.
// Page d'une équipe : le lien des mentions légales désigne son projet (organisateur affiché).
let legalEvent = '';
export const setLegalEvent = (id) => { if (id !== legalEvent) { legalEvent = id || ''; footer(); } };
export const MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="var(--signal)"/><path d="M41.96 23.64A13 13 0 1 0 41.96 40.36" fill="none" stroke="var(--on-signal)" stroke-width="7" stroke-linecap="round"/><circle cx="46.5" cy="32" r="3.6" fill="var(--on-signal)"/></svg>';
// Pied de page : la marque, l'auteur, les mentions légales. extra (facultatif) : réglages placés sous la marque (accueil de la console).
// footer(undefined) garde le dernier extra (changement de langue), footer(null) l'enlève.
let footExtra = null;
// Version affichée dans la console : date et heure (Paris) du déploiement en ligne, ex. v26.12.12 · 18:40.
let built = '', showVersion = false;
export const footerVersion = (on) => { showVersion = on; };
function noteBuilt(t) {
  if (built || !t || isNaN(Date.parse(t))) return;
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  built = `v${p.year}.${p.month}.${p.day} · ${p.hour}:${p.minute}`;
  if (showVersion) footer();
}
const fwm = () => { const e = h('span', { class: 'fwm' }); e.innerHTML = MARK + '<b>Crewbase</b>'; return e; };
export function footer(extra) {
  if (extra !== undefined) footExtra = extra;
  const q = [legalEvent && 'e=' + encodeURIComponent(legalEvent), tr('lang=fr', 'lang=en')].filter(Boolean).join('&');
  const legal = !location.pathname.startsWith('/legal');
  const foot = h('footer', { class: 'foot' },
    h('div', { class: 'frow' }, h('span', { class: 'fbrand' }, fwm(), showVersion && built && h('span', { class: 'fver' }, built)), footExtra?.right),
    footExtra?.below,
    h('div', { class: 'flegal' }, h('span', {}, '© ' + new Date().getFullYear() + ' Joseph Girardi'),
      legal && h('a', { href: '/legal' + (q ? '?' + q : ''), onclick: () => { try { sessionStorage.setItem('legalBack', location.href); } catch {} } }, tr('Mentions légales et confidentialité', 'Legal notice & privacy'))));
  document.querySelector('body > footer.foot')?.remove();
  document.body.append(foot);
}
