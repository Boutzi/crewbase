import { h, toast, api, reloadWhen, svg, ICONS, logo, footer, ls, openModal, setBrand, brandInk, brandVars, ARKANE, CREWBASE, BRAND_COLOR_PAUSED, isArkane, hex, hsl, rgb } from './ui.js';
import * as X from './shared.js';
import { regieDays, paxOf, need } from './regie-core.js';
const tr = X.tr;
// Langue de la console : réglage personnel, gardé sur l'appareil (par défaut, celle du navigateur).
function useLang(l) { X.setLang(l); ls.set('adminLang', X.getLang()); document.documentElement.lang = X.getLang(); footer(); }
useLang(ls.get('adminLang') || (/^fr\b/i.test(navigator.language || 'fr') ? 'fr' : 'en'));
// Dans un projet, la console parle la langue du projet (écrans, debriefs, annonces) ; ailleurs, celle choisie sur la liste des projets.
const homeLang = () => ls.get('adminLang') || 'fr';
function inLang(l) { if (X.getLang() === l) return; X.setLang(l); document.documentElement.lang = X.getLang(); footer(); }
const LANGS = [['fr', '🇫🇷', 'Français'], ['en', '🇬🇧', 'English']];
// Marque de l'application (accueil, connexion) : neutre, au-dessus des productions. Nom provisoire.
const MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="var(--signal)"/><path d="M41.96 23.64A13 13 0 1 0 41.96 40.36" fill="none" stroke="var(--on-signal)" stroke-width="7" stroke-linecap="round"/><circle cx="46.5" cy="32" r="3.6" fill="var(--on-signal)"/></svg>';
const mark = () => { const t = document.createElement('template'); t.innerHTML = MARK; return t.content.firstChild; };
const wordmark = (big) => h('div', { class: 'wordmark' + (big ? ' big' : ''), 'aria-label': 'Crewbase' }, mark(), 'Crewbase');
// Type de projet : liste déroulante (obligatoire à la création).
function kindSelect(cur, required) {
  return h('select', { required }, (required || !cur) && h('option', { value: '', disabled: required, selected: !cur }, tr('Choisis…', 'Choose…')),
    X.KINDS.map(([id, fr, en]) => h('option', { value: id, selected: id === cur }, tr(fr, en))));
}
const langSeg = (after) => h('div', { class: 'seg langseg', role: 'group', 'aria-label': tr('Langue', 'Language') }, LANGS.map(([l, flag, name]) => h('button', { type: 'button', 'aria-pressed': String(X.getLang() === l), onclick: () => { if (X.getLang() !== l && leave()) { useLang(l); after(); } } }, flag + ' ' + name)));
import * as Rep from './reports.js';
import * as Bil from './bilan.js';
import { generate, correction } from './lean-qr.js';
import { REGIE_TABS, regieView, setRegieCtx } from './regie.js';

const root = document.getElementById('app');
// tab : onglet du bas. sub : sous-onglet d'un repas (suivi, commande, reglages). restSub : carte ou infos d'un restaurant.
// Outil affiché dans le projet : repas (catering) ou table régie, chacun avec ses onglets.
// tool : outil ouvert dans le projet ('' = la grille des outils).
let tool = ['repas', 'regie', 'params'].includes(ls.get('adminTool')) ? ls.get('adminTool') : '', rtab = 'courses';
let S = null, tab = 'repas', sub = null, mealId, restId = null, restSub = 'carte', q = '', openRow = null, day = null, busy = false, dirty = false;
const openSecs = new Set(); // rubriques de carte dépliées
const uid = () => 'x' + crypto.randomUUID().replaceAll('-', '').slice(0, 12);
const R = (id) => S.restaurants.find((r) => r.id === id);
// Le jour affiché a pu être retiré entre-temps : on revient alors au prochain repas.
const M = () => {
  const m = S.meals.find((x) => x.id === mealId) || S.meals.find((x) => x.date >= today() && !X.isPast(X.svcView(x, 1))) || S.meals[0];
  mealId = m.id;
  return m;
};
const wa = (t) => 'https://wa.me/?text=' + encodeURIComponent(t);
const num = (v) => parseFloat(String(v).replace(',', '.')) || 0;
const linkOf = (t) => `${location.origin}/e#${t.token}`;
const today = () => new Date().toLocaleDateString('sv', { timeZone: 'Europe/Paris' });
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const fmtDate = (t, o) => new Date(t).toLocaleString(X.getLang() === 'en' ? 'en-GB' : 'fr-FR', o);

const I = {
  meal: '<path fill="currentColor" transform="translate(-1.5 0)" d="M7 2h1.6v6.2h1V2h1.6v6.2h1V2h1.6v7.4a3 3 0 0 1-2.4 2.9V22H9.6v-9.7A3 3 0 0 1 7 9.4V2Zm10.5 0c1.4 0 2.5 2.4 2.5 6v5h-2.2v9H16V2.3c.5-.2 1-.3 1.5-.3Z"/>',
  store: '<path fill="currentColor" d="M4.2 3h15.6l1.7 5.6a3.4 3.4 0 0 1-2.5 3.9V21H5V12.5a3.4 3.4 0 0 1-2.5-3.9L4.2 3Zm2.6 9.5V19h3.4v-4.5h3.6V19h3.4v-6.5a3.4 3.4 0 0 1-2.6-1.1 3.4 3.4 0 0 1-5.2 0 3.4 3.4 0 0 1-2.6 1.1Z"/>',
  company: '<path fill="currentColor" fill-rule="evenodd" d="M4 3.5A1.5 1.5 0 0 1 5.5 2h9A1.5 1.5 0 0 1 16 3.5V9h2.5a1.5 1.5 0 0 1 1.5 1.5V20h2v2H2v-2h2V3.5ZM7 5v2h2V5H7Zm4 0v2h2V5h-2Zm-4 4v2h2V9H7Zm4 0v2h2V9h-2Zm-4 4v2h2v-2H7Zm4 0v2h2v-2h-2Zm5-2v9h2v-9h-2Zm-7 6v3h2v-3H9Z"/>',
  external: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  users: '<path fill="currentColor" d="M9 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8.3C2 16.6 5.1 14 9 14s7 2.6 7 5.8V21H2v-1.2Zm15.5-8.6a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm.4 2.3c-.9 0-1.7.2-2.4.5A7.7 7.7 0 0 1 18 19.8V21h4v-1.2c0-3-2-5.6-4.1-6.3Z"/>',
  export: '<path fill="currentColor" d="M11 3h2v9.6l3.3-3.3 1.4 1.4-5.7 5.7-5.7-5.7 1.4-1.4 3.3 3.3V3ZM4 19h16v2H4v-2Z"/>',
  gear: '<path fill="currentColor" fill-rule="evenodd" d="M13.6 2h-3.2l-.5 2.6a8 8 0 0 0-1.9 1.1L5.5 4.8 3.9 7.6 5.9 9.4a8 8 0 0 0 0 2.2l-2 1.8 1.6 2.8 2.5-.9c.6.5 1.2.8 1.9 1.1l.5 2.6h3.2l.5-2.6c.7-.3 1.3-.6 1.9-1.1l2.5.9 1.6-2.8-2-1.8a8 8 0 0 0 0-2.2l2-1.8-1.6-2.8-2.5.9a8 8 0 0 0-1.9-1.1L13.6 2ZM12 14.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" transform="translate(12 12) scale(1.2) translate(-12 -10.2)"/>',
  logout: '<path fill="currentColor" d="M10 3h9a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-9v-2h9V5h-9V3Zm1.6 4.6L13 6.2 18.8 12 13 17.8l-1.4-1.4 3.4-3.4H3v-2h12l-3.4-3.4Z"/>',
  copy: '<path fill="currentColor" d="M8 3h11a2 2 0 0 1 2 2v11h-2V5H8V3ZM5 7h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm0 2v11h10V9H5Z"/>',
  qr: '<path fill="currentColor" d="M3 3h8v8H3V3Zm2 2v4h4V5H5Zm8-2h8v8h-8V3Zm2 2v4h4V5h-4ZM3 13h8v8H3v-8Zm2 2v4h4v-4H5Zm8-2h3v3h-3v-3Zm5 0h3v3h-3v-3Zm-5 5h3v3h-3v-3Zm5 0h3v3h-3v-3Zm-2.5-2.5h2v2h-2v-2Z"/>',
  grip: '<path fill="currentColor" d="M9 5a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 9 5Zm6 0a1.6 1.6 0 1 1 0 3.2A1.6 1.6 0 0 1 15 5ZM9 10.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2Zm6 0a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2ZM9 15.8a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2Zm6 0a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2Z"/>',
  close: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M7 7l10 10M17 7 7 17"/>',
  more: '<path fill="currentColor" d="M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm7 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/>',
  bell: '<path fill="currentColor" d="M12 2a6 6 0 0 1 6 6v4.6l2 3.4H4l2-3.4V8a6 6 0 0 1 6-6Zm-2.5 16h5a2.5 2.5 0 0 1-5 0Z"/>',
  plus: '<path fill="currentColor" d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7V4Z"/>',
  back: '<path fill="currentColor" d="M15.4 4.6 16.8 6l-6 6 6 6-1.4 1.4L8 12l7.4-7.4Z"/>',
  search: '<path fill="currentColor" d="M10.5 3a7.5 7.5 0 0 1 6 12l4.3 4.3-1.4 1.4-4.3-4.3A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z"/>',
  events: '<path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2ZM5 9v10h14V9H5Zm2 2h4v3H7v-3Z"/>',
  pin: '<path fill="currentColor" d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7Zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/>',
  cart: '<path fill="currentColor" transform="translate(-.9 -.5)" d="M3 3h2.6l2.2 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 1.9-1.4L21.6 7H7.1l-.5-2.6A1.8 1.8 0 0 0 4.8 3H3Zm6 15.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Zm8 0a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z"/>',
  box: '<path fill="currentColor" d="M12 2 3 6.5v11L12 22l9-4.5v-11L12 2Zm0 2.2 6.3 3.2L12 10.5 5.7 7.4 12 4.2ZM5 9.1l6 3v7.6l-6-3V9.1Zm8 10.6v-7.6l6-3v7.6l-6 3Z"/>',
  next: '<path fill="currentColor" d="M8.6 19.4 7.2 18l6-6-6-6 1.4-1.4L16 12l-7.4 7.4Z"/>',
  k_film: '<path fill="currentColor" d="M4 10h16v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Zm-.6-2.3L17.3 3.9a1.2 1.2 0 0 1 1.5.8l.6 2.1L4.5 10.9l-.6-2.1a.9.9 0 0 1-.5-1.1Zm4.2-2 1.7 2.8 2.4-.7-1.7-2.8-2.4.7Zm5.3-1.4 1.7 2.8 2.4-.7-1.7-2.8-2.4.7Z"/>',
  k_serie: '<path fill="currentColor" d="M8 2.6 12 6l4-3.4 1.3 1.5L14.6 6H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5.4L6.7 4.1 8 2.6ZM4 8v10h16V8H4Z"/>',
  k_pub: '<path fill="currentColor" d="M19 3v15l-7-3.6H8.4l1.3 5.6H7.2L5.8 14.3A3.7 3.7 0 0 1 6 7h6l7-4Zm2 5.2a3 3 0 0 1 0 5.6V8.2Z"/>',
  k_clip: '<path fill="currentColor" d="M20 3v12.5a3.5 3.5 0 1 1-2-3.16V7.3l-8 1.6v8.6A3.5 3.5 0 1 1 8 14.34V5.2L20 3Z"/>',
  k_doc: '<path fill="currentColor" d="M3 6h12a2 2 0 0 1 2 2v1.6L22 7v10l-5-2.6V16a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/>',
  k_evenement: '<path fill="currentColor" fill-rule="evenodd" d="M7.6 1.5 12 6.3l4.4-4.8 1.5 1.3L13 8.2V9h4.5A2.5 2.5 0 0 1 20 11.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19.5v-8A2.5 2.5 0 0 1 6.5 9H11v-.8L6.1 2.8l1.5-1.3ZM12 11.6a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2Zm-3.6 8h7.2c-.5-1.6-2-2.6-3.6-2.6s-3.1 1-3.6 2.6Z"/>',
  k_autre: '<path fill="currentColor" fill-rule="evenodd" d="M9 2.5h6A1.5 1.5 0 0 1 16.5 4H18a2.5 2.5 0 0 1 2.5 2.5v13A2.5 2.5 0 0 1 18 22H6a2.5 2.5 0 0 1-2.5-2.5v-13A2.5 2.5 0 0 1 6 4h1.5A1.5 1.5 0 0 1 9 2.5Zm0 2V6h6V4.5H9ZM7.5 10v2h9v-2h-9Zm0 4v2h6v-2h-6Z"/>',
  k_captation: '<path fill="currentColor" d="M12 2a3.5 3.5 0 0 1 3.5 3.5v6a3.5 3.5 0 1 1-7 0v-6A3.5 3.5 0 0 1 12 2Zm-7 9.5h2a5 5 0 0 0 10 0h2a7 7 0 0 1-6 6.93V21h3v2H8v-2h3v-2.57a7 7 0 0 1-6-6.93Z"/>',
  check: '<path fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m5 12.5 4.5 4.5L19 7.5"/>',
  apps: '<path fill="currentColor" d="M4 4h6.5v6.5H4V4Zm9.5 0H20v6.5h-6.5V4ZM4 13.5h6.5V20H4v-6.5Zm9.5 0H20V20h-6.5v-6.5Z"/>',
  share: '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/>',
  edit: '<path fill="currentColor" d="M3 17.2V21h3.8l11-11-3.8-3.8-11 11Zm17.7-10.1a1 1 0 0 0 0-1.4l-2.4-2.4a1 1 0 0 0-1.4 0l-1.8 1.8 3.8 3.8 1.8-1.8Z"/>',
};

// Exécute un appel admin qui renvoie le nouvel état. Une session expirée ramène à la connexion.
async function run(fn, msg) {
  if (busy) return false;
  busy = true;
  let ok = false;
  try { S = await fn(); if (msg) toast(msg); ok = true; }
  catch (e) {
    toast(e.message);
    if (e.status === 401) { busy = false; loginView(); return false; }
    if (e.status === 404 && EV) { busy = false; goHome(); return false; } // projet supprimé ailleurs
    if (e.status === 409) try { S = await eapi('state'); } catch {}
  }
  busy = false; render(); return ok;
}
const change = (fn, msg = tr('Enregistré', 'Saved')) => run(() => {
  const { orders, archives, ...c } = structuredClone(S);
  c.services.forEach((s) => delete s.chef); // le serveur garde le chef, sauf s'il est modifié ici
  fn(c);
  return eapi('config', { method: 'PUT', body: c });
}, msg);
const inRest = (id, fn, msg) => change((c) => fn(c.restaurants.find((r) => r.id === id)), msg);
const inMeal = (id, fn, msg) => change((c) => fn(c.meals.find((m) => m.id === id)), msg);

// Une saisie non enregistrée fait apparaître la barre « Enregistrer » et protège contre un départ par erreur.
const markDirty = () => { dirty = true; document.body.classList.add('dirty'); };
const leave = () => !dirty || confirm(tr('Tu as des modifications non enregistrées. Les abandonner ?', 'You have unsaved changes. Discard them?'));

function dialog(title, build) {
  const d = h('dialog', { class: 'sheet', onclose: () => d.remove(), onclick: (e) => e.target === d && d.close() },
    h('div', { class: 'shead' }, h('h3', {}, title), h('button', { type: 'button', class: 'ib shx', 'aria-label': tr('Fermer', 'Close'), onclick: () => d.close() }, svg(I.close))));
  d.append(...[build(() => d.close())].flat(Infinity).filter(Boolean));
  openModal(d);
}
async function copy(t) { try { await navigator.clipboard.writeText(t); toast(tr('Copié', 'Copied')); } catch { toast(tr('Copie impossible : sélectionne le texte', 'Can’t copy: select the text')); } }
function download(name, content, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  const a = h('a', { href: url, download: name, hidden: true });
  document.body.append(a); a.click(); a.remove(); // lien attaché à la page : plus fiable sur iPhone
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// Petits composants communs
const seg = (items, cur, pick) => h('div', { class: 'seg', role: 'tablist' }, items.map(([id, name]) => h('button', { role: 'tab', 'aria-pressed': String(id === cur), onclick: () => id !== cur && pick(id) }, name)));
const empty = (title, text, btn) => h('div', { class: 'card empty' }, h('b', {}, title), text && h('p', {}, text), btn);
const ibtn = (icon, label, onclick, cls = '') => h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onclick }, svg(icon));
const sw = (on, set, label) => h('input', { type: 'checkbox', class: 'switch', checked: on, 'aria-label': label, oninput: (e) => e.stopPropagation(), onchange: (e) => { e.target.blur(); set(e.target.checked); } });

// ---------- Onglet Repas ----------
const back = (v) => X.hour(v.time) + (X.endOf(v, v.time) ? tr(` (reprise à ${X.hour(X.endOf(v, v.time))})`, ` (back at ${X.hour(X.endOf(v, v.time))})`) : '');
function inviteText(m) {
  return X.withLang(S.event.lang, () => inviteBody(m));
}
// Annonce dans la langue du projet (le groupe WhatsApp des équipes).
function inviteBody(m) {
  const vs = Rep.views(S, m), two = vs.length > 1;
  return [tr(`*Repas ${X.mealName(m).toLowerCase()}*`, `*Meal: ${X.mealName(m)}*`), ...vs.flatMap((v) => {
    const r = R(v.restaurantId);
    return ['', (two ? tr(`*Service ${v.svc}* : `, `*Sitting ${v.svc}*: `) : '') + r.name + (!v.mode && r.address ? `, ${r.address}` : ''), v.mode ? tr(`Repas apporté : ${S.event.place}`, `Meal brought to: ${S.event.place}`) : null,
      v.time ? (v.mode ? tr(`Repas à ${back(v)}`, `Meal at ${back(v)}`) : tr(`Rendez-vous sur place à ${back(v)}`, `Meet at the restaurant at ${back(v)}`)) : null, v.deadline ? tr(`Commande à passer avant ${X.hour(v.deadline)}`, `Order before ${X.hour(v.deadline)}`) : null, v.info || null];
  }), '', tr('Choisissez vos plats avec le lien de votre équipe.', 'Choose your dishes with your team’s link.')].filter((x) => x || x === '').join('\n');
}
const MODES = () => [['', tr('Sur place', 'Dine-in')], ['emporter', tr('À emporter', 'Takeaway')], ['livraison', tr('Livraison', 'Delivery')]];
const MINS = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180];
const modeName = (v) => ({ emporter: tr('À emporter', 'Takeaway'), livraison: tr('Livraison', 'Delivery') }[v.mode] || tr('Sur place', 'Dine-in'));
// Résumé d'un service sur une ligne : « Bellagio · Sur place · 12h - 13h · avant 11h30 ».
const svcLine = (v, m) => [R(v.restaurantId)?.name || tr('Aucun restaurant', 'No restaurant'), v.restaurantId && modeName(v), v.time && X.span({ ...v, slot: m.slot }, v.time), v.deadline && tr('avant ', 'by ') + X.hour(v.deadline)].filter(Boolean).join(' · ');
// Champs d'un service. sv : ses réglages ; onChange : prévient la liste des équipes (libellés).
function serviceFields(sv, m, onChange) {
  const f = {}, timeText = h('span', {}), pickText = h('span', {});
  f.restaurantId = h('select', { onchange: onChange }, h('option', { value: '' }, tr('Aucun (service masqué)', 'None (sitting hidden)')), S.restaurants.map((x) => h('option', { value: x.id, selected: x.id === sv.restaurantId }, x.name)));
  const modeSeg = h('div', { class: 'seg mode', role: 'radiogroup', 'aria-label': 'Mode' });
  f.mode = { value: sv.mode || '' };
  const drawMode = () => modeSeg.replaceChildren(...MODES().map(([v, t]) => h('button', { type: 'button', role: 'radio', 'aria-pressed': String(f.mode.value === v), 'aria-checked': String(f.mode.value === v),
    onclick: () => { if (f.mode.value === v) return; f.mode.value = v; drawMode(); sync(); markDirty(); modeSeg.dispatchEvent(new Event('change', { bubbles: true })); } }, t)));
  drawMode();
  f.time = h('input', { type: 'time', value: sv.time || '', onchange: onChange });
  f.duration = h('select', {}, MINS.map((n) => h('option', { value: n, selected: n === X.durationOf({ ...sv, slot: m.slot }) }, !n ? tr('Non précisée', 'Not set') : n < 60 ? n + ' min' : X.hour(`${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`))));
  f.deadline = h('input', { type: 'time', value: sv.deadline || '' });
  f.pickup = h('input', { type: 'time', value: sv.pickup || '' });
  f.info = h('textarea', { value: sv.info || '', maxlength: 500, rows: 3, placeholder: tr('Ex. Entrée par la terrasse', 'E.g. Enter through the terrace') });
  const pickup = h('label', {}, pickText, f.pickup);
  const sync = () => {
    const v = f.mode.value;
    timeText.textContent = v ? tr('Heure du repas', 'Meal time') : tr('Rendez-vous', 'Meeting time');
    pickText.textContent = v === 'emporter' ? tr('Heure de retrait', 'Pickup time') : tr('Heure de livraison', 'Delivery time');
    pickup.hidden = !v;
  };
  sync();
  return {
    el: [h('label', {}, 'Restaurant', f.restaurantId), modeSeg,
      h('div', { class: 'two' }, h('label', {}, timeText, f.time), h('label', {}, tr('Durée', 'Duration'), f.duration)),
      h('div', { class: 'two' }, h('label', {}, tr('Commande avant', 'Order before'), f.deadline), pickup),
      h('label', {}, tr('Info pour les équipes', 'Info for the teams'), f.info)],
    read: () => Object.fromEntries(Object.entries(f).map(([k, x]) => [k, k === 'duration' ? Number(x.value) : x.value.trim()])),
  };
}
// Un service, replié sur son résumé, déplié pour le modifier. Le résumé suit la saisie.
function serviceCard(n, s, m, open, extra) {
  const name = h('b', {}), line = h('span', {});
  const upd = () => { const v = s.read(); name.textContent = R(v.restaurantId)?.name || tr('Aucun restaurant', 'No restaurant');
    line.textContent = v.restaurantId ? [modeName(v), v.time && X.span({ ...v, slot: m.slot }, v.time), v.deadline && tr('avant ', 'by ') + X.hour(v.deadline)].filter(Boolean).join(' · ') : tr('Service masqué', 'Sitting hidden'); };
  upd();
  const d = h('details', { class: 'card svcard', open, oninput: upd, onchange: upd },
    h('summary', {}, h('span', { class: 'svcn' }, String(n)), h('div', { class: 'sum' }, name, line)), s.el, extra);
  return d;
}
// Équipes du repas et service de chacune. svcs() : les champs des services affichés.
function teamPicker(m, svcs) {
  const sel = new Set(m.teams), a = Object.fromEntries(S.services.map((t) => [t.id, X.assigned(m, t.id)])), box = h('div', {}), count = h('span', {});
  const touch = () => { markDirty(); draw(); };
  const tip = (n) => { const s = svcs()[n - 1]?.read(); return s ? [R(s.restaurantId)?.name, s.time && X.hour(s.time)].filter(Boolean).join(' · ') : ''; };
  // Une équipe a au moins un service ; un service retiré du repas sort de sa liste.
  const mine = (id) => { const n = svcs().length, l = (a[id] || [1]).filter((k) => k <= n); return l.length ? l : [1]; };
  const flip = (id, k) => { const l = mine(id); a[id] = l.includes(k) ? (l.length > 1 ? l.filter((x) => x !== k) : l) : [...l, k].sort(); touch(); };
  const draw = () => {
    count.textContent = tr(`${sel.size} sur ${S.services.length}`, `${sel.size} of ${S.services.length}`);
    box.replaceChildren(...S.services.map((t) => h('div', { class: 'team mteam' + (sel.has(t.id) ? '' : ' out') },
      h('b', {}, t.name),
      sel.has(t.id) && svcs().length > 1 && h('div', { class: 'svcpick', role: 'group', 'aria-label': tr('Services de ', 'Sittings of ') + t.name },
        svcs().map((_, i) => h('button', { type: 'button', 'aria-pressed': String(mine(t.id).includes(i + 1)), 'aria-label': tr('Service ', 'Sitting ') + (i + 1) + (tip(i + 1) ? ' · ' + tip(i + 1) : ''), title: tip(i + 1), onclick: () => flip(t.id, i + 1) }, String(i + 1)))),
      sw(sel.has(t.id), (on) => { on ? sel.add(t.id) : sel.delete(t.id); touch(); }, (sel.has(t.id) ? tr('Retirer ', 'Remove ') : tr('Inviter ', 'Invite ')) + t.name))));
  };
  draw();
  const el = h('div', { class: 'card' }, h('div', { class: 'lockrow' }, h('div', { class: 'sum' }, h('b', {}, tr('Équipes', 'Teams')), count), sel.size < S.services.length && h('button', { type: 'button', class: 'small', onclick: () => { S.services.forEach((t) => sel.add(t.id)); touch(); } }, tr('Toutes', 'All'))),
    S.services.length ? box : h('p', { class: 'mute' }, tr('Aucune équipe', 'No teams')));
  return { el, draw, value: () => ({ teams: [...sel], assign: Object.fromEntries([...sel].map((t) => [t, mine(t)]).filter(([, l]) => l.join() !== '1')) }) };
}

function mealPicker() {
  return h('div', { class: 'picker' }, h('div', { class: 'chips' }, S.meals.map((x) => {
    const st = x.locked ? 'is-lock' : x.services.some((s) => s.restaurantId) ? 'is-on' : 'is-off';
    return h('button', { class: 'chip ' + st, 'aria-pressed': String(x.id === mealId), onclick: () => { if (x.id === mealId || !leave()) return; mealId = x.id; sub = null; openRow = null; render(); scrollTo(0, 0); } },
      X.mealShort(x), x.locked && svg(ICONS.lock));
  })));
}
// Heure limite d'un service, relative à maintenant.
function limitTag(v) {
  const left = X.minutesLeft(v);
  if (left == null || X.isPast(v)) return null;
  return left <= 0 ? h('span', { class: 'tag red' }, tr('Heure limite passée', 'Deadline passed')) : left <= 60 ? h('span', { class: 'tag' }, tr(`${left} min avant la limite`, `${left} min to the deadline`)) : null;
}
function mealHead(m, vs) {
  const lock = h('button', { class: 'lockbtn' + (m.locked ? ' on' : ''), 'aria-pressed': String(!!m.locked),
    onclick: () => (dirty ? toast(tr("Enregistre d'abord le repas", 'Save the meal first')) : inMeal(m.id, (x) => (x.locked = !m.locked), m.locked ? tr('Repas déverrouillé', 'Meal unlocked') : tr('Repas verrouillé', 'Meal locked'))) },
  svg(ICONS.lock), m.locked ? tr('Verrouillé', 'Locked') : tr('Verrouiller', 'Lock'));
  const day = X.dayName(m.date);
  return h('div', { class: 'mhead' },
    h('div', { class: 'lockrow' }, h('div', {}, h('p', { class: 'kicker' }, cap(X.slotName(m.slot))), h('h1', {}, day)), lock),
    vs.length ? h('div', { class: 'svclist' }, vs.map((v) => h('div', { class: 'svcl' },
      vs.length > 1 && h('span', { class: 'svcn', 'aria-label': tr(`Service ${v.svc}`, `Sitting ${v.svc}`) }, String(v.svc)),
      h('div', { class: 'svct' },
        h('b', {}, R(v.restaurantId)?.name || tr('Aucun restaurant', 'No restaurant')),
        h('span', {}, [v.restaurantId && modeName(v), v.time && X.span({ ...v, slot: m.slot }, v.time)].filter(Boolean).join(' · ')),
        v.deadline && h('small', {}, tr('Commande avant ', 'Order by ') + X.hour(v.deadline))),
      limitTag(v))))
      : h('p', { class: 'mute' }, tr('Non publié', 'Not published')));
}

// Message au chef d'équipe : relance si la commande manque ou est à refaire.
// Rédigé dans la langue choisie par le chef.
function remind(e, m) {
  const was = X.getLang(), en = X.setLang(e.team.chef.lang) === 'en';
  try {
    const when = X.mealName(m) + (e.both ? ` (${en ? 'sitting' : 'service'} ${e.svc})` : ''), at = e.v.deadline && X.hour(e.v.deadline);
    if (en) {
      const hi = `Hi ${e.team.chef.first}, `;
      if (!e.o) return hi + `the ${e.team.name} order for ${when} is missing.${at ? ` Please place it before ${at}` : ' Please place it'} with your team’s link.`;
      if (e.redo) return hi + `the ${e.team.name} order for ${when} needs to be redone: ${e.stale ? 'the restaurant has changed' : 'a dish is no longer available'}.`;
      return hi;
    }
    const hi = `Bonjour ${e.team.chef.first}, `, lw = when.toLowerCase();
    if (!e.o) return hi + `il manque la commande de ${e.team.name} pour le repas de ${lw}.${at ? ` Merci de la passer avant ${at}` : ' Merci de la passer'} avec le lien de ton équipe.`;
    if (e.redo) return hi + `la commande de ${e.team.name} pour le repas de ${lw} est à refaire : ${e.stale ? 'le restaurant a changé' : 'un plat n’est plus disponible'}.`;
    return hi;
  } finally { X.setLang(was); }
}
function mealTrack(m, vs) {
  const two = vs.length > 1, all = Rep.entries(S, m), missing = all.filter((e) => !e.o), redo = all.filter((e) => e.redo);
  const done = all.length - missing.length, people = all.reduce((t, e) => t + (e.o && !e.stale ? e.o.people || 0 : 0), 0);
  const plats = all.reduce((t, e) => t + X.countDishes(e.lines, e.r), 0), drinks = all.reduce((t, e) => t + X.countExtras(e.lines, e.r), 0);
  const order = (e) => (!e.o ? 0 : e.redo ? 1 : 2);
  const rows = [...all].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
  const out = [
    h('div', { class: 'card prog' },
      h('div', { class: 'lockrow' }, h('div', {}, h('span', { class: 'big' }, `${done}`), h('span', { class: 'of' }, ` / ${all.length}`), h('div', { class: 'mute' }, tr('équipes ont répondu', 'teams have replied'))),
        h('div', { class: 'stats' }, h('div', {}, h('b', {}, people), h('span', {}, tr('pers.', 'ppl'))), h('div', {}, h('b', {}, plats), h('span', {}, tr('plats', 'dishes'))), drinks > 0 && h('div', {}, h('b', {}, drinks), h('span', {}, tr('boiss.', 'drinks'))))),
      h('div', { class: 'meter', role: 'progressbar', 'aria-valuenow': done, 'aria-valuemax': all.length }, h('i', { style: `width:${all.length ? (100 * done) / all.length : 0}%` }))),
    h('a', { class: 'btn wide', href: wa(inviteText(m)), target: '_blank' }, svg(ICONS.whatsapp), tr('Annoncer le repas', 'Announce the meal')),
  ];
  for (const v of vs) if (!X.visibleMenu(R(v.restaurantId), v).length) out.push(h('div', { class: 'warn' }, `${two ? `S${v.svc} · ` : ''}${R(v.restaurantId).name}${tr(' : carte vide ce jour-là, plats saisis à la main sans prix', ': empty menu that day, dishes typed by hand without prices')}`));
  if (redo.length) {
    const list = redo.map((e) => `${e.name}${tr(' : ', ': ')}${e.stale ? tr('le restaurant a changé', 'the restaurant has changed') : X.problems(e.o, e.v, e.r, e.past).map((l) => `${l.qty} × ${X.label(l, e.r)} (${X.problem(l, e.r, e.v, e.past)})`).join(', ')}`);
    out.push(h('div', { class: 'warn' }, tr('À refaire, non comptés :', 'To redo, not counted:'), list.map((t) => h('div', {}, t))));
  }
  if (!all.length) return [...out, empty(tr('Aucune équipe invitée', 'No teams invited'))];
  out.push(h('div', { class: 'card list' }, rows.map((e) => {
    const key = `${e.team.id}:${e.svc}`, open = openRow === key;
    const [t, c] = !e.o ? [tr('En attente', 'Waiting'), ''] : e.redo ? [tr('À refaire', 'To redo'), 'red'] : e.o.lines.length ? [tr(`${e.o.people} pers.`, `${e.o.people} ppl`), 'green'] : [tr('Ne mange pas', 'Not eating'), 'off'];
    const chef = e.team.chef, ping = chef && X.phoneIntl(chef.phone);
    return h('div', { class: 'trow' + (open ? ' open' : '') }, h('div', { class: 'ttop' },
      h('button', { class: 'thead', 'aria-expanded': String(open), onclick: () => { openRow = open ? null : key; render(); } },
        h('span', { class: 'sum' }, h('b', {}, e.team.name), two && h('span', {}, tr('Service ', 'Sitting ') + e.svc)), h('span', { class: 'tag ' + c }, t)),
      ping && h('a', { class: 'btn ib ' + (!e.o || e.redo ? 'wa' : ''), href: `https://wa.me/${ping}?text=` + encodeURIComponent(remind(e, m)), target: '_blank', 'aria-label': tr('WhatsApp à ', 'WhatsApp ') + chef.first, title: tr('WhatsApp à ', 'WhatsApp ') + chef.first }, svg(ICONS.whatsapp))),
      open && h('div', { class: 'tdet' },
        e.o?.lines.length > 0 && (e.stale ? h('p', { class: 'mute' }, tr('Commande pour un autre restaurant', 'Order for another restaurant')) : h('ul', {}, e.o.lines.map((l) => h('li', {}, h('b', {}, l.qty + ' × '), X.label(l, e.r))))),
        e.o?.note && h('p', { class: 'note' }, tr('💬 Remarque : ', '💬 Note: ') + e.o.note),
        !e.o && h('p', { class: 'mute' }, tr('Pas encore de commande.', 'No order yet.')),
        h('a', { class: 'btn wide', href: `/e?repas=${m.id}:${e.svc}#admin=${EV}/${e.team.id}` }, e.o ? tr('Modifier sa commande', 'Edit their order') : tr('Commander à sa place', 'Order for them'))));
  })));
  return out;
}

function mealOrder(m, vs) {
  const two = vs.length > 1, all = Rep.entries(S, m), missing = all.filter((e) => !e.o), redo = all.filter((e) => e.redo);
  if (!all.some((e) => e.lines.length)) return empty(tr('Aucune commande', 'No orders'));
  const warnSend = (e) => { if ((missing.length || redo.length) && !confirm(tr('Il manque des réponses ou des choix à refaire. Envoyer quand même ?', 'Some replies are missing or choices need redoing. Send anyway?'))) e.preventDefault(); };
  const u = Rep.unpriced(S, m);
  return [
    (missing.length > 0 || redo.length > 0) && h('div', { class: 'warn' }, [missing.length && tr(`${X.count(missing.length, ['équipe', 'équipes'], [])} sans réponse`, `${X.count(missing.length, [], ['team', 'teams'])} with no reply`), redo.length && tr(`${redo.length} choix à refaire`, `${redo.length} to redo`)].filter(Boolean).join(' · ')),
    vs.map((v) => {
      const t = Rep.restoText(S, m, v.svc), r = R(v.restaurantId), time = (v.mode && v.pickup) || v.time, su = Rep.svcUnpriced(S, m, v.svc);
      return h('div', { class: 'card' },
        h('div', { class: 'lockrow' }, h('div', { class: 'sum' }, h('b', {}, (two ? `${tr('Service', 'Sitting')} ${v.svc} · ` : '') + r.name), h('span', {}, [modeName(v), time && X.hour(time)].filter(Boolean).join(' · '))),
          t && h('span', { class: 'total' }, X.euro(Rep.svcTotal(S, m, v.svc) / 100))),
        t ? [su > 0 && h('p', { class: 'mute' }, Rep.noPrice(su)),
          h('details', { class: 'txt' }, h('summary', {}, tr('Voir le message', 'See the message')), h('pre', {}, t.replaceAll('*', ''))),
          h('div', { class: 'acts2' }, h('button', { onclick: () => copy(t) }, svg(I.copy), tr('Copier', 'Copy')), h('a', { class: 'btn wa', href: wa(t), target: '_blank', onclick: warnSend }, svg(ICONS.whatsapp), tr('Envoyer', 'Send')))]
          : h('p', { class: 'mute' }, tr('Aucune commande pour ce service.', 'No orders for this sitting.')));
    }),
    h('div', { class: 'card' }, two && h('div', { class: 'lockrow' }, h('b', {}, tr('Total du repas', 'Meal total')), h('span', { class: 'total' }, X.euro(Rep.mealTotal(S, m) / 100))), two && u > 0 && h('p', { class: 'mute' }, Rep.noPrice(u)),
      h('details', { class: 'txt' }, h('summary', {}, tr('Détail par équipe', 'Detail by team')), h('pre', {}, Rep.detailText(S, m)),
        h('button', { class: 'wide', onclick: () => copy(Rep.detailText(S, m)) }, svg(I.copy), tr('Copier le détail', 'Copy the detail')))),
  ];
}

function mealSettings(m) {
  let teams = null;
  const redraw = () => teams?.draw();
  // Les cartes des services gardent leur saisie quand on en ajoute ou retire un : seul le dernier peut être retiré.
  const list = m.services.map((sv) => serviceFields(sv, m, redraw)), cards = m.services.map((sv, i) => null), box = h('div', {});
  teams = teamPicker(m, () => list);
  const drawSvcs = () => {
    list.forEach((s, i) => { if (!cards[i]) cards[i] = serviceCard(i + 1, s, m, i ? !m.services[i] : !m.services[0].restaurantId); });
    cards.length = list.length;
    const last = list.length - 1;
    box.replaceChildren(...cards.map((c, i) => { c.querySelector('.rm')?.remove(); if (i && i === last) c.append(h('button', { type: 'button', class: 'wide danger rm', onclick: () => { list.pop(); markDirty(); drawSvcs(); redraw(); } }, tr(`Retirer le service ${i + 1}`, `Remove sitting ${i + 1}`))); return c; }),
      list.length < X.MAX_SVC && h('button', { type: 'button', class: 'dashed', onclick: () => { list.push(serviceFields(list.at(-1).read(), m, redraw)); markDirty(); drawSvcs(); redraw(); } }, svg(I.plus), tr(`Ajouter un service ${list.length + 1}`, `Add sitting ${list.length + 1}`)));
  };
  drawSvcs();
  const submit = async (e) => {
    e.preventDefault();
    const services = list.map((s) => s.read()), tv = teams.value(), next = { ...m, ...tv, services };
    // Commandes déjà passées qui ne seront plus comptées, ou à refaire dans un autre restaurant.
    const lost = [], moved = [];
    for (const t of S.services) for (const n of X.svcsOf(m, t.id)) {
      const o = S.orders[X.orderId(m.id, t.id, n)];
      if (!o?.lines.length || X.isStale(o, X.svcView(m, n))) continue;
      if (!X.svcsOf(next, t.id).includes(n)) lost.push(`${t.name} (${tr('service', 'sitting')} ${n})`);
      else if (o.restaurantId !== services[n - 1].restaurantId) moved.push(t.name);
    }
    if (lost.length && !confirm(tr(`Ces commandes ne seront plus comptées : ${lost.join(', ')}. Continuer ?`, `These orders will no longer be counted: ${lost.join(', ')}. Continue?`))) return;
    if (moved.length && !confirm(tr(`${moved.length} équipe(s) ont déjà commandé dans un autre restaurant et devront refaire leur choix. Continuer ?`, `${moved.length} team(s) already ordered at another restaurant and will have to choose again. Continue?`))) return;
    const idle = services.map((_, i) => i + 1).filter((n) => n > 1 && !tv.teams.some((t) => X.svcsOf(next, t).includes(n)));
    if (idle.length && !confirm(tr(`Aucune équipe au service ${idle.join(', ')}. Enregistrer quand même ?`, `No team in sitting ${idle.join(', ')}. Save anyway?`))) return;
    document.activeElement?.blur();
    const shown = services.some((s) => s.restaurantId);
    await inMeal(m.id, (x) => Object.assign(x, tv, { services }), !shown ? tr('Repas masqué', 'Meal hidden') : tv.teams.length ? tr('Repas publié', 'Meal published') : tr('Enregistré, mais aucune équipe cochée', 'Saved, but no team selected'));
  };
  return h('form', { onsubmit: submit }, box, teams.el,
    h('button', { class: 'go savebar' }, tr('Enregistrer le repas', 'Save the meal')));
}

function viewMeals() {
  if (!S.meals.length) return [empty(tr('Aucun repas', 'No meals'), null, h('button', { class: 'go', onclick: () => openTool('params') }, tr('Choisir les repas', 'Choose the meals')))];
  const m = M(), vs = Rep.views(S, m);
  if (!sub) sub = vs.length ? 'suivi' : 'reglages';
  const all = vs.length ? Rep.entries(S, m) : [], done = all.filter((e) => e.o).length;
  const body = sub === 'reglages' ? mealSettings(m)
    : !vs.length ? empty(tr('Aucun restaurant', 'No restaurant'), null, h('button', { class: 'go', onclick: () => { sub = 'reglages'; render(); } }, tr('Régler ce repas', 'Set up this meal')))
      : sub === 'commande' ? mealOrder(m, vs) : mealTrack(m, vs);
  return [mealPicker(), mealHead(m, vs),
    seg([['suivi', vs.length ? `${tr('Suivi', 'Tracking')} ${done}/${all.length}` : tr('Suivi', 'Tracking')], ['commande', tr('Commande', 'Order')], ['reglages', tr('Réglages', 'Settings')]], sub, (v) => { if (!leave()) return; sub = v; render(); }), body];
}

// ---------- Onglet Restaurants ----------
function parseMenu(t) {
  const secs = []; let cur = null;
  for (let line of t.split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (/^#|:$/.test(line)) { secs.push((cur = { id: uid(), name: line.replace(/^#+\s*|\s*:$/g, ''), days: null, items: [] })); continue; }
    if (!cur) secs.push((cur = { id: uid(), name: 'Plats', days: null, items: [] }));
    line = line.replace(/^[•*-]\s*/, '');
    const p = line.match(/^(.*?\D)[\s\-–—:.…]+(\d{1,3}(?:[.,]\d{1,2})?)\s*€?$/);
    const name = (p ? p[1] : line).replace(/[\s\-–—:.…]+$/, '').slice(0, 120);
    if (name) cur.items.push({ id: uid(), name, desc: '', price: p ? num(p[2]) : 0, groups: [], out: false });
  }
  return secs.filter((s) => s.items.length);
}
const addTo = (x, cat, items) => { const e = x.sections.find((y) => y.name.toLowerCase() === cat.toLowerCase()); e ? e.items.push(...items) : x.sections.push({ id: uid(), name: cat, days: null, items }); };
function pasteMenu(r) {
  dialog(tr('Ajouter plusieurs plats', 'Add several dishes'), (close) => {
    const ta = h('textarea', { rows: 9, placeholder: tr('Plats :\nEntrecôte frites - 19\nSaumon grillé - 21\nDesserts :\nTiramisu - 8', 'Mains:\nSteak and chips - 19\nGrilled salmon - 21\nDesserts:\nTiramisu - 8') }), info = h('p', { class: 'mute' }, tr('Un plat par ligne, le prix à la fin. Une ligne finissant par « : » crée une rubrique.', 'One dish per line, price at the end. A line ending with “:” creates a section.'));
    ta.oninput = () => { const s = parseMenu(ta.value); info.textContent = tr(`${s.reduce((t, x) => t + x.items.length, 0)} plat(s) dans ${s.length} rubrique(s)`, `${s.reduce((t, x) => t + x.items.length, 0)} dish(es) in ${s.length} section(s)`); };
    return [info, ta, h('button', { class: 'go wide', onclick: async () => {
      const s = parseMenu(ta.value); if (!s.length) return toast(tr('Colle au moins un plat', 'Paste at least one dish'));
      if (await inRest(r.id, (x) => s.forEach((n) => addTo(x, n.name, n.items)), tr('Plats ajoutés', 'Dishes added'))) close();
    } }, tr('Ajouter', 'Add'))];
  });
}
function addItem(r) {
  dialog(tr('Ajouter un article', 'Add an item'), (close) => {
    const c = h('input', { list: 'cats', value: r.sections[0]?.name || 'Plats' }), n = h('input', { autofocus: true }), p = h('input', { inputmode: 'decimal', placeholder: tr('Ex. 7,50', 'E.g. 7.50') });
    return [h('label', {}, tr("Nom de l'article", 'Item name'), n), h('div', { class: 'two' }, h('label', {}, tr('Prix (€)', 'Price (€)'), p), h('label', {}, tr('Rubrique', 'Section'), c)), h('datalist', { id: 'cats' }, r.sections.map((s) => h('option', { value: s.name }))),
      h('button', { class: 'go wide', onclick: async () => {
        if (!n.value.trim() || !c.value.trim()) return toast(tr('Indique une catégorie et un nom', 'Enter a category and a name'));
        if (await inRest(r.id, (x) => addTo(x, c.value.trim(), [{ id: uid(), name: n.value.trim(), desc: '', price: num(p.value), groups: [], out: false }]), tr('Article ajouté', 'Item added'))) close();
      } }, tr('Ajouter', 'Add')),
      h('button', { class: 'wide', onclick: () => { close(); pasteMenu(r); } }, tr('Coller une liste de plats', 'Paste a list of dishes'))];
  });
}
function editItem(r, item) {
  dialog(tr("Modifier l'article", 'Edit item'), (close) => {
    const n = h('input', { value: item.name }), d = h('input', { value: item.desc }), p = h('input', { value: item.price ? String(item.price).replace('.', ',') : '', inputmode: 'decimal' });
    const each = (x, fn) => x.sections.forEach((s) => { const i = s.items.findIndex((y) => y.id === item.id); if (i >= 0) fn(s.items, i); });
    return [h('label', {}, tr('Nom', 'Name'), n), h('label', {}, tr('Prix (€)', 'Price (€)'), p), h('label', {}, 'Description', d),
      h('button', { class: 'go wide', onclick: async () => { if (!n.value.trim()) return toast(tr('Indique un nom', 'Enter a name')); if (await inRest(r.id, (x) => each(x, (a, i) => Object.assign(a[i], { name: n.value.trim(), desc: d.value.trim(), price: num(p.value) })))) close(); } }, tr('Enregistrer', 'Save')),
      h('div', { class: 'menulist' },
      h('button', { onclick: async () => { if (await inRest(r.id, (x) => each(x, (a, i) => (a[i].hidden = !item.hidden)), item.hidden ? tr('Article affiché', 'Item shown') : tr('Article masqué', 'Item hidden'))) close(); } }, item.hidden ? tr('Afficher aux équipes', 'Show to teams') : tr('Masquer aux équipes', 'Hide from teams')),
      h('button', { class: 'danger', onclick: async () => { if (confirm(tr(`Supprimer « ${item.name} » ?`, `Delete “${item.name}”?`)) && await inRest(r.id, (x) => { each(x, (a, i) => a.splice(i, 1)); x.sections = x.sections.filter((s) => s.items.length); }, tr('Article supprimé', 'Item deleted'))) close(); } }, tr('Supprimer l’article', 'Delete the item')))];
  });
}
async function importCsv(r, file) {
  if (!file) return;
  const bytes = await file.arrayBuffer();
  let text; // Excel enregistre parfois en ANSI plutôt qu'en UTF-8
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { text = new TextDecoder('windows-1252').decode(bytes); }
  const res = Rep.importCatalog(structuredClone(r), text, uid);
  if (!res.count) return toast(tr('Aucun article lisible : il faut « catégorie;article;prix »', 'No readable items: expected “category;item;price”'));
  const bad = res.bad.length ? `\n${tr(`${res.bad.length} lignes illisibles ignorées :`, `${res.bad.length} unreadable lines skipped:`)}\n${res.bad.slice(0, 5).join('\n')}` : '';
  if (!confirm(tr(`${res.count} articles à importer dans ${r.name}.\n${res.hidden} articles actuels absents du fichier seront masqués.${bad}\n\nContinuer ?`, `${res.count} items to import into ${r.name}.\n${res.hidden} current items missing from the file will be hidden.${bad}\n\nContinue?`))) return;
  await inRest(r.id, (x) => Rep.importCatalog(x, text, uid), tr(`${res.count} articles importés`, `${res.count} items imported`));
}
async function upload(r, file) {
  if (!file) return;
  toast(tr('Envoi en cours…', 'Uploading…'));
  try {
    let blob = file;
    if (file.type !== 'application/pdf') {
      const img = await createImageBitmap(file).catch(() => { throw new Error(tr('Photo illisible : essaie une capture d’écran', 'Unreadable photo: try a screenshot')); });
      const k = Math.min(1, 2000 / Math.max(img.width, img.height)), c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8));
    }
    const p = await api('admin/photo', { method: 'POST', raw: blob, headers: { 'content-type': blob.type } });
    await inRest(r.id, (x) => x.photos.push(p), tr('Carte ajoutée', 'Menu added'));
  } catch (e) { toast(e.message); }
}
const itemsOf = (r) => r.sections.flatMap((s) => s.items);
function newRest() {
  dialog(tr('Nouveau restaurant', 'New restaurant'), (close) => {
    const n = h('input', {}), a = h('input', { placeholder: tr('Ex. 99 avenue des Ternes, 75017 Paris', 'E.g. 99 avenue des Ternes, 75017 Paris') });
    return [h('label', {}, tr('Nom du restaurant', 'Restaurant name'), n), h('label', {}, tr('Adresse du restaurant', 'Restaurant address'), a), h('button', { class: 'go wide', onclick: async () => {
      if (!n.value.trim()) return toast(tr('Indique un nom', 'Enter a name'));
      const id = uid();
      if (await change((c) => c.restaurants.push({ id, name: n.value.trim(), address: a.value.trim(), phone: '', photos: [], groups: [], sections: [] }), tr('Restaurant créé', 'Restaurant created'))) { restId = id; restSub = 'infos'; close(); render(); }
    } }, tr('Créer', 'Create'))];
  });
}
function restList() {
  return [h('div', { class: 'lockrow title' }, h('h1', {}, 'Restaurants'), h('div', { class: 'acts' }, h('button', { class: 'small', onclick: () => importFrom('resto') }, tr('Importer', 'Import')), h('button', { class: 'go small', onclick: newRest }, svg(I.plus), tr('Nouveau', 'New')))),
    S.restaurants.length ? h('div', { class: 'card list' }, S.restaurants.map((x) => {
      const items = itemsOf(x).filter((i) => !i.hidden), out = items.filter((i) => i.out).length;
      const used = S.meals.filter((m) => m.services.some((s) => s.restaurantId === x.id)).length;
      return h('button', { class: 'rrow', onclick: () => { restId = x.id; restSub = 'carte'; q = ''; render(); scrollTo(0, 0); } },
        h('span', { class: 'sum' }, h('b', {}, x.name), h('span', { class: x.address ? null : 'warntext' }, x.address || tr('Adresse à compléter', 'Address missing')),
          h('span', { class: 'chipsline' }, h('i', {}, X.count(items.length, ['plat', 'plats'], ['dish', 'dishes'])), out > 0 && h('i', { class: 'red' }, tr(`${out} indispo.`, `${out} unavail.`)), used > 0 && h('i', {}, X.count(used, ['repas', 'repas'], ['meal', 'meals'])))),
        h('span', { class: 'chev', 'aria-hidden': 'true' }));
    })) : empty(tr('Aucun restaurant', 'No restaurant'))];
}
let rfilter = 'all'; // Carte : tout, indisponibles, masqués
function restMenu(r) {
  const search = h('input', { type: 'search', value: q, placeholder: tr('Chercher un plat', 'Search a dish'), 'aria-label': tr('Chercher un plat', 'Search a dish'),
    oninput: (e) => { e.stopPropagation(); q = e.target.value; const pos = e.target.selectionStart; render(); const s = root.querySelector('.search input'); s?.focus(); s?.setSelectionRange(pos, pos); } });
  const all = itemsOf(r), nOut = all.filter((i) => i.out && !i.hidden).length, nHid = all.filter((i) => i.hidden).length;
  if ((rfilter === 'out' && !nOut) || (rfilter === 'hid' && !nHid)) rfilter = 'all';
  const k = q.trim().toLowerCase();
  const match = (i) => (!k || i.name.toLowerCase().includes(k)) && (rfilter === 'all' || (rfilter === 'out' ? i.out && !i.hidden : i.hidden));
  const filtering = !!k || rfilter !== 'all';
  const rupture = (i) => sw(!i.out, (on) => inRest(r.id, (x) => (X.findItem(x, i.id).out = !on), on ? tr('Disponible', 'Available') : tr('Indisponible', 'Unavailable')), (i.out ? tr('Rendre disponible ', 'Make available ') : tr('Rendre indisponible ', 'Make unavailable ')) + i.name);
  const secs = r.sections.map((s) => ({ s, items: s.items.filter(match) })).filter((x) => x.items.length);
  const groups = rfilter === 'hid' ? [] : r.groups.map((g) => ({ g, choices: g.choices.filter((c) => !c.none && (!k || c.name.toLowerCase().includes(k)) && (rfilter !== 'out' || c.out)) })).filter((x) => x.choices.length);
  const fold = (id, title, meta, kids) => h('details', { class: 'card fold rsec', open: filtering || openSecs.has(id), ontoggle: (e) => (e.target.open ? openSecs.add(id) : openSecs.delete(id)) },
    h('summary', {}, h('div', { class: 'sum' }, h('b', {}, title), meta)), kids);
  const meta = (n, out, extra) => h('span', { class: 'rmeta' }, h('span', {}, X.count(n, ['article', 'articles'], ['item', 'items'])), extra && h('span', {}, extra), out > 0 && h('span', { class: 'tag red' }, tr(`${out} indispo.`, `${out} unavail.`)));
  const chip = (id, label, n) => h('button', { class: 'chip', 'aria-pressed': String(rfilter === id), onclick: () => { rfilter = id; render(); } }, label, n != null && h('span', { class: 'cnt' }, String(n)));
  return [
    h('div', { class: 'rtools' }, h('div', { class: 'search' }, svg(I.search), search),
      h('button', { class: 'go addround', 'aria-label': tr('Ajouter un article', 'Add an item'), onclick: () => addItem(r) }, svg(I.plus))),
    (nOut || nHid) ? h('div', { class: 'chips rchips' }, chip('all', tr('Tout', 'All'), all.length - nHid), nOut > 0 && chip('out', tr('Indisponibles', 'Unavailable'), nOut), nHid > 0 && chip('hid', tr('Masqués', 'Hidden'), nHid)) : null,
    !secs.length && !groups.length && empty(filtering ? tr('Aucun plat', 'No dish') : tr('Carte vide', 'Empty menu'), null,
      !filtering && h('button', { class: 'go', onclick: () => pasteMenu(r) }, tr('Coller une liste de plats', 'Paste a list of dishes'))),
    secs.map(({ s, items }) => {
      const out = s.items.filter((i) => i.out && !i.hidden).length;
      const when = s.slot ? cap(X.slotName(s.slot)) : s.days ? tr('Certains jours', 'Some days') : '';
      return fold(s.id, s.name, meta(s.items.filter((i) => !i.hidden).length, out, [s.extra && tr('Boissons', 'Drinks'), when].filter(Boolean).join(' · ')),
        [!filtering && h('div', { class: 'seg mini', role: 'group', 'aria-label': tr('Type de rubrique', 'Section type') }, [[false, tr('Plats', 'Dishes')], [true, tr('Boissons', 'Drinks')]].map(([v, t]) => h('button', { 'aria-pressed': String(!!s.extra === v),
          onclick: () => !!s.extra !== v && inRest(r.id, (x) => { const y = x.sections.find((z) => z.id === s.id); y.extra = v; }, null) }, t))),
        items.map((i) => h('div', { class: 'item ritem' + (i.hidden ? ' off' : '') + (i.out ? ' isout' : '') },
          h('button', { class: 'nm', 'aria-label': tr('Modifier ', 'Edit ') + i.name, onclick: () => editItem(r, i) },
            h('span', { class: 'iname' }, i.name),
            (i.out || i.hidden) && h('span', { class: 'istate' }, i.hidden ? tr('Masqué', 'Hidden') : tr('Indisponible', 'Unavailable'))),
          h('span', { class: 'iprice' + (i.price ? '' : ' none') }, i.price ? X.euro(i.price) : '—'),
          rupture(i)))]);
    }),
    groups.map(({ g, choices }) => fold('g' + g.id, g.name, meta(choices.length, choices.filter((c) => c.out).length, tr('Options', 'Options')),
      choices.map((c) => h('div', { class: 'item ritem' + (c.out ? ' isout' : '') }, h('span', { class: 'nm' }, h('span', { class: 'iname' }, c.name), c.out && h('span', { class: 'istate' }, tr('Indisponible', 'Unavailable'))),
        sw(!c.out, (on) => inRest(r.id, (x) => (x.groups.find((y) => y.id === g.id).choices.find((y) => y.name === c.name).out = !on), null), c.name))))),
  ];
}
function restInfo(r) {
  const n = h('input', { value: r.name }), a = h('input', { value: r.address, placeholder: tr('Ex. 99 avenue des Ternes, 75017 Paris', 'E.g. 99 avenue des Ternes, 75017 Paris') }), file = h('input', { type: 'file', accept: 'image/*,application/pdf', oninput: (e) => e.stopPropagation(), onchange: (e) => upload(r, e.target.files[0]) });
  const csv = h('input', { type: 'file', accept: '.csv,text/csv', oninput: (e) => e.stopPropagation(), onchange: (e) => importCsv(r, e.target.files[0]) });
  return [
    h('form', { class: 'card', onsubmit: (e) => { e.preventDefault(); document.activeElement?.blur(); n.value.trim() ? inRest(r.id, (x) => Object.assign(x, { name: n.value.trim(), address: a.value.trim() })) : toast(tr('Indique un nom', 'Enter a name')); } },
      h('label', {}, tr('Nom du restaurant', 'Restaurant name'), n), h('label', {}, tr('Adresse', 'Address'), a),
      r.address && h('a', { class: 'btn wide', href: X.mapsUrl(r.name, r.address), target: '_blank', rel: 'noopener' }, svg(I.pin), tr('Vérifier sur Google Maps', 'Check on Google Maps')),
      h('button', { class: 'go savebar' }, tr('Enregistrer', 'Save'))),
    h('div', { class: 'card' }, h('h3', {}, tr('Photo ou PDF de la carte', 'Menu photo or PDF')),
      h('div', { class: 'thumbs' }, r.photos.map((p) => h('div', { class: 'thumb' }, h('a', { href: '/api/photo/' + p.id, target: '_blank' }, p.type === 'application/pdf' ? h('span', { class: 'pdf' }, 'PDF') : h('img', { src: '/api/photo/' + p.id, alt: tr('Carte', 'Menu') })),
        h('button', { class: 'link danger', onclick: () => inRest(r.id, (x) => (x.photos = x.photos.filter((y) => y.id !== p.id)), tr('Retirée', 'Removed')) }, tr('Retirer', 'Remove'))))),
      h('label', { class: 'btn wide file' }, svg(I.plus), tr('Ajouter une photo ou un PDF', 'Add a photo or PDF'), file)),
    h('div', { class: 'card' }, h('h3', {}, tr('Importer un catalogue (CSV)', 'Import a catalogue (CSV)')), h('p', { class: 'mute' }, tr('catégorie;article;prix', 'category;item;price')),
      h('label', { class: 'btn wide file' }, tr('Choisir un fichier CSV', 'Choose a CSV file'), csv)),
    h('button', { class: 'wide danger', onclick: () => S.meals.some((m) => m.services.some((s) => s.restaurantId === r.id)) ? toast(tr('Ce restaurant est prévu pour un repas : change-le d’abord', 'This restaurant is planned for a meal: change that first')) : confirm(`Supprimer « ${r.name} » ?`) && change((c) => (c.restaurants = c.restaurants.filter((x) => x.id !== r.id)), tr('Supprimé', 'Deleted')) }, tr('Supprimer le restaurant', 'Delete the restaurant'))];
}
function viewRest() {
  const r = R(restId);
  if (!r) return restList();
  return [h('div', { class: 'crumb' }, h('button', { class: 'link', onclick: () => { if (!leave()) return; restId = null; render(); scrollTo(0, 0); } }, svg(I.back), 'Restaurants')),
    h('h1', { class: 'rtitle' }, r.name),
    r.address ? h('a', { class: 'mline raddr', href: X.mapsUrl(r.name, r.address), target: '_blank', rel: 'noopener' }, svg(I.pin), h('span', {}, r.address))
      : h('button', { type: 'button', class: 'mline raddr warntext', onclick: () => { restSub = 'infos'; render(); } }, svg(I.pin), h('span', {}, tr('Adresse à compléter', 'Address missing'))),
    seg([['carte', `${tr('Carte', 'Menu')} · ${itemsOf(r).filter((i) => !i.hidden).length}`], ['infos', tr('Infos', 'Info')]], restSub, (v) => { if (!leave()) return; restSub = v; render(); }),
    restSub === 'infos' ? restInfo(r) : restMenu(r)];
}

// ---------- Onglet Équipes ----------
// QR code habillé : modules arrondis, repères aux couleurs Arkane, couverts au centre.
// Correction maximale (H) : le badge central masque des modules sans gêner la lecture.
function qrSvg(text) {
  const code = generate(text, { minCorrectionLevel: correction.H }), n = code.size, q = 1, ink = brandInk();
  const c = Math.ceil(n * 0.22) | 1, c0 = (n - c) / 2; // zone centrale réservée au badge
  const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!code.get(x, y) || finder(x, y) || (x >= c0 - 0.5 && x < c0 + c && y >= c0 - 0.5 && y < c0 + c)) continue;
    d += `M${x + q + 0.27} ${y + q + 0.05}h.46a.22 .22 0 0 1 .22 .22v.46a.22 .22 0 0 1-.22 .22h-.46a.22 .22 0 0 1-.22-.22v-.46a.22 .22 0 0 1 .22-.22z`; // arrondi limité : au-delà, certains lecteurs échouent
  }
  const eye = (x, y) => `<rect x="${x + q + 0.5}" y="${y + q + 0.5}" width="6" height="6" rx="1.9" fill="none" stroke="${ink}" stroke-width="1"/><rect x="${x + q + 2}" y="${y + q + 2}" width="3" height="3" rx=".9" fill="${ink}"/>`;
  const m = n / 2 + q, r = c / 2 + 0.2, s = (c * 0.62) / 24;
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" role="img" aria-label="QR code"><path fill="#0b1030" d="${d}"/>${eye(0, 0)}${eye(n - 7, 0)}${eye(0, n - 7)}`
    + `<rect x="${m - r}" y="${m - r}" width="${2 * r}" height="${2 * r}" rx="${r * 0.32}" fill="${ink}"/>`
    + `<path fill="#fff" transform="translate(${m - 12 * s} ${m - 12 * s}) scale(${s})" d="M7 2h1.6v6.2h1V2h1.6v6.2h1V2h1.6v7.4a3 3 0 0 1-2.4 2.9V22H9.6v-9.7A3 3 0 0 1 7 9.4V2Zm10.5 0c1.4 0 2.5 2.4 2.5 6v5h-2.2v9H16V2.3c.5-.2 1-.3 1.5-.3Z"/></svg>`;
  return t.content.firstChild;
}
function showQr(t) {
  let lock = null, open = true;
  const wake = async () => { try { if (open && !document.hidden) lock = await navigator.wakeLock?.request('screen'); if (!open) lock?.release(); } catch {} };
  const d = h('dialog', { class: 'qr', onclick: () => d.close(), onclose: () => { open = false; document.removeEventListener('visibilitychange', wake); try { lock?.release()?.catch(() => {}); } catch {} d.remove(); } },
    h('header', {}, logo()),
    h('div', { class: 'qcard' }, h('div', { class: 'code' }, qrSvg(linkOf(t))),
      h('div', { class: 'qname' }, h('span', {}, tr('Équipe', 'Team')), h('b', {}, t.name), S.event.name && h('small', {}, S.event.name))),
    h('p', { class: 'scan' }, tr('📷 Scanne pour commander les repas', '📷 Scan to order meals')),
    h('button', { class: 'qclose', 'aria-label': tr('Fermer', 'Close'), title: tr('Fermer', 'Close') }, svg(I.close)));
  document.body.append(d); d.showModal();
  document.addEventListener('visibilitychange', wake); wake();
}
// Prénom, nom, téléphone du chef d'équipe : saisis par lui à sa première visite, corrigeables ici.
function chefFields(c = {}) {
  const [code, num] = X.phoneSplit(c.phone);
  const f = { first: h('input', { value: c.first || '', maxlength: 40, autocomplete: 'off' }), last: h('input', { value: c.last || '', maxlength: 40, autocomplete: 'off' }),
    cc: h('select', { 'aria-label': tr('Indicatif', 'Country code') }, X.COUNTRIES.map(([k, fl]) => h('option', { value: k, selected: k === code }, `${fl} +${k}`))), tel: h('input', { type: 'tel', value: num, 'aria-label': tr('Numéro', 'Number') }) };
  return { el: [h('div', { class: 'two' }, h('label', {}, tr('Prénom', 'First name'), f.first), h('label', {}, tr('Nom', 'Last name'), f.last)), h('label', {}, tr('Téléphone', 'Phone'), h('div', { class: 'tel' }, f.cc, f.tel))],
    read: () => ({ first: f.first.value.trim(), last: f.last.value.trim(), phone: X.phoneJoin(f.cc.value, f.tel.value) }) };
}
// Envoyer le lien d'une équipe : feuille de partage du téléphone, sinon copie.
async function shareTeam(s) {
  const url = linkOf(s), text = tr(`Commande des repas · ${s.name}`, `Meal orders · ${s.name}`) + (S.event.name ? `\n${S.event.name}` : '');
  if (navigator.share) { try { await navigator.share({ title: s.name, text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  copy(url);
}
const initials = (t) => t.split(/[\s'’-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// Fiche d'une équipe : son lien d'abord, puis son chef, puis le reste.
function teamMenu(s) {
  dialog(s.name, (close) => {
    const c = chefFields(s.chef || {});
    const tel = s.chef && X.phoneIntl(s.chef.phone);
    const form = h('div', { class: 'cheffields', hidden: !!s.chef }, c.el,
      h('button', { class: 'go wide', onclick: () => {
        const v = { ...c.read(), lang: s.chef?.lang || 'fr' }; // la langue reste celle choisie par le chef
        if (!v.first || !v.last || !v.phone) return toast(tr('Prénom, nom et téléphone requis', 'First name, last name and phone required'));
        close(); change((x) => (x.services.find((y) => y.id === s.id).chef = v), tr('Chef enregistré', 'Team lead saved'));
      } }, tr('Enregistrer', 'Save')));
    const tile = (icon, label, fn, cls = '') => h('button', { type: 'button', class: 'tact ' + cls, onclick: fn }, svg(icon), h('span', {}, label));
    return [
      h('div', { class: 'tacts' },
        tile(I.share, tr('Envoyer', 'Send'), () => shareTeam(s), 'main'),
        tile(I.qr, 'QR code', () => { close(); showQr(s); }),
        tile(I.copy, tr('Copier', 'Copy'), () => copy(linkOf(s)))),
      h('p', { class: 'kicker shk' }, tr("Chef d'équipe", 'Team lead')),
      s.chef ? h('div', { class: 'chefcard' },
        h('span', { class: 'avatar' }, initials(`${s.chef.first} ${s.chef.last}`)),
        h('div', { class: 'sum' }, h('b', {}, `${s.chef.first} ${s.chef.last}`), h('span', {}, [X.phoneShow ? X.phoneShow(s.chef.phone) : s.chef.phone, s.chef.lang === 'en' ? '🇬🇧 English' : '🇫🇷 Français'].filter(Boolean).join(' · '))),
        tel && h('a', { class: 'btn ib round', href: 'tel:+' + tel, 'aria-label': tr('Appeler', 'Call') }, svg(ICONS.phone)),
        tel && h('a', { class: 'btn ib round wa', href: 'https://wa.me/' + tel, target: '_blank', 'aria-label': 'WhatsApp' }, svg(ICONS.whatsapp)))
        : h('p', { class: 'chefnone' }, tr('Lien pas encore ouvert', 'Link not opened yet')),
      s.chef && h('div', { class: 'rowbtns' },
        h('button', { type: 'button', class: 'small', onclick: (e) => { form.hidden = !form.hidden; e.currentTarget.setAttribute('aria-expanded', String(!form.hidden)); } }, svg(I.edit), tr('Modifier', 'Edit')),
        h('button', { type: 'button', class: 'small', onclick: () => { if (confirm(tr('Effacer le chef ? Il sera redemandé à la prochaine ouverture du lien.', 'Clear the team lead? They will be asked again next time the link is opened.'))) { close(); change((x) => (x.services.find((y) => y.id === s.id).chef = null), tr('Chef effacé', 'Team lead cleared')); } } }, tr('Effacer', 'Clear'))),
      form,
      h('div', { class: 'menulist' },
        h('button', { type: 'button', onclick: () => { const v = prompt(tr("Nom de l'équipe", 'Team name'), s.name)?.trim(); if (v) { close(); change((c) => (c.services.find((x) => x.id === s.id).name = v), tr('Équipe renommée', 'Team renamed')); } } }, tr('Renommer', 'Rename')),
        h('button', { type: 'button', onclick: () => { if (confirm(tr(`Créer un nouveau lien pour ${s.name} ? L'ancien lien et son QR code ne marcheront plus.`, `Create a new link for ${s.name}? The old link and its QR code will stop working.`))) { close(); run(() => eapi(`team/${s.id}/token`, { method: 'POST' }), tr('Nouveau lien créé', 'New link created')); } } }, tr('Nouveau lien', 'New link')),
        h('button', { type: 'button', class: 'danger', onclick: () => { if (confirm(tr(`Supprimer « ${s.name} » ? Son lien ne marchera plus et ses commandes ne seront plus comptées.`, `Delete “${s.name}”? Its link will stop working and its orders will no longer be counted.`))) { close(); change((c) => (c.services = c.services.filter((x) => x.id !== s.id)), tr('Équipe supprimée', 'Team deleted')); } } }, tr('Supprimer l’équipe', 'Delete the team')))];
  });
}
// Glisser-déposer d'une équipe par sa poignée : l'ordre sert partout (suivi, messages, exports).
function dragTeam(e) {
  if (busy || e.button > 0) return;
  e.preventDefault();
  const row = e.currentTarget.closest('.team2'), list = row.parentNode;
  const before = [...list.children].map((x) => x.dataset.id);
  let y0 = e.clientY;
  const pid = e.pointerId;
  row.classList.add('dragging'); document.body.classList.add('sorting');
  const move = (ev) => {
    if (ev.pointerId !== pid) return;
    ev.preventDefault();
    let dy = ev.clientY - y0;
    const prev = row.previousElementSibling, next = row.nextElementSibling;
    if (prev && dy < -prev.offsetHeight / 2) { list.insertBefore(row, prev); y0 -= prev.offsetHeight; dy += prev.offsetHeight; }
    else if (next && dy > next.offsetHeight / 2) { list.insertBefore(next, row); y0 += next.offsetHeight; dy -= next.offsetHeight; }
    row.style.transform = `translateY(${dy}px)`;
  };
  const end = (ev) => {
    if (ev.pointerId !== pid) return;
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    row.classList.remove('dragging'); document.body.classList.remove('sorting'); row.style.transform = '';
    const after = [...list.children].map((x) => x.dataset.id);
    if (after.join() !== before.join()) change((c) => c.services.sort((a, b) => after.indexOf(a.id) - after.indexOf(b.id)), null);
  };
  addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
function viewTeams() {
  const n = h('input', { placeholder: tr('Nom de la nouvelle équipe', 'New team name'), 'aria-label': tr("Nom de l'équipe", 'Team name'), oninput: (e) => e.stopPropagation() });
  return [h('div', { class: 'lockrow title' }, h('div', { class: 'sum' }, h('h1', {}, tr('Équipes', 'Teams')), h('span', { class: 'mute' }, X.count(S.services.length, ['équipe', 'équipes'], ['team', 'teams']))), h('button', { class: 'small', onclick: () => importFrom('equipes') }, tr('Importer', 'Import'))),
    h('form', { class: 'addrow', onsubmit: async (e) => {
      e.preventDefault();
      const v = n.value.trim(); if (!v) return;
      n.blur();
      await change((c) => c.services.push({ id: uid(), name: v }), tr('Équipe créée', 'Team created'));
    } }, n, h('button', { class: 'go', 'aria-label': tr('Ajouter', 'Add') }, svg(I.plus))),
    S.services.length ? h('div', { class: 'card list' }, S.services.map((s) => h('div', { class: 'team2', 'data-id': s.id },
      S.services.length > 1 && h('span', { class: 'grip', title: tr('Glisser pour changer l’ordre', 'Drag to reorder'), 'aria-hidden': 'true', onpointerdown: dragTeam }, svg(I.grip)),
      h('button', { type: 'button', class: 'topen', onclick: () => teamMenu(s) },
        h('span', { class: 'avatar' + (s.chef ? ' on' : '') }, initials(s.name)),
        h('span', { class: 'sum' }, h('b', {}, s.name), h('span', { class: 'chefmini' + (s.chef ? '' : ' warntext') }, s.chef ? `${s.chef.lang === 'en' ? '🇬🇧' : '🇫🇷'} ${s.chef.first} ${s.chef.last}` : tr('Lien pas encore ouvert', 'Link not opened yet')))),
      h('a', { class: 'ib send', href: `/e#admin=${EV}/${s.id}`, target: '_blank', rel: 'noopener', 'aria-label': tr('Ouvrir la page de ', 'Open the page of ') + s.name, title: tr('Ouvrir la page de ', 'Open the page of ') + s.name }, svg(I.external))))) : empty(tr('Aucune équipe', 'No teams'))];
}

// ---------- Onglet Exports ----------
const slug = () => (S.event.name || 'evenement').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);
// Bilan : page autonome ouverte dans un nouvel onglet (imprimable en PDF), créée dans le geste de l'utilisateur.
function openBilan() {
  const url = URL.createObjectURL(new Blob([Bil.bilanHtml(S, S.archives || [])], { type: 'text/html;charset=utf-8' }));
  if (!window.open(url, '_blank')) location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}
function viewExports() {
  const days = [...new Set(S.meals.map((m) => m.date))].sort();
  if (!days.length) return [h('h1', {}, 'Exports'), empty(tr('Aucun repas', 'No meals'))];
  if (!days.includes(day)) day = days.includes(today()) ? today() : days[0];
  const t = Rep.debrief(S, day);
  return [h('h1', {}, 'Exports'),
    h('div', { class: 'picker' }, h('div', { class: 'chips' }, days.map((d) => h('button', { class: 'chip', 'aria-pressed': String(d === day), onclick: () => { day = d; render(); } }, X.dayChip(d))))),
    h('div', { class: 'card' }, h('div', { class: 'lockrow' }, h('div', { class: 'sum' }, h('b', {}, tr('Debrief', 'Debrief')), h('span', {}, X.dayName(day))), h('button', { class: 'go small', onclick: () => copy(t) }, svg(I.copy), tr('Copier', 'Copy'))),
      h('pre', { id: 'debrief', class: 'txtbox' }, t)),
    h('div', { class: 'card' }, h('h3', {}, tr('Bilan du projet', 'Project report')),
      h('button', { class: 'go wide', onclick: openBilan }, svg(I.export), tr('Voir le bilan', 'See the report'))),
    h('div', { class: 'card' }, h('h3', {}, tr('Export final', 'Final export')),
      h('button', { class: 'wide', onclick: () => download(`repas-recap-${slug()}.csv`, Bil.recapCsv(S)) }, svg(I.export), tr('Récap par équipe (CSV)', 'Summary by team (CSV)')),
      h('button', { class: 'wide', onclick: () => download(`repas-detail-plats-${slug()}.csv`, Rep.fullCsv(S)) }, svg(I.export), tr('Détail des plats (CSV)', 'Dish detail (CSV)')))];
}

// ---------- Paramètres ----------
// Repas de chaque jour du projet : matin, midi, soir. Un jour sans repas reste dans le projet.
function daysCard() {
  const days = X.projectDays(S);
  const ready = () => !dirty || (toast(tr("Enregistre d'abord les paramètres", 'Save the settings first')), false);
  const blank = (d, slot) => ({ id: `${d}-${slot}`, date: d, slot, locked: false, teams: S.services.map((s) => s.id), assign: {}, services: [{ restaurantId: '', mode: '', pickup: '', time: '', deadline: '', info: '' }] });
  const has = (d, slot) => S.meals.some((m) => m.id === `${d}-${slot}`);
  const toggle = (d, slot) => {
    if (!ready()) return;
    const id = `${d}-${slot}`;
    if (!has(d, slot)) return change((c) => { c.meals.push(blank(d, slot)); c.meals.sort((x, y) => (x.id < y.id ? -1 : 1)); }, null);
    const n = Object.entries(S.orders).filter(([k, o]) => X.parseOrderId(k).mealId === id && o.lines.length).length;
    const m = S.meals.find((x) => x.id === id), set = m.services.some((s) => s.restaurantId);
    const warn = n ? '\n\n⚠️ ' + tr(`${X.count(n, ['commande', 'commandes'], [])} déjà passée${n > 1 ? 's' : ''} : elle${n > 1 ? 's' : ''} ne compter${n > 1 ? 'ont' : 'a'} plus dans les exports.`, `${X.count(n, [], ['order', 'orders'])} already placed: no longer counted in the exports.`) : '';
    if ((n || set) && !confirm(tr(`Retirer le repas ${X.dayName(d).toLowerCase()} ${slot} ?`, `Remove ${X.dayName(d)}, ${X.slotName(slot)}?`) + warn)) return;
    change((c) => (c.meals = c.meals.filter((x) => x.id !== id)), null);
  };
  const short = (d) => [X.wd(d), String(+d.slice(8))];
  return h('div', { class: 'card' }, h('h3', {}, tr('Repas', 'Meals')),
    h('div', { class: 'mealgrid', role: 'table' },
      h('div', { class: 'mgrow mghead', role: 'row' }, h('span', { role: 'columnheader' }), X.SLOTS.map((slot) => h('span', { role: 'columnheader' }, cap(X.slotName(slot))))),
      days.map((d) => h('div', { class: 'mgrow' + (d < todayStr() ? ' past' : ''), role: 'row' },
        h('span', { class: 'mgday', role: 'rowheader' }, h('small', {}, short(d)[0]), h('b', {}, short(d)[1])),
        X.SLOTS.map((slot) => h('button', { type: 'button', class: 'mgcell', role: 'cell', 'aria-pressed': String(has(d, slot)),
          'aria-label': `${X.dayName(d)}, ${X.slotName(slot)}`, onclick: () => toggle(d, slot) }, svg(I.check)))))));
}
// Rôle du contact : choisi dans la liste (traduit sur les pages en anglais) ou écrit à la main avec « Autre ».
const MARS = '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="14" r="5.5"/><path d="M14 10l6-6M15 4h5v5"/></g>';
const VENUS = '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V22M8.5 18.5h7"/></g>';
function rolePick(c) {
  // La liste va par paires : masculin puis féminin. Le choix du genre bascule de l'un à l'autre.
  const pairs = X.ROLES.filter((_, i) => i % 2 === 0).map((m, k) => [m, X.ROLES[2 * k + 1]]);
  const id0 = X.roleEntry(c)?.[0] || '';
  let fem = pairs.some(([, f]) => f[0] === id0);
  const cur = pairs.find((p) => p.some((r) => r[0] === id0))?.[0][0] || (c.role ? 'autre' : '');
  const other = h('input', { value: cur === 'autre' ? c.role : '', placeholder: tr('Intitulé du rôle', 'Role title'), hidden: cur !== 'autre', 'aria-label': tr('Autre rôle', 'Other role') });
  const opt = (m, f) => tr((fem ? f : m)[1], m[2]);
  const sel = h('select', { onchange: () => { other.hidden = sel.value !== 'autre'; if (!other.hidden) other.focus(); } },
    h('option', { value: '' }, tr('Aucun', 'None')), pairs.map(([m, f]) => h('option', { value: m[0], selected: m[0] === cur }, opt(m, f))), h('option', { value: 'autre', selected: cur === 'autre' }, tr('Autre…', 'Other…')));
  const gbtn = (v, sign, name) => h('button', { type: 'button', 'aria-pressed': String(fem === v), 'aria-label': name, title: name, onclick: (e) => {
    e.preventDefault(); if (fem === v) return; fem = v;
    gender.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === (fem ? 1 : 0))));
    pairs.forEach(([m, f], i) => { sel.options[i + 1].textContent = opt(m, f); });
    markDirty();
  } }, sign);
  const gender = h('span', { class: 'seg gender', role: 'group', 'aria-label': tr('Genre', 'Gender') }, gbtn(false, svg(MARS), tr('Masculin', 'Masculine')), gbtn(true, svg(VENUS), tr('Féminin', 'Feminine')));
  return { el: h('div', { class: 'rolef' }, h('span', {}, tr('Rôle', 'Role')), h('div', { class: 'rolerow' }, sel, gender), other),
    read: () => { if (sel.value === 'autre') return { roleId: '', role: other.value.trim() };
      const p = pairs.find(([m]) => m[0] === sel.value), r = p ? p[fem ? 1 : 0] : null;
      return { roleId: r?.[0] || '', role: r?.[1] || '' }; } };
}
// Tournage : feuille de service et de route font foi. Le lieu devient la base de la prod, facultative.
const placeLabel = (kind) => X.familyOf({ kind: kind || 'evenement' }) === 'tournage'
  ? [tr('Base (facultatif)', 'Base (optional)'), tr('Adresse de la base (livraisons)', 'Base address (deliveries)')]
  : [tr('Lieu', 'Venue'), tr('Adresse du lieu (livraisons)', 'Venue address (deliveries)')];
function viewSettings() {
  const f = {}, field = (k, text, v, p = {}) => h('label', {}, text, (f[k] = h('input', { value: v, ...p })));
  const form = h('form', { onsubmit: (e) => {
    e.preventDefault();
    if (!f.prod.value.trim()) return toast(tr('Indique le nom de la production', 'Enter the production name'));
    if (!f.cfirst.value.trim() || !f.clast.value.trim()) return toast(tr('Indique le prénom et le nom du contact', 'Enter the contact’s first and last name'));
    if (!X.phoneIntl(f.phone.value)) return toast(tr('Numéro de téléphone illisible', 'Unreadable phone number'));
    document.activeElement?.blur();
    if (f.brand.color && !BRAND_COLOR_PAUSED) remember(f.brand.color);
    const start = f.start.value, end = f.end.value;
    if (!start || !end) return toast(tr('Indique les dates du projet', 'Enter the project dates'));
    if (end < start) return toast(tr('Le dernier jour est avant le premier', 'The last day is before the first one'));
    const ev = { prod: f.prod.value.trim(), logo: f.brand.logo, logoInv: f.brand.logoInv, color: f.brand.color, name: f.name.value, start, end, place: f.place.value, address: f.address.value, lang: f.elang.value, kind: f.kind.value };
    const ct = { first: f.cfirst.value, last: f.clast.value, nick: f.cnick.value, ...f.role.read(), phone: f.phone.value };
    const save = () => change((c) => { c.event = ev; c.contact = ct; c.meals = c.meals.filter((m) => m.date >= start && m.date <= end); });
    const os = S.event.start, oe = S.event.end, days = (a, z) => Math.round((Date.parse(z + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
    // Mêmes durées, autres dates : tout le projet se décale, repas et commandes compris.
    const by = os && oe && start !== os && days(start, end) === days(os, oe) && S.meals.length ? days(os, start) : 0;
    if (by) {
      if (!confirm(tr(`Décaler les repas et les commandes de ${by > 0 ? '+' : '−'}${X.count(Math.abs(by), ['jour', 'jours'], [])} ?`, `Shift the meals and orders by ${by > 0 ? '+' : '−'}${X.count(Math.abs(by), [], ['day', 'days'])}?`))) return;
      return run(() => eapi('move', { method: 'POST', body: { rev: S.rev, by } })).then((ok) => ok && save());
    }
    const out = S.meals.filter((m) => m.date < start || m.date > end);
    if (out.length) {
      const n = Object.entries(S.orders).filter(([k, o]) => out.some((m) => m.id === X.parseOrderId(k).mealId) && o.lines.length).length;
      if (!confirm(tr(`${X.count(out.length, ['repas sort', 'repas sortent'], [])} des dates : ${out.length > 1 ? 'ils seront retirés' : 'il sera retiré'}.`, `${X.count(out.length, [], ['meal falls', 'meals fall'])} outside the dates and will be removed.`)
        + (n ? '\n\n⚠️ ' + tr(`${X.count(n, ['commande', 'commandes'], [])} déjà passée${n > 1 ? 's' : ''}.`, `${X.count(n, [], ['order', 'orders'])} already placed.`) : ''))) return;
    }
    save();
  } },
  productionCard(f, field), h('div', { class: 'card' }, h('h3', {}, tr('Projet', 'Project')), h('label', {}, tr('Type de projet', 'Project type'), (f.kind = kindSelect(S.event.kind || 'evenement'))), field('name', tr("Nom du projet", 'Project name'), S.event.name),
    h('div', { class: 'two' }, field('start', tr('Premier jour', 'First day'), S.event.start || '', { type: 'date', required: true }), field('end', tr('Dernier jour', 'Last day'), S.event.end || '', { type: 'date', required: true })),
    field('place', (f.placeL = h('span', {}, placeLabel(S.event.kind)[0])), S.event.place), field('address', (f.addrL = h('span', {}, placeLabel(S.event.kind)[1])), S.event.address),
    h('label', {}, tr('Langue du projet', 'Project language'), (f.elang = h('select', {}, LANGS.map(([l, flag, n]) => h('option', { value: l, selected: l === (S.event.lang || 'fr') }, flag + ' ' + n)))))),
  h('div', { class: 'card' }, h('h3', {}, tr('Contact pour les équipes', 'Contact for the teams')),
    h('div', { class: 'two' }, field('cfirst', tr('Prénom', 'First name'), S.contact.first || ''), field('clast', tr('Nom', 'Last name'), S.contact.last || '')),
    (f.role = rolePick(S.contact)).el,
    h('div', { class: 'two' }, field('cnick', tr('Surnom (facultatif)', 'Nickname (optional)'), S.contact.nick || '', { placeholder: 'Joe' }), field('phone', tr('Téléphone', 'Phone'), S.contact.phone, { type: 'tel', placeholder: '06 12 34 56 78' }))),
  h('button', { class: 'go savebar' }, tr('Enregistrer', 'Save')));
  f.kind.addEventListener('change', () => { [f.placeL.textContent, f.addrL.textContent] = placeLabel(f.kind.value); });
  const title = h('h1', {}, tr('Paramètres', 'Settings'));
  if (!setupDone()) return [title, form, daysCard()];
  return [title, form, daysCard(), backupCard(), closeCard()];
}
// ---------- Production : nom, logo, couleur dominante ----------
// Couleurs franches d'une image (ni gris, ni presque blanc ou noir), les plus présentes d'abord.
async function logoColors(src) {
  try {
    const img = await createImageBitmap(await (await fetch(src)).blob()), k = 64 / Math.max(img.width, img.height);
    const c = h('canvas', { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) }), g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data, bins = new Map();
    let lsum = 0, ln = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 200) continue;
      const p = [px[i], px[i + 1], px[i + 2]], [hh, s, l] = hsl(p);
      lsum += l; ln++;
      if (s < 0.3 || l < 0.12 || l > 0.88) continue;
      const k2 = Math.round(hh / 15) % 24, b = bins.get(k2) || { n: 0, sum: [0, 0, 0] };
      b.n++; p.forEach((v, j) => (b.sum[j] += v)); bins.set(k2, b);
    }
    const out = [];
    for (const [k2, b] of [...bins].sort((a, z) => z[1].n - a[1].n)) {
      if (b.n < 6 || out.some((o) => Math.min(Math.abs(o.k - k2), 24 - Math.abs(o.k - k2)) < 2)) continue;
      out.push({ k: k2, color: hex(b.sum.map((v) => v / b.n)) });
      if (out.length === 3) break;
    }
    const colors = out.map((o) => o.color);
    colors.dark = ln > 0 && lsum / ln < 0.32; // logo foncé : illisible sur fond sombre sans passer en blanc
    return colors;
  } catch { return []; }
}
// Les 5 dernières couleurs choisies sur cet appareil, la plus récente d'abord.
const recentColors = () => (Array.isArray(ls.get('recentColors')) ? ls.get('recentColors') : []).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 5);
const remember = (c) => ls.set('recentColors', [c.toLowerCase(), ...recentColors().filter((x) => x.toLowerCase() !== c.toLowerCase())].slice(0, 5));
function productionCard(f, field) {
  const st = (f.brand = { logo: S.event.logo || '', logoInv: !!S.event.logoInv, color: S.event.color || (isArkane(S.event.prod) ? ARKANE : CREWBASE) });
  const box = h('div', { class: 'card prodcard' });
  let found = null;
  const draw = () => {
    // Sans logo envoyé : celui d'Arkane pour Arkane, rien pour une autre production.
    const arkane = isArkane(f.prod ? f.prod.value : S.event.prod);
    const src = st.logo ? '/api/photo/' + st.logo : arkane ? '/logo_arkane_media.webp' : '';
    if (found === null) { found = []; if (src && !BRAND_COLOR_PAUSED) logoColors(src).then((x) => { found = x; draw(); }); }
    const pick = (c) => { st.color = c; remember(c); markDirty(); draw(); };
    // Pendant qu'on glisse dans le sélecteur : aperçu seulement, sans redessiner (le sélecteur du téléphone resterait sinon fermé).
    const live = (c) => {
      st.color = c; markDirty();
      const p = box.querySelector('.bprev'); if (p) p.style.cssText = Object.entries(brandVars(c, false)).map(([k, v]) => `${k}:${v}`).join(';');
      box.querySelectorAll('.sw:not(.custom)').forEach((b) => b.setAttribute('aria-pressed', 'false'));
      const cu = box.querySelector('.sw.custom'); if (cu) { cu.style.background = c; cu.setAttribute('aria-pressed', 'true'); }
    };
    const near = (a, b) => { const x = rgb(a), y = rgb(b); return x.reduce((t, v, i) => t + Math.abs(v - y[i]), 0) < 40; };
    // Pastilles : couleurs du logo (s'il y en a un), puis les 5 dernières choisies sur cet appareil, et la couleur actuelle.
    const chips = [...(src ? found : []), ...recentColors(), st.color].reduce((l, c) => (l.some((x) => near(x, c)) ? l : [...l, c]), []);
    const fileIn = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onchange: async (e) => {
      const file = e.target.files[0]; if (!file) return;
      toast(tr('Envoi du logo…', 'Uploading the logo…'));
      try {
        const img = await createImageBitmap(file).catch(() => { throw new Error(tr('Image illisible : essaie un PNG ou un JPG', 'Unreadable image: try a PNG or a JPG')); });
        const k = Math.min(1, 800 / Math.max(img.width, img.height)), c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
        const p = await api('admin/photo', { method: 'POST', raw: blob, headers: { 'content-type': 'image/png' } });
        const cols = await logoColors('/api/photo/' + p.id);
        st.logo = p.id; st.logoInv = !!cols.dark; found = cols; if (cols[0]) st.color = cols[0];
        markDirty(); draw();
        toast(tr('Logo prêt : enregistre', 'Logo ready: save'));
      } catch (x) { toast(x.message); }
    } });
    const vars = brandVars(st.color, false);
    box.replaceChildren(h('h3', {}, 'Production'), field('prod', tr('Nom de la production', 'Production name'), f.prod?.value ?? (S.event.prod || ''), { placeholder: tr('Ex. Films du Nord', 'E.g. Northern Films'), required: true, onchange: () => { if (!st.logo) { found = null; draw(); } } }),
      h('div', { class: 'lab' }, 'Logo'),
      h('div', { class: 'logorow' }, h('div', { class: 'logobox' + (src ? '' : ' none') }, src ? h('img', { src, alt: 'Logo' }) : tr('Aucun logo', 'No logo')),
        h('div', { class: 'logobtns' }, h('button', { type: 'button', onclick: () => fileIn.click() }, src ? tr('Changer le logo', 'Change the logo') : tr('Ajouter le logo', 'Add the logo')),
          st.logo && h('button', { type: 'button', class: 'link', onclick: () => { st.logo = ''; st.color = arkane ? ARKANE : CREWBASE; found = null; markDirty(); draw(); } }, arkane ? tr('Revenir au logo Arkane', 'Back to the Arkane logo') : tr('Retirer le logo', 'Remove the logo'))), fileIn),
      ...(BRAND_COLOR_PAUSED ? [] : [h('div', { class: 'lab' }, tr('Couleur dominante', 'Main colour')),
      h('div', { class: 'swatches' }, chips.map((c) => h('button', { type: 'button', class: 'sw', style: `background:${c}`, 'aria-pressed': String(c.toLowerCase() === st.color.toLowerCase() || (near(c, st.color) && !chips.some((x) => x.toLowerCase() === st.color.toLowerCase()))), 'aria-label': tr('Couleur ', 'Colour ') + c, title: c === ARKANE ? tr('Bleu Arkane', 'Arkane blue') : c, onclick: () => pick(c) })),
        h('label', { class: 'sw custom', title: tr('Autre couleur', 'Other colour') }, '+', h('input', { type: 'color', value: st.color, oninput: (e) => live(e.target.value), onchange: (e) => live(e.target.value) }))),
      !found.length && st.logo ? h('p', { class: 'mute small' }, tr('Aucune couleur franche trouvée dans le logo : choisis-en une avec +.', 'No strong colour found in the logo: pick one with +.')) : '',
      h('div', { class: 'bprev', style: Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';') },
        h('div', { class: 'bhero' }, h('small', {}, tr('Aperçu', 'Preview')), h('b', {}, tr('Jeudi, midi', 'Thursday, lunch')), h('span', { class: 'bcta' }, tr('Commander', 'Order'))),
        h('span', { class: 'bbtn' }, tr('Valider', 'Confirm')))]));
    const keep = f.prod?.value; f.prod = box.querySelector('input'); if (keep != null) f.prod.value = keep;
  };
  draw();
  return box;
}
// Fin du projet : efface les données personnelles, garde le reste pour les archives.
function closeCard() {
  const fmt = (t) => fmtDate(t, { day: 'numeric', month: 'long', year: 'numeric' });
  if (S.closed) return h('div', { class: 'card' }, h('h3', {}, tr('Projet terminé', 'Project over')),
    h('p', { class: 'mute' }, tr(`Clôturé le ${fmt(S.closed)}. Les noms, téléphones et remarques ont été effacés ; les liens des équipes indiquent que c’est terminé. Les repas, quantités et montants restent pour les archives.`, `Closed on ${fmt(S.closed)}. Names, phone numbers and notes have been erased; the team links say it is over. Meals, quantities and amounts are kept for the records.`)),
    h('button', { type: 'button', class: 'wide', onclick: () => confirm(tr('Rouvrir le projet ? Les équipes pourront de nouveau commander et chaque chef devra remplir sa fiche.', 'Reopen the project? Teams will be able to order again and each team lead will have to fill in their details.')) && run(() => eapi('reopen', { method: 'POST' }), tr('Projet rouvert', 'Project reopened')) }, tr('Rouvrir le projet', 'Reopen the project')));
  const last = S.meals.map((m) => m.date).sort().at(-1), auto = last && new Date(Date.parse(last + 'T12:00:00Z') + 8 * 86400000);
  return h('div', { class: 'card' }, h('h3', {}, tr('Fin du projet', 'End of the project')),
    h('p', { class: 'mute' }, tr(`Clôturer efface les noms et téléphones des chefs, le contact ci-dessus et les remarques des commandes. Les repas, quantités et montants sont gardés.${auto ? ` Sans action de ta part, c’est fait automatiquement le ${fmt(auto)}.` : ''}`, `Closing erases the team leads’ names and phone numbers, the contact above and the order notes. Meals, quantities and amounts are kept.${auto ? ` If you do nothing, it happens automatically on ${fmt(auto)}.` : ''}`)),
    h('button', { type: 'button', class: 'wide danger', onclick: () => {
      if (!confirm(tr('Clôturer le projet ?\n\nLes données personnelles seront effacées définitivement et les équipes ne pourront plus commander.', 'Close the project?\n\nPersonal data will be permanently erased and teams will no longer be able to order.'))) return;
      if (!confirm(tr('Dernière confirmation : as-tu téléchargé une sauvegarde si tu en as besoin ?', 'Last confirmation: have you downloaded a backup if you need one?'))) return;
      run(() => eapi('close', { method: 'POST', body: { summary: Bil.summary(S) } }), tr('Projet clôturé', 'Project closed'));
    } }, tr('Clôturer le projet', 'Close the project')));
}
// Sauvegarde complète (réglages, équipes, liens, commandes, photos) dans un fichier, et restauration.
// Les photos sont chargées à l'avance : le téléchargement part ainsi dans le geste de l'utilisateur
// (sur iPhone, Safari ignore un téléchargement lancé après une attente réseau).
const photoCache = new Map();
const photoIds = () => [S.event.logo, ...S.restaurants.flatMap((r) => (r.photos || []).map((p) => p.id))].filter(Boolean);
async function loadPhotos() {
  for (const id of photoIds()) {
    if (photoCache.has(id)) continue;
    photoCache.set(id, null);
    try {
      const r = await fetch('/api/photo/' + id); if (!r.ok) throw 0;
      const b = new Uint8Array(await r.arrayBuffer()); let bin = '';
      for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
      photoCache.set(id, { type: r.headers.get('content-type'), data: btoa(bin) });
    } catch { photoCache.delete(id); }
  }
}
function backupCard() {
  loadPhotos();
  const save = () => {
    try {
      const t = new Date(), p = (n) => String(n).padStart(2, '0'), photos = {};
      for (const id of photoIds()) if (photoCache.get(id)) photos[id] = photoCache.get(id);
      const missing = photoIds().length - Object.keys(photos).length;
      download(`crewbase-catering-${slug()}-${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}-${p(t.getHours())}h${p(t.getMinutes())}.json`,
        JSON.stringify({ app: 'crewbase-catering', savedAt: t.toISOString(), state: S, photos }), 'application/json');
      if (missing) toast(tr(`${missing} photo(s) pas encore chargée(s) : refais une sauvegarde dans un instant pour les inclure`, `${missing} photo(s) not loaded yet: make another backup in a moment to include them`));
    } catch (e) { toast(e.message); }
  };
  const restore = async (file) => {
    let d;
    try { d = JSON.parse(await file.text()); } catch { return toast(tr('Ce fichier n’est pas une sauvegarde.', 'This file is not a backup.')); }
    const s = d?.state;
    if (!s?.meals || !s.orders) return toast(tr('Ce fichier n’est pas une sauvegarde.', 'This file is not a backup.'));
    const when = d.savedAt ? fmtDate(d.savedAt, { dateStyle: 'long', timeStyle: 'short' }) : tr('date inconnue', 'unknown date');
    const what = `${s.event?.name || tr('Projet', 'Project')}\n${X.count(s.services.length, ['équipe', 'équipes'], ['team', 'teams'])} · ${X.count(Object.keys(s.orders).length, ['commande', 'commandes'], ['order', 'orders'])}${s.closed ? tr(' · projet clôturé', ' · project closed') : ''}`;
    if (!confirm(tr(`Restaurer la sauvegarde du ${when} ?\n\n${what}\n\nTout ce qui est actuellement dans l’app sera remplacé : réglages, équipes, liens et commandes.`, `Restore the backup from ${when}?\n\n${what}\n\nEverything currently in the app will be replaced: settings, teams, links and orders.`))) return;
    if (!confirm(tr('Dernière confirmation : remplacer les données actuelles par cette sauvegarde ?', 'Last confirmation: replace the current data with this backup?'))) return;
    run(() => eapi('restore', { method: 'POST', body: d }), tr('Sauvegarde restaurée', 'Backup restored'));
  };
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); } });
  return h('div', { class: 'card' }, h('h3', {}, tr('Sauvegarde', 'Backup')),
    h('p', { class: 'mute' }, tr('Tout le projet dans un fichier : réglages, équipes, liens, commandes et photos. Garde-le en lieu sûr, il contient les liens secrets et les numéros des chefs.', 'The whole project in one file: settings, teams, links, orders and photos. Keep it somewhere safe: it contains the secret links and the team leads’ numbers.')),
    h('button', { type: 'button', class: 'wide', onclick: save }, svg(I.export), tr('Télécharger la sauvegarde', 'Download the backup')),
    input, h('button', { type: 'button', class: 'wide', onclick: () => input.click() }, tr('Restaurer une sauvegarde…', 'Restore a backup…')));
}

// ---------- Accueil : les projets ----------
// EV : projet ouvert (gardé sur l'appareil). Sans projet ouvert, la console montre la liste.
let EV = ls.get('adminEvent') || null, events = null;
const eapi = (path, o) => api(`admin/e/${encodeURIComponent(EV)}/${path}`, o);
const todayStr = () => new Date().toLocaleDateString('sv', { timeZone: 'Europe/Paris' });
async function openEvent(id) {
  EV = id; ls.set('adminEvent', id);
  tool = ''; ls.set('adminTool', ''); tab = 'repas'; rtab = 'courses'; sub = null; mealId = undefined; restId = null; openRow = null; day = null; q = '';
  S = await eapi('state');
  render(); scrollTo(0, 0);
}
async function goHome() {
  if (!leave()) return;
  S = null; EV = null; ls.set('adminEvent', null);
  events = await api('admin/events');
  renderHome(); scrollTo(0, 0);
}
const evDates = (e) => X.spanText(e.first, e.last);
function evStatus(e) {
  const t = todayStr();
  if (e.closed) return [tr('Clôturé', 'Closed'), 'off'];
  if (e.last && e.last < t) return [tr('Terminé', 'Finished'), ''];
  if (e.first && e.first <= t) return [tr('En cours', 'Ongoing'), 'green'];
  return [tr('À venir', 'Upcoming'), ''];
}
function newEvent(from = '') {
  dialog(from ? tr('Dupliquer le projet', 'Duplicate the project') : tr('Nouveau projet', 'New project'), (close) => {
    const src = events.find((e) => e.id === from);
    const name = h('input', { maxlength: 200, value: src ? src.name : '' });
    const d1 = h('input', { type: 'date', required: true }), d2 = h('input', { type: 'date' });
    d1.onchange = () => { if (!d2.value || d2.value < d1.value) d2.value = d1.value; };
    const pick = { matin: false, midi: true, soir: false }, st = { lang: src?.lang || X.getLang() };
    const kind = kindSelect(src?.kind || '', true);
    const pb = (slot) => h('button', { type: 'button', class: 'slotbtn', 'aria-pressed': String(pick[slot]), onclick: (e) => { pick[slot] = !pick[slot]; e.currentTarget.setAttribute('aria-pressed', String(pick[slot])); } }, cap(X.slotName(slot)));
    const langs = h('div', { class: 'seg', role: 'group', 'aria-label': tr('Langue du projet', 'Project language') });
    const drawLangs = () => langs.replaceChildren(...LANGS.map(([l, flag, n]) => h('button', { type: 'button', 'aria-pressed': String(st.lang === l), onclick: () => { st.lang = l; drawLangs(); } }, flag + ' ' + n)));
    drawLangs();
    const base = h('select', {}, h('option', { value: '' }, tr('Rien : partir de zéro', 'Nothing: start from scratch')),
      events.map((e) => h('option', { value: e.id, selected: e.id === from }, [e.name || tr('Sans nom', 'Untitled'), evDates(e)].filter(Boolean).join(' · '))));
    return [h('label', {}, tr('Type de projet', 'Project type'), kind), h('label', {}, tr('Nom du projet', 'Project name'), name),
      h('div', { class: 'lab' }, tr('Langue du projet', 'Project language')), langs,
      h('div', { class: 'two' }, h('label', {}, tr('Premier jour', 'First day'), d1), h('label', {}, tr('Dernier jour', 'Last day'), d2)),
      h('div', { class: 'lab' }, tr('Repas de chaque jour', 'Meals each day')), h('div', { class: 'kind' }, X.SLOTS.map(pb)),
      h('label', {}, tr('Reprendre d’un autre projet', 'Copy from another project'), base),
      h('button', { class: 'go wide', onclick: async (e) => {
        const first = d1.value, last = d2.value || d1.value, slots = X.SLOTS.filter((s) => pick[s]);
        if (!kind.value) return toast(tr('Choisis le type de projet', 'Choose the project type'));
        if (!name.value.trim()) return toast(tr('Indique le nom du projet', 'Enter the project name'));
        if (!first) return toast(tr('Choisis le premier jour', 'Choose the first day'));
        if (last < first) return toast(tr('Le dernier jour est avant le premier', 'The last day is before the first one'));
        const days = [];
        for (let t = Date.parse(first + 'T12:00:00Z'); t <= Date.parse(last + 'T12:00:00Z') && days.length < 367; t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
        e.currentTarget.disabled = true;
        try {
          const { id } = await api('admin/events', { method: 'POST', body: { name: name.value.trim(), kind: kind.value, lang: st.lang, days, slots, from: base.value } });
          close(); await openEvent(id); openTool('params');
          toast(tr('Projet créé', 'Project created'));
        } catch (x) { toast(x.message); e.currentTarget.disabled = false; }
      } }, from ? tr('Créer la copie', 'Create the copy') : tr('Créer le projet', 'Create the project'))];
  });
}
function eventMenu(e) {
  dialog(e.name || tr('Sans nom', 'Untitled'), (close) => [
    evDates(e) && h('p', { class: 'mline' }, svg(I.events), h('span', {}, evDates(e))),
    h('button', { class: 'go wide', onclick: () => { close(); openEvent(e.id); } }, tr('Ouvrir', 'Open')),
    h('div', { class: 'menulist' },
    h('button', { onclick: () => { close(); newEvent(e.id); } }, tr('Dupliquer', 'Duplicate')),
    h('button', { class: 'danger', onclick: async () => {
      if (!confirm(tr(`Supprimer « ${e.name} » ?\n\nSes réglages, ses ${e.teams} équipes, leurs liens et ses ${e.orders} commandes seront effacés définitivement.`, `Delete “${e.name}”?\n\nIts settings, its ${e.teams} teams, their links and its ${e.orders} orders will be permanently erased.`))) return;
      if (!confirm(tr('Dernière confirmation : supprimer définitivement ? Pense à télécharger une sauvegarde avant si tu en as besoin.', 'Last confirmation: delete permanently? Download a backup first if you need one.'))) return;
      try { events = await api(`admin/e/${encodeURIComponent(e.id)}`, { method: 'DELETE' }); close(); toast(tr('Projet supprimé', 'Project deleted')); renderHome(); }
      catch (x) { toast(x.message); }
    } }, tr('Supprimer le projet', 'Delete the project')))]);
}
// Logo de la production du projet (sans logo envoyé : celui d'Arkane, comme sur les pages du projet).
// Autre production sans logo : ses initiales.
const evLogo = (e) => !e.prod?.trim() ? h('span', { class: 'evlogo initials', 'aria-hidden': 'true' }, '?') : e.logo || isArkane(e.prod)
  ? h('img', { class: 'evlogo' + (!e.logo || e.logoInv ? ' inv' : ''), src: e.logo ? '/api/photo/' + e.logo : '/logo_arkane_media.webp', alt: e.prod || 'Arkane Média', loading: 'lazy' })
  : h('span', { class: 'evlogo initials', 'aria-hidden': 'true' }, e.prod.trim().split(/\s+/).filter((w) => /^\p{Lu}/u.test(w) || w.length > 3).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || e.prod.trim()[0].toUpperCase());
// Statut d'un projet de la liste : pastille comme sur l'accueil du projet.
function evState(e) {
  const t = todayStr();
  if (e.closed) return [tr('Clôturé', 'Closed'), 'off'];
  if (!e.first) return [tr('Sans date', 'No dates'), 'off'];
  if (e.last < t) return [tr('Terminé', 'Finished'), 'off'];
  if (e.first <= t) return [tr('En cours', 'Ongoing'), 'live'];
  const n = Math.round((Date.parse(e.first + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 864e5);
  return [n === 1 ? tr('Demain', 'Tomorrow') : tr(`Dans ${n} jours`, `In ${n} days`), 'soon'];
}
const evMore = (e) => h('button', { type: 'button', class: 'ib ghost evmore', 'aria-label': tr('Actions pour ', 'Actions for ') + (e.name || ''), onclick: (x) => { x.stopPropagation(); eventMenu(e); } }, svg(I.more));
// Projet mis en avant : en cours, ou le prochain.
function evFeature(e) {
  const [t, c] = evState(e);
  return h('div', { class: 'evfeat', role: 'button', tabindex: 0, onclick: () => openEvent(e.id), onkeydown: (x) => x.key === 'Enter' && openEvent(e.id) },
    h('div', { class: 'evtop' }, h('span', { class: 'pill ' + c }, h('i'), t), evMore(e)),
    h('h2', {}, kindIcon(e), e.name || tr('Sans nom', 'Untitled')),
    h('div', { class: 'meta' },
      evDates(e) && h('p', { class: 'mline' }, svg(I.events), h('span', {}, evDates(e))),
      h('p', { class: 'mline' + (e.prod ? '' : ' warntext') }, svg(I.company), h('span', {}, e.prod || tr('Production à indiquer', 'Production to fill in')))),
    h('div', { class: 'evstats' },
      h('div', {}, h('b', {}, String(e.teams)), h('span', {}, X.count(e.teams, ['équipe', 'équipes'], ['team', 'teams']).replace(/^\d+\s/, ''))),
      h('div', {}, h('b', {}, String(e.orders)), h('span', {}, X.count(e.orders, ['commande', 'commandes'], ['order', 'orders']).replace(/^\d+\s/, ''))),
      e.lang === 'en' && h('div', {}, h('b', {}, '🇬🇧'), h('span', {}, 'English'))),
    h('span', { class: 'evgo' }, tr('Ouvrir', 'Open'), svg(I.next)));
}
// Autres projets : une ligne compacte.
function evRow(e) {
  const [t, c] = evState(e), k = kindIcon(e);
  return h('div', { class: 'evline', role: 'button', tabindex: 0, onclick: () => openEvent(e.id), onkeydown: (x) => x.key === 'Enter' && openEvent(e.id) },
    h('span', { class: 'evico' }, k || h('span', {}, (e.name || '?').trim()[0].toUpperCase())),
    h('span', { class: 'sum' }, h('b', {}, e.name || tr('Sans nom', 'Untitled')),
      evDates(e) && h('span', { class: 'ln' }, evDates(e)),
      h('span', { class: 'ln' + (e.prod ? '' : ' warntext') }, e.prod || tr('Production à indiquer', 'Production to fill in'))),
    h('span', { class: 'evst ' + c }, t),
    evMore(e));
}
// Filtres de l'accueil : année (du premier jour), production, famille de type. Vides = tout.
const homeFilter = { year: '', prod: '', type: '' };
const evYear = (e) => (e.first || '').slice(0, 4);
const evProd = (e) => e.prod?.trim() || tr('Sans production', 'No production');
function filterBar() {
  const years = [...new Set(events.map(evYear).filter(Boolean))].sort().reverse(), prods = [...new Set(events.map(evProd))].sort((a, b) => a.localeCompare(b));
  const fams = X.FAMILIES.filter(([f]) => events.some((e) => X.familyOf(e) === f));
  if (events.length < 4 || (years.length < 2 && prods.length < 2 && fams.length < 2)) return null;
  const chip = (key, v, label) => h('button', { class: 'chip', 'aria-pressed': String(homeFilter[key] === v), onclick: () => { homeFilter[key] = homeFilter[key] === v ? '' : v; renderHome(); } }, label);
  return h('div', { class: 'filters' },
    years.length > 1 && h('div', { class: 'chips', role: 'group', 'aria-label': tr('Année', 'Year') }, chip('year', '', tr('Toutes les années', 'All years')), years.map((y) => chip('year', y, y))),
    prods.length > 1 && h('div', { class: 'chips', role: 'group', 'aria-label': 'Production' }, chip('prod', '', tr('Toutes les productions', 'All productions')), prods.map((p) => chip('prod', p, p))),
    fams.length > 1 && h('div', { class: 'chips', role: 'group', 'aria-label': tr('Type', 'Type') }, chip('type', '', tr('Tous les types', 'All types')), fams.map(([f, fr, en]) => chip('type', f, tr(fr, en)))));
}
function renderHome() {
  inLang(homeLang());
  setBrand({ color: CREWBASE });
  const t = todayStr(), done = (e) => !!e.closed || (e.last && e.last < t);
  if (homeFilter.year && !events.some((e) => evYear(e) === homeFilter.year)) homeFilter.year = '';
  if (homeFilter.prod && !events.some((e) => evProd(e) === homeFilter.prod)) homeFilter.prod = '';
  if (homeFilter.type && !events.some((e) => X.familyOf(e) === homeFilter.type)) homeFilter.type = '';
  const shown = events.filter((e) => (!homeFilter.year || evYear(e) === homeFilter.year) && (!homeFilter.prod || evProd(e) === homeFilter.prod) && (!homeFilter.type || X.familyOf(e) === homeFilter.type));
  const now = shown.filter((e) => !done(e)), past = shown.filter(done);
  const page = [h('div', { class: 'lockrow title' }, h('h1', {}, tr('Projets', 'Projects')), h('button', { class: 'go small', onclick: () => newEvent() }, svg(I.plus), tr('Nouveau', 'New'))),
    filterBar(),
    !events.length && empty(tr('Aucun projet', 'No projects'), null, h('button', { class: 'go', onclick: () => newEvent() }, svg(I.plus), tr('Nouveau projet', 'New project'))),
    events.length > 0 && !shown.length && empty(tr('Aucun projet pour ce filtre', 'No projects for this filter')),
    now.length > 0 && evFeature(now[0]),
    now.length > 1 && [h('p', { class: 'kicker sect2' }, tr('À venir', 'Upcoming')), h('div', { class: 'card list evlist' }, now.slice(1).map(evRow))],
    past.length > 0 && [h('p', { class: 'kicker sect2' }, tr('Passés', 'Past')), h('div', { class: 'card list evlist' }, past.map(evRow))],
    h('div', { class: 'homelang' }, langSeg(renderHome)),
    h('button', { class: 'link signout', onclick: logout }, tr('Se déconnecter', 'Sign out'))];
  root.replaceChildren(...[header(true), h('div', { class: 'page' }, page)].flat(Infinity).filter(Boolean));
  dirty = false; document.body.classList.remove('dirty', 'ro'); document.body.classList.add('app', 'home');
  document.documentElement.style.setProperty('--toph', root.querySelector('.top').offsetHeight + 'px');
}

// ---------- Import depuis un autre projet : restaurants (avec leurs cartes) ou équipes ----------
// kind : 'resto' ou 'equipes'. Les équipes importées ont de nouveaux liens, sans chef.
async function importFrom(kind) {
  let list;
  try { list = (await api('admin/events')).filter((e) => e.id !== EV); } catch (x) { return toast(x.message); }
  if (!list.length) return toast(tr('Aucun autre projet', 'No other project'));
  const isR = kind === 'resto';
  dialog(isR ? tr('Importer des restaurants', 'Import restaurants') : tr('Importer des équipes', 'Import teams'), (close) => {
    const box = h('div', { class: 'imp' }), picked = new Set();
    let src = null;
    const sel = h('select', { onchange: () => load(sel.value) }, h('option', { value: '' }, tr('Choisis un projet…', 'Choose a project…')),
      list.map((e) => h('option', { value: e.id }, [e.name || tr('Sans nom', 'Untitled'), evDates(e)].filter(Boolean).join(' · '))));
    const have = (x) => (isR ? S.restaurants : S.services).some((y) => y.name.trim().toLowerCase() === x.name.trim().toLowerCase());
    const draw = () => {
      const items = src ? (isR ? src.restaurants : src.services) : [];
      box.replaceChildren(...(!src ? [] : !items.length ? [h('p', { class: 'mute' }, tr('Rien à importer dans ce projet.', 'Nothing to import from this project.'))]
        : items.map((x) => h('label', { class: 'impline' + (have(x) ? ' off' : '') },
          h('input', { type: 'checkbox', checked: picked.has(x.id), disabled: have(x), onchange: (e) => { e.target.checked ? picked.add(x.id) : picked.delete(x.id); } }),
          h('span', {}, h('b', {}, x.name), h('small', { class: 'mute' }, have(x) ? tr('déjà présent', 'already here') : isR ? [x.address, X.count(itemsOf(x).filter((i) => !i.hidden).length, ['plat', 'plats'], ['dish', 'dishes'])].filter(Boolean).join(' · ') : ''))))));
    };
    const load = async (id) => {
      picked.clear(); src = null; draw();
      if (!id) return;
      try { src = await api(`admin/e/${encodeURIComponent(id)}/state`); } catch (x) { return toast(x.message); }
      for (const x of isR ? src.restaurants : src.services) if (!have(x)) picked.add(x.id);
      draw();
    };
    return [h('label', {}, tr('Depuis', 'From'), sel), box,
      h('button', { class: 'go wide', onclick: async () => {
        if (!src || !picked.size) return toast(tr('Coche au moins un élément', 'Tick at least one item'));
        const ok = await change((c) => {
          const taken = new Set([...c.restaurants, ...c.services].map((y) => y.id));
          const fresh = (id) => (taken.has(id) ? uid() : id);
          if (isR) for (const r of src.restaurants.filter((x) => picked.has(x.id))) {
            const copy = structuredClone(r); copy.id = fresh(r.id);
            for (const s of copy.sections || []) for (const i of s.items || []) i.out = false;
            for (const g of copy.groups || []) for (const ch of g.choices || []) ch.out = false;
            c.restaurants.push(copy);
          } else for (const t of src.services.filter((x) => picked.has(x.id))) {
            const nid = fresh(t.id); c.services.push({ id: nid, name: t.name });
            for (const m of c.meals) m.teams.push(nid); // invitée à tous les repas, comme une équipe créée ici
          }
        }, isR ? tr('Restaurants importés', 'Restaurants imported') : tr('Équipes importées', 'Teams imported'));
        if (ok) close();
      } }, tr('Importer', 'Import'))];
  });
}

// ---------- Cadre : en-tête, onglets du bas ----------
// Projet prêt : production et contact de l'organisateur renseignés (ils apparaissent sur les pages des équipes et les mentions légales).
// Un projet clôturé n'a plus de contact (données personnelles effacées) : il reste consultable.
const setupDone = () => !!S?.closed || !!(S?.event?.prod?.trim() && S.contact?.first?.trim() && S.contact?.last?.trim() && X.phoneIntl(S.contact?.phone || ''));
const needSetup = () => toast(tr('Indique d’abord la production et le contact de l’organisateur', 'First enter the production and the organiser’s contact'));
const TABS = () => [['repas', tr('Repas', 'Meals'), I.meal], ['resto', tr('Restos', 'Restaurants'), I.store], ['equipes', tr('Équipes', 'Teams'), I.users], ['exports', 'Exports', I.export]];
const TOOLS = () => [['repas', tr('Repas', 'Meals'), I.meal], ['regie', tr('Table régie', 'Craft service'), I.cart], ['params', tr('Paramètres', 'Settings'), I.gear]];
function openTool(id) {
  if (id && id !== 'params' && !setupDone()) return needSetup();
  if (!leave()) return;
  const go = () => { tool = id; ls.set('adminTool', id); restId = null; openRow = null; render(); scrollTo(0, 0); };
  document.documentElement.dataset.dir = id ? 'in' : 'out';
  document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(go) : go();
}
// Type de projet en icône, devant le nom (court métrage = clap, comme le long ; autre = porte-bloc).
function kindIcon(e) {
  const k = X.kindOf(e)[0], p = I['k_' + (k === 'court' ? 'film' : k)];
  if (!p) return null;
  const el = svg(p); el.classList.add('kicon'); el.setAttribute('role', 'img'); el.removeAttribute('aria-hidden'); el.setAttribute('aria-label', X.kindName(e));
  return el;
}
// Lieu : nom puis adresse. Une adresse saisie d'un bloc se coupe avant le code postal.
function placeLines(e) {
  const split = (t) => { const m = t.match(/^(.*?)[,\s]+(\d{5}\s.*)$/); return m ? [m[1], m[2]] : [t]; };
  const place = (e.place || '').trim(), addr = (e.address || '').trim();
  if (place && addr && place !== addr) return [place, ...split(addr)];
  return split(place || addr).filter(Boolean);
}
// Accueil du projet : chaque outil est un widget qui montre son état du moment, et s'ouvre d'un geste.
const ring = (done, all) => h('div', { class: 'ring', style: `--p:${all ? done / all : 0}`, role: 'img', 'aria-label': tr(`${done} équipes sur ${all} ont répondu`, `${done} of ${all} teams replied`) }, h('span', {}, h('b', {}, done), h('small', {}, '/' + all)));
function projStatus(days) {
  const t = todayStr(), first = days[0], last = days.at(-1);
  if (S.closed) return [tr('Clôturé', 'Closed'), 'off'];
  if (!first) return [tr('Sans date', 'No dates'), 'off'];
  if (last < t) return [tr('Terminé', 'Finished'), 'off'];
  if (first <= t) return [tr('En cours', 'Ongoing'), 'live'];
  const n = Math.round((Date.parse(first + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 864e5);
  return [n === 1 ? tr('Demain', 'Tomorrow') : tr(`Dans ${n} jours`, `In ${n} days`), 'soon'];
}
// « Aujourd’hui », « Demain », sinon « Mercredi 30 ».
function dayWord(d) {
  const t = todayStr(), n = Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 864e5);
  return n === 0 ? tr('Aujourd’hui', 'Today') : n === 1 ? tr('Demain', 'Tomorrow') : X.dayChip(d);
}
function mealsWidget() {
  const t = todayStr(), next = S.meals.find((m) => m.date >= t);
  if (!S.meals.length) return [h('p', { class: 'wkick' }, tr('Prochain repas', 'Next meal')), h('p', { class: 'wbig wsmall wwarn' }, tr('À prévoir', 'To plan'))];
  if (!next) return [h('p', { class: 'wkick' }, tr('Terminé', 'Done')), h('p', { class: 'wbig' }, X.count(S.meals.length, ['repas', 'repas'], ['meal', 'meals'])),
    h('p', { class: 'wsub' }, X.count(Object.values(S.orders).filter((o) => o.lines?.length).length, ['commande', 'commandes'], ['order', 'orders']))];
  const vs = Rep.views(S, next), all = vs.length ? Rep.entries(S, next) : [], done = all.filter((e) => e.o).length;
  const rests = [...new Set(vs.map((v) => R(v.restaurantId)?.name).filter(Boolean))].join(' · ');
  return h('div', { class: 'wrow' }, h('div', { class: 'wtxt' },
    h('p', { class: 'wkick' }, dayWord(next.date)),
    h('p', { class: 'wbig' }, cap(X.slotName(next.slot))),
    h('p', { class: 'wsub' + (rests ? '' : ' wwarn') }, rests || tr('Restaurant à choisir', 'Restaurant to pick'))),
  all.length > 0 && ring(done, all.length));
}
function regieWidget() {
  const r = S.regie, days = regieDays(S), t = todayStr(), d = days.find((x) => x >= t) || days.at(-1);
  const pax = d ? paxOf(r, d) : 0;
  if (!pax) return [h('p', { class: 'wkick' }, tr('Effectif', 'Headcount')), h('p', { class: 'wbig wsmall wwarn' }, tr('À indiquer', 'To enter'))];
  const rows = r.products.filter((p) => need(r, p, days, d).qty > 0), done = rows.filter((p) => r.checked[`${d}:${p.id}`]).length;
  return [h('p', { class: 'wkick' }, dayWord(d)),
    h('p', { class: 'wbig' }, String(pax), h('span', {}, tr(' pers.', ' ppl'))),
    h('div', { class: 'wbar', role: 'progressbar', 'aria-valuenow': done, 'aria-valuemax': rows.length, 'aria-label': tr('Courses', 'Shopping') }, h('i', { style: `width:${rows.length ? (100 * done) / rows.length : 0}%` })),
    h('p', { class: 'wsub' }, `${done}/${rows.length} ` + tr('achetés', 'bought'))];
}
function paramsWidget() {
  if (!setupDone()) return [h('p', { class: 'wkick' }, tr('Production et contact', 'Production and contact')), h('p', { class: 'wbig wsmall wwarn' }, tr('À compléter', 'To complete'))];
  return [h('p', { class: 'wkick' }, 'Production'), h('p', { class: 'wbig wsmall' }, S.event.prod || '—'),
    h('p', { class: 'wsub' }, S.contact?.first ? `${S.contact.first} ${S.contact.last || ''}`.trim() : tr('Clôturé', 'Closed'))];
}
function viewTools() {
  const days = X.projectDays(S), dates = X.spanText(days[0], days.at(-1));
  const [st, cls] = projStatus(days), ok = setupDone();
  const body = { repas: mealsWidget, regie: regieWidget, params: paramsWidget };
  return [h('section', { class: 'hero' },
    h('span', { class: 'pill ' + cls }, h('i'), st),
    h('h1', {}, kindIcon(S.event), S.event.name || tr('Sans nom', 'Untitled')),
    h('div', { class: 'meta' },
      dates && h('p', { class: 'mline' }, svg(I.events), h('span', {}, dates)),
      placeLines(S.event).length > 0 && h('a', { class: 'mline', href: X.mapsUrl(S.event.place || '', S.event.address || ''), target: '_blank', rel: 'noopener' }, svg(I.pin),
        h('span', {}, placeLines(S.event).map((t, i) => h(i ? 'small' : 'b', {}, t)))))),
  h('div', { class: 'bento' }, TOOLS().map(([id, name, ic], i) => {
    const locked = id !== 'params' && !ok, todo = id === 'params' && !ok;
    return h('button', { class: `widget w-${id}${todo ? ' todo' : ''}`, style: `--i:${i}`, 'aria-disabled': locked ? 'true' : null, 'aria-label': name, onclick: () => openTool(id) },
      h('div', { class: 'whead' }, h('span', { class: 'wico' }, svg(ic)), h('b', {}, name), svg(locked ? ICONS.lock : I.next)),
      h('div', { class: 'wbody' }, locked ? null : body[id]()));
  }))];
}
// En-tête : le symbole ramène tout en haut (liste des projets), les carrés ramènent aux outils du projet.
async function logout() { if (!leave()) return; try { await api('admin/logout', { method: 'POST' }); } catch {} S = null; loginView(); }
function header(out) {
  if (!S) return h('header', { class: 'top' }, wordmark());
  const toolName = TOOLS().find((t) => t[0] === tool)?.[1], name = S.event?.name || tr('Sans nom', 'Untitled');
  return h('header', { class: 'top' },
    h('button', { class: 'logo markbtn', 'aria-label': tr('Tous les projets', 'All projects'), title: tr('Tous les projets', 'All projects'), onclick: goHome }, mark()),
    h('div', { class: 'ttl' }, h('b', {}, tool ? toolName : name), h('span', {}, tool ? name : S.event?.prod?.trim() || '')),
    out && tool && ibtn(I.apps, tr('Outils du projet', 'Project tools'), () => openTool(''), 'ghost'));
}
const navBar = (items, cur, pick) => h('nav', { class: 'tabs', 'aria-label': 'Sections' }, items.map(([id, name, ic]) => h('button', { 'aria-current': cur === id ? 'page' : null, onclick: () => pick(id) },
  h('span', { class: 'ico' }, svg(ic)), h('span', {}, name))));
const nav = () => tool === 'regie' ? navBar(REGIE_TABS().map(([id, n, ic]) => [id, n, I[ic]]), rtab, (id) => { if (rtab === id) return scrollTo({ top: 0, behavior: 'smooth' }); if (!leave()) return; rtab = id; render(); scrollTo(0, 0); })
  : tool === 'repas' ? navBar(TABS(), tab, (id) => { if (tab === id && !restId) return scrollTo({ top: 0, behavior: 'smooth' }); if (!leave()) return; tab = id; restId = null; openRow = null; render(); scrollTo(0, 0); })
  : null;
function loginView() {
  S = null; inLang(homeLang());
  document.querySelectorAll('dialog').forEach((d) => d.close());
  document.body.classList.remove('dirty', 'app');
  const p = h('input', { type: 'password', autocomplete: 'current-password', required: true }), err = h('p', { class: 'danger', role: 'alert' });
  setBrand({ color: CREWBASE });
  root.replaceChildren(h('div', { class: 'login' }, wordmark(true), h('h1', {}, tr('Connexion', 'Sign in')), h('form', { class: 'card', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try { await api('admin/login', { method: 'POST', body: { password: p.value } }); await start(); }
    catch (x) { err.textContent = x.message; p.value = ''; p.focus(); }
  } }, h('input', { type: 'text', autocomplete: 'username', value: 'admin', hidden: true }), h('label', {}, tr('Mot de passe', 'Password'), p), err, h('button', { class: 'go wide' }, tr('Se connecter', 'Sign in'))), langSeg(loginView)));
}
function render() {
  if (!S) return events && renderHome();
  inLang(S.event.lang === 'en' ? 'en' : 'fr');
  setBrand(S.event);
  if (!setupDone() && tool && tool !== 'params') tool = 'params';
  if (!TABS().some((t) => t[0] === tab)) tab = 'repas';
  const view = !tool ? viewTools() : tool === 'params' ? viewSettings() : tool === 'regie' ? regieView(rtab)
    : { repas: viewMeals, resto: viewRest, equipes: viewTeams, exports: viewExports }[tab]();
  // Projet clôturé : consultation seule (le serveur refuse aussi toute modification).
  const ro = !!S.closed && h('div', { class: 'warn rowarn' }, tr('Projet clôturé : consultation seule', 'Project closed: view only'));
  const setup = !setupDone() && tool === 'params' && h('div', { class: 'warn rowarn' }, tr('Indique la production et le contact pour continuer', 'Enter the production and the contact to continue'));
  root.replaceChildren(...[header(true), h('div', { class: 'page' }, ro, setup, view), nav()].flat(Infinity).filter(Boolean));
  dirty = false;
  document.body.classList.remove('dirty', 'home');
  document.body.classList.toggle('notabs', !tool || tool === 'params'); document.body.dataset.tool = tool || 'home';
  document.body.classList.toggle('ro', !!S.closed);
  document.body.classList.add('app');
  document.documentElement.style.setProperty('--toph', root.querySelector('.top').offsetHeight + 'px');
  // Garde le repas choisi visible dans la bande de repas.
  const c = root.querySelector('.picker .chips'), b = c?.querySelector('[aria-pressed=true]');
  if (b) c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2;
}
async function poll() {
  if (!S || document.hidden || busy || dirty || tool !== 'repas' || !['repas', 'exports'].includes(tab)) return;
  try { const d = await eapi('state'); if (S && !busy && !dirty && !document.querySelector('dialog[open]') && JSON.stringify(d) !== JSON.stringify(S)) { S = d; render(); } }
  catch (e) { if (e.status === 401) loginView(); else if (e.status === 404) goHome(); }
}
// Au démarrage : le dernier projet ouvert sur cet appareil, sinon la liste des projets.
async function start() {
  if (EV) try { S = await eapi('state'); return render(); } catch (e) { if (e.status !== 404) throw e; }
  S = null; EV = null; ls.set('adminEvent', null);
  events = await api('admin/events');
  renderHome();
}
// Seuls les formulaires d'un projet ont des modifications à garder (pas la liste des projets ni ses fenêtres).
root.addEventListener('input', () => { if (S) markDirty(); });
// Nouvelle version en ligne : rechargement dès que rien n'est en cours (saisie, fenêtre ouverte, envoi).
reloadWhen(() => !dirty && !busy && !document.querySelector('dialog[open]'));
setRegieCtx({ S: () => S, h, tr, X, svg, I, ICONS, toast, run, eapi, render, dialog, copy, empty, today: todayStr, goTab: (t) => { rtab = t; render(); scrollTo(0, 0); } });
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });
footer();
setInterval(poll, 10000);
document.addEventListener('visibilitychange', poll);
try { await start(); }
catch (e) { if (e.status === 401) loginView(); else root.replaceChildren(header(false), h('p', {}, e.message), h('button', { onclick: () => location.reload() }, tr('Réessayer', 'Try again'))); }
