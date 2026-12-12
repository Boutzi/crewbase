import { h, toast, api, ls, openModal, stepper, svg, ICONS, logo, footer, setBrand, setLegalEvent, applyTheme, getTheme, setTheme } from './ui.js';
import * as X from './shared.js';

const root = document.getElementById('app');
// /e#<token> pour une équipe ; /e#admin=<projet>/<équipe> quand l'admin (connecté) modifie à sa place.
const hash = location.hash.slice(1);
const admin = hash.startsWith('admin=') ? hash.slice(6) : null;
const [adminEv, adminTeam] = (admin || '').split('/');
const call = (path, o = {}) => api((admin ? `admin/e/${encodeURIComponent(adminEv)}/team/${encodeURIComponent(adminTeam || '')}/` : 'chef/') + path, { ...o, headers: admin ? {} : { 'x-team-token': hash, 'x-lang': X.getLang() } });
const tr = X.tr;
// Langue : choisie par le chef à sa première visite (gardée dans sa fiche et sur l'appareil). L'admin garde celle de sa console.
// Avant tout choix (écran d'erreur, chargement) : la langue du téléphone.
const saved = ls.get('lang');
X.setLang(admin ? ls.get('adminLang') || 'fr' : saved || (/^fr\b/i.test(navigator.language || 'fr') ? 'fr' : 'en'));
let langChosen = admin || !!saved;
function useLang(l) {
  X.setLang(l); ls.set('lang', X.getLang()); langChosen = true;
  document.documentElement.lang = X.getLang(); footer();
}
let S, slotId = null, draft = null, editing = false, busy = false, profile = false;
let cartOpen = false, justSaved = false, bump = false, pop = false, fresh = true;
const SOON = 20; // minutes : en dessous, l'heure limite passe en alerte rouge

const line = (d) => svg(`<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`);
const I = {
  back: () => line('M15 18l-6-6 6-6'),
  next: () => line('M9 18l6-6-6-6'),
  bag: () => line('M5 8h14l-1.2 12.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z M9 8V7a3 3 0 0 1 6 0v1'),
  clock: () => line('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2'),
  check: () => line('M5 12.5l4.5 4.5L19 7'),
  close: () => line('M6 6l12 12M18 6L6 18'),
  user: () => line('M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4 21a8 8 0 0 1 16 0'),
  gear: () => line('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z'),
  store: () => line('M4 10v10h16V10 M3 4h18l1 5a3 3 0 0 1-5 1.5 3 3 0 0 1-5 0 3 3 0 0 1-5 0A3 3 0 0 1 2 9l1-5Z M10 20v-5h4v5'),
  pin: () => line('M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'),
};
const W = { plat: [['plat', 'plats'], ['dish', 'dishes']], boisson: [['boisson', 'boissons'], ['drink', 'drinks']], personne: [['personne', 'personnes'], ['person', 'people']] };
const plural = (n, w) => X.count(n, ...W[w]);
const pers = (n) => tr(`${n} pers.`, `${n} ${n > 1 ? 'people' : 'person'}`);
const sitting = (n) => tr('Service ', 'Sitting ') + n;
const dur = (n) => (n >= 1440 ? `${Math.round(n / 1440)} ${tr('j', 'd')}` : n >= 60 ? `${Math.floor(n / 60)}h${String(n % 60).padStart(2, '0')}` : `${n} min`);

// Une « case » = une commande à passer. Une équipe sur plusieurs services en a une par service.
const slots = () => S.meals.flatMap((m) => m.svcs.map((x) => ({ id: `${m.id}:${x.svc}`, m: { ...m, ...x }, svc: x.svc, time: x.time, both: m.svcs.length > 1 })))
  .sort((a, b) => (a.m.date + a.m.slot + a.svc).localeCompare(b.m.date + b.m.slot + b.svc));
const slot = () => slots().find((s) => s.id === slotId);
const rest = (s = slot()) => S.restaurants.find((r) => r.id === s?.m.restaurantId);
function status(s) {
  const o = S.orders[s.id], r = rest(s), past = X.isPast(s.m, s.time), late = X.isLate(s.m), redo = !!o && X.needsRedo(o, s.m, r, past);
  return { o, past, late, redo, locked: s.m.locked, readonly: !admin && (s.m.locked || past) };
}
const dkey = () => `draft:${S.team.id}:${slotId}`;
const keep = () => ls.set(dkey(), draft);
const key = (l) => (l.free != null ? null : l.item + JSON.stringify(l.opts || {}));

function open(id) {
  slotId = id; draft = null; editing = false; cartOpen = false; justSaved = false;
  const s = slot(); if (!s) { slotId = null; return; }
  const { o, readonly, redo } = status(s), saved = readonly ? null : ls.get(dkey());
  if (saved && saved.restaurantId === s.m.restaurantId && saved.base === (o?.updatedAt || 0)) { draft = saved; editing = true; }
  else {
    const reuse = o && !X.isStale(o, s.m);
    draft = { lines: reuse ? structuredClone(o.lines) : [], people: o?.people || 0, note: reuse ? o.note : '', restaurantId: s.m.restaurantId, base: o?.updatedAt || 0 };
    editing = !o || redo;
  }
}
const go = (id) => { history.pushState({ slot: id }, ''); open(id); fresh = true; scrollTo(0, 0); render(); };
const home = () => { fresh = true; history.state?.slot ? history.back() : ((slotId = null), render()); };
addEventListener('popstate', (e) => {
  if (!S) return;
  const id = e.state?.slot || null;
  if (id !== slotId) { if (id) open(id); else slotId = null; }
  cartOpen = !!(id && e.state?.cart);
  render();
});
addEventListener('hashchange', () => location.reload());

function setData(data) {
  const was = slotId && S && slot() ? status(slot()).readonly : null;
  S = data;
  if (!admin) setLegalEvent(S.eventId);
  // Fiche déjà remplie : sa langue fait foi (les fiches d'avant le choix de langue étaient en français).
  if (!admin && S.team.chef && X.getLang() !== (S.team.chef.lang || 'fr')) useLang(S.team.chef.lang || 'fr');
  if (S.team.chef) langChosen = true;
  if (!slotId) return;
  const s = slot();
  if (!s) { slotId = null; toast(tr("Ce repas n'est plus disponible", 'This meal is no longer available')); return; }
  const now = status(s).readonly;
  if (draft.restaurantId !== s.m.restaurantId) { toast(tr('Le restaurant a changé', 'The restaurant has changed')); open(slotId); }
  else if (was !== now) { if (s.m.locked && now) toast(tr('Ce repas vient d’être verrouillé', 'This meal has just been locked')); open(slotId); }
  else if (!editing || now) open(slotId);
}

async function save(empty, reset) {
  if (busy) return;
  if (!empty && !draft.people) return toast(tr('Indique combien vous êtes', 'Tell us how many of you there are'));
  busy = true; render();
  const s = slot();
  try {
    const body = empty ? { ...draft, lines: [], people: 0 } : { ...draft, lines: draft.lines.filter((l) => l.free == null || l.free.trim()) };
    const data = await call('order', { method: 'PUT', body: { ...body, mealId: s.m.id, svc: s.svc, reset } });
    ls.set(dkey(), null); S = data; open(slotId); justSaved = pop = !empty && !reset;
    if (history.state?.cart) history.back(); // referme le récap sans laisser de doublon dans l'historique
    scrollTo(0, 0); toast(reset ? tr('Commande remise à zéro', 'Order reset') : empty ? tr('C’est noté', 'Noted') : tr('Commande enregistrée', 'Order saved'));
    if (justSaved) navigator.vibrate?.([12, 60, 12]);
  } catch (e) {
    toast(e.message);
    if (e.status >= 400 && e.status < 500) try {
      const base = draft.base, rid = draft.restaurantId;
      S = await call('state');
      const n = slot();
      if (!n || (S.orders[slotId]?.updatedAt || 0) !== base || rid !== n.m.restaurantId || status(n).readonly) open(slotId);
    } catch {}
  }
  busy = false; render();
  if (justSaved) root.querySelector('.done')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

// Efface la commande enregistrée, ou seulement la saisie en cours si rien n'est encore enregistré.
const canReset = () => !status(slot()).readonly;
function reset() {
  const o = status(slot()).o;
  if (!confirm(o ? tr('Remettre cette commande à zéro ? Elle sera effacée et il faudra la refaire.', 'Reset this order? It will be deleted and you will have to place it again.') : tr('Tout effacer ?', 'Clear everything?'))) return;
  if (history.state?.cart) history.back();
  if (o) return save(true, true);
  ls.set(dkey(), null); open(slotId); scrollTo(0, 0); render();
}

function add(l, n) {
  const i = draft.lines.findIndex((x) => key(x) && key(x) === key(l));
  if (i < 0) { if (n > 0) draft.lines.push({ ...l, qty: n }); }
  else if ((draft.lines[i].qty += n) < 1) draft.lines.splice(i, 1);
  if (n > 0) { bump = true; navigator.vibrate?.(8); }
  keep(); render();
}
const setFree = (l, q) => { if (q < 1) draft.lines.splice(draft.lines.indexOf(l), 1); else l.qty = q; keep(); render(); };

// Options d'un plat (menu, cuisson, boisson…) : panneau qui monte du bas.
function pick(item) {
  const opts = {}, groups = X.groupsOf(rest(), item);
  const d = h('dialog', { class: 'sheet', onclose: () => d.remove(), onclick: (e) => e.target === d && d.close() }, h('div', { class: 'sin' },
    h('div', { class: 'grab', 'aria-hidden': 'true' }),
    h('div', { class: 'shead' }, h('div', {}, h('h2', {}, item.name), item.price ? h('span', { class: 'mute' }, X.euro(item.price)) : null),
      h('button', { type: 'button', class: 'ib ghost', 'aria-label': tr('Fermer', 'Close'), onclick: () => d.close() }, I.close())),
    h('form', { method: 'dialog', onsubmit: () => add({ item: item.id, opts }, 1) },
      groups.map((g) => h('fieldset', { class: 'grp' }, h('legend', {}, g.name), h('div', { class: 'choices' + (g.choices.length > 4 ? ' many' : '') }, g.choices.map((c) => {
        if (c.none) opts[g.id] = c.name;
        return h('label', { class: 'choice' + (c.out ? ' off' : '') }, h('input', { type: 'radio', name: g.id, required: true, disabled: c.out, checked: !!c.none, onchange: () => (opts[g.id] = c.name) }),
          h('span', {}, c.name), c.out ? h('small', {}, tr('indisponible', 'unavailable')) : c.price ? h('small', {}, '+' + X.euro(c.price)) : null);
      })))),
      h('button', { class: 'go wide big' }, tr('Ajouter', 'Add')))));
  openModal(d);
}

function itemRow(item) {
  const r = rest(), m = slot().m, mine = draft.lines.filter((l) => l.item === item.id), multi = X.groupsOf(r, item).length > 0;
  const n = mine.reduce((t, l) => t + l.qty, 0);
  return h('div', { class: 'dish' + (item.out ? ' off' : '') + (n ? ' in' : '') },
    h('div', { class: 'dtop' },
      h('div', { class: 'dinfo' }, h('b', {}, item.name), item.desc && h('span', { class: 'desc' }, item.desc), item.price ? h('span', { class: 'price' }, X.euro(item.price)) : null),
      item.out ? h('span', { class: 'tag off' }, tr('Indisponible', 'Unavailable'))
        : multi ? h('div', { class: 'step' }, h('button', { class: 'plus', 'aria-label': tr('Ajouter ', 'Add ') + item.name, onclick: () => pick(item) }, '+'))
          : stepper(mine[0]?.qty || 0, (q) => add({ item: item.id, opts: {} }, q - (mine[0]?.qty || 0)), item.name)),
    multi && mine.filter((l) => !X.problem(l, r, m)).map((l) => h('div', { class: 'sub' }, h('span', {}, X.label(l, r)), stepper(l.qty, (q) => add(l, q - l.qty), X.label(l, r)))));
}

// Nombre de convives : pastilles qui défilent sous le pouce.
function peoplePick() {
  return h('section', { class: 'card people' }, h('div', { class: 'phead' }, h('b', {}, tr('Combien êtes-vous ?', 'How many of you?')), draft.people ? h('span', { class: 'count' }, pers(draft.people)) : null),
    h('div', { class: 'pills', role: 'radiogroup', 'aria-label': tr('Nombre de personnes', 'Number of people') }, Array.from({ length: 40 }, (_, i) => i + 1).map((n) =>
      h('button', { type: 'button', role: 'radio', 'aria-checked': String(draft.people === n), onclick: () => { draft.people = n; keep(); render(); } }, String(n)))));
}

function tally(r) {
  const valid = draft.lines.filter((l) => l.free == null || l.free.trim()), count = valid.reduce((t, l) => t + l.qty, 0);
  const dishes = X.countDishes(valid, r), extras = X.countExtras(valid, r);
  return { valid, count, what: [dishes && plural(dishes, 'plat'), extras && plural(extras, 'boisson')].filter(Boolean).join(' · ') };
}
const urgency = (m) => { const left = X.minutesLeft(m); return left != null && left <= SOON ? left : null; };
const openCart = () => { cartOpen = true; history.pushState({ slot: slotId, cart: 1 }, ''); render(); };
const closeCart = () => (history.state?.cart ? history.back() : ((cartOpen = false), render()));

function editor(s, r) {
  const m = s.m, sections = X.visibleMenu(r, m), free = !sections.length, shown = new Set(sections.flatMap((x) => x.items.map((i) => i.id)));
  const frees = draft.lines.filter((l) => l.free != null);
  const { past } = status(s), broken = draft.lines.filter((l) => X.problem(l, r, m, past));
  const hidden = draft.lines.filter((l) => l.free == null && !shown.has(l.item) && !broken.includes(l));
  if (free && !frees.length) { draft.lines.push({ free: '', qty: 1 }); frees.push(draft.lines.at(-1)); }
  const { count, what } = tally(r), left = urgency(m);
  return [
    broken.length > 0 && h('div', { class: 'warn' }, tr('À remplacer avant de valider :', 'To replace before confirming:'), broken.map((l) => h('div', { class: 'row' },
      h('span', {}, `${l.qty} × ${X.label(l, r)} : ${X.problem(l, r, m, past)}`), h('button', { onclick: () => { draft.lines.splice(draft.lines.indexOf(l), 1); keep(); render(); } }, tr('Retirer', 'Remove'))))),
    peoplePick(),
    r.photos.length > 0 && h('details', { class: 'card photos', open: free }, h('summary', {}, tr('Voir la carte du restaurant', 'See the restaurant menu')), r.photos.map((p) => p.type === 'application/pdf'
      ? h('a', { class: 'btn wide', href: '/api/photo/' + p.id, target: '_blank' }, tr('Ouvrir la carte (PDF)', 'Open the menu (PDF)'))
      : h('a', { href: '/api/photo/' + p.id, target: '_blank' }, h('img', { class: 'photo', src: '/api/photo/' + p.id, alt: tr('Carte du restaurant', 'Restaurant menu') })))),
    hidden.length > 0 && h('div', { class: 'card menu' }, h('h3', {}, tr('Déjà dans ta commande', 'Already in your order')), hidden.map((l) => h('div', { class: 'sub' }, h('span', {}, X.label(l, r)), stepper(l.qty, (q) => add(l, q - l.qty), X.label(l, r))))),
    sections.length > 1 && h('nav', { class: 'stabs', 'aria-label': tr('Rubriques', 'Sections') }, sections.map((x) => h('button', { 'data-id': x.id, onclick: () => document.getElementById(x.id).scrollIntoView({ behavior: 'smooth' }) }, x.name))),
    sections.map((x) => [h('h2', { id: x.id, class: 'sec' }, x.name), h('div', { class: 'card menu' }, x.items.map(itemRow))]),
    (free || frees.length > 0) && h('div', { class: 'card menu' }, h('h3', {}, tr('Écris les plats', 'Write the dishes')), frees.map((l) => h('div', { class: 'sub' },
      h('input', { value: l.free, maxlength: 120, placeholder: tr('Ex. Entrecôte, à point', 'E.g. Steak, medium'), 'aria-label': tr('Plat', 'Dish'), oninput: (e) => { l.free = e.target.value; keep(); }, onchange: () => setTimeout(render) }),
      stepper(l.qty, (q) => setFree(l, q), tr('ce plat', 'this dish')))),
      free && h('button', { class: 'wide', onclick: () => { draft.lines.push({ free: '', qty: 1 }); render(); } }, tr('+ Un autre plat', '+ Another dish'))),
    h('button', { class: 'link skip', onclick: () => confirm(tr('Confirmer : personne de ton équipe ne mange à ce repas ?', 'Confirm: nobody in your team is eating at this meal?')) && save(true) }, tr('On ne mange pas à ce repas', 'We’re not eating at this meal')),
    h('div', { class: 'cartdock' }, h('button', { class: 'cartbar' + (left != null ? ' urgent' : '') + (bump ? ' bump' : ''), disabled: !count, onclick: openCart },
      h('span', { class: 'bag' }, I.bag(), count ? h('i', {}, String(count)) : null),
      h('span', { class: 'what' }, h('b', {}, count ? what : tr('Choisis les plats', 'Choose the dishes')),
        h('span', {}, [draft.people ? pers(draft.people) : tr('Combien êtes-vous ?', 'How many of you?'), left != null && (left > 0 ? `⏰ ${left} min` : tr('⏰ heure dépassée', '⏰ deadline passed'))].filter(Boolean).join(' · '))),
      count ? h('span', { class: 'cta' }, tr('Valider', 'Confirm'), I.next()) : null)),
    cartOpen && count > 0 && cartSheet(s, r),
  ];
}

// Récapitulatif avant validation : on relit, on ajuste, on valide.
function cartSheet(s, r) {
  const { valid, count, what } = tally(r), { o, past } = status(s), left = urgency(s.m);
  const broken = draft.lines.some((l) => X.problem(l, r, s.m, past));
  return [h('div', { class: 'scrim', onclick: closeCart }),
    h('section', { class: 'sheet open', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Ta commande', 'Your order') }, h('div', { class: 'sin' },
      h('div', { class: 'grab', 'aria-hidden': 'true' }),
      h('div', { class: 'shead' }, h('div', {}, h('h2', {}, tr('Ta commande', 'Your order')), h('span', { class: 'mute' }, what)), h('button', { class: 'ib ghost', 'aria-label': tr('Fermer', 'Close'), onclick: closeCart }, I.close())),
      h('div', { class: 'lines' }, valid.map((l) => h('div', { class: 'line' }, h('span', {}, X.label(l, r)), stepper(l.qty, (q) => (l.free != null ? setFree(l, q) : add(l, q - l.qty)), X.label(l, r))))),
      peoplePick(),
      tr(h('p', { class: 'forteam' }, 'Commande au nom de ', h('b', {}, /^[ée]quipe\b/i.test(S.team.name) ? S.team.name : 'l’équipe ' + S.team.name)), h('p', { class: 'forteam' }, 'Order on behalf of ', h('b', {}, S.team.name))),
      h('label', { class: 'note' }, tr('Remarque pour le restaurant', 'Note for the restaurant'), h('textarea', { value: draft.note, maxlength: 500, rows: 2, placeholder: tr('Allergie, sans porc, cuisson…', 'Allergy, no pork, cooking…'), oninput: (e) => { draft.note = e.target.value; keep(); } })),
      h('button', { class: 'go wide big' + (left != null ? ' pulse' : ''), disabled: busy || !count || broken, onclick: () => save() }, busy ? tr('Envoi…', 'Sending…') : draft.people ? tr('Valider pour ', 'Confirm for ') + pers(draft.people) : tr('Valider', 'Confirm')),
      canReset() && h('button', { class: 'link danger', disabled: busy || !(o || count || draft.note), onclick: reset }, o ? tr('Remettre à zéro', 'Reset') : tr('Tout effacer', 'Clear all'))))];
}

function shareText(s, r) {
  const m = s.m, end = X.endOf(m, s.time);
  return [`🍽️ *${X.mealName(m)}*${s.both ? ` (${sitting(s.svc).toLowerCase()})` : ''}`, `*${r.name}*`,
    s.time && (m.mode ? tr('Repas à ', 'Meal at ') + X.hour(s.time) : tr('Rendez-vous sur place à ', 'Meet there at ') + X.hour(s.time)), end && tr('Reprise du travail à ', 'Back to work at ') + X.hour(end),
    m.mode ? tr('Repas apporté : ', 'Meal brought to: ') + S.event.place : r.address && `📍 ${r.address}\n${X.mapsUrl(r.name, r.address)}`, m.info].filter(Boolean).join('\n');
}
function recap(s, o, r, title) {
  const eat = o.lines.length > 0, { what } = { what: [X.countDishes(o.lines, r) && plural(X.countDishes(o.lines, r), 'plat'), X.countExtras(o.lines, r) && plural(X.countExtras(o.lines, r), 'boisson')].filter(Boolean).join(' · ') };
  return [h('h2', {}, eat ? title : tr('Pas de repas pour vous', 'No meal for you')),
    eat && h('p', { class: 'mute' }, [plural(o.people, 'personne'), what].join(' · ')),
    eat && h('div', { class: 'lines' }, o.lines.map((l) => h('div', { class: 'line' }, h('span', {}, X.label(l, r)), h('b', {}, '× ' + l.qty)))),
    o.note && h('p', { class: 'remark' }, o.note),
    eat && h('a', { class: 'btn wa wide', href: 'https://wa.me/?text=' + encodeURIComponent(shareText(s, r)), target: '_blank', rel: 'noopener' }, svg(ICONS.whatsapp), tr('Partager à mon équipe', 'Share with my team'))];
}
function done(s, o, r) {
  const eat = o.lines.length > 0;
  return h('section', { class: 'card done' + (pop ? ' pop' : '') },
    h('div', { class: 'check' + (eat ? '' : ' no') }, eat ? I.check() : I.close()),
    recap(s, o, r, justSaved ? tr('Commande envoyée', 'Order sent') : tr('Commande enregistrée', 'Order saved')),
    h('div', { class: 'acts' }, h('button', { onclick: () => { editing = true; justSaved = false; render(); } }, tr('Modifier', 'Edit')),
      canReset() && h('button', { class: 'danger', disabled: busy, onclick: reset }, tr('Remettre à zéro', 'Reset'))));
}
// Repas verrouillé ou passé : tout se relit, rien ne se modifie.
function frozen(s, r) {
  const { o, past, locked } = status(s), who = X.callName(S.contact) || tr('l’organisateur', 'the organiser'), stale = o && X.isStale(o, s.m);
  const ask = tr(`Pour un changement, contacte ${who}.`, `For any change, contact ${who}.`);
  const why = past ? [tr('Repas passé', 'Past meal'), ''] : locked ? [tr('Repas verrouillé', 'Meal locked'), ask] : [tr('Commandes closes', 'Orders closed'), ask];
  return [h('div', { class: 'lock', role: 'status' }, svg(ICONS.lock), h('div', {}, h('b', {}, why[0]), why[1] && h('div', {}, why[1]))),
    !o || stale ? h('div', { class: 'card empty' }, tr('Aucune commande pour ce repas.', 'No order for this meal.')) : h('section', { class: 'card done ro' }, recap(s, o, r, tr('Votre commande', 'Your order')))];
}

// Fiche du chef d'équipe : demandée à la première visite, modifiable ensuite.
const LANGS = [['fr', '🇫🇷', 'Français'], ['en', '🇬🇧', 'English']];
let pf = null; // saisie en cours de la fiche, gardée pendant un changement de langue
// Première visite : choix de la langue, avant la fiche du chef.
function langView() {
  return [topbar(null, S.event.name || 'Repas · Meals', S.team.name),
    h('section', { class: 'hello' }, h('div', {}, h('span', {}, 'Bienvenue · Welcome'), h('h1', {}, S.team.name))),
    h('section', { class: 'card langpick' }, h('h2', {}, 'Choisis ta langue · Choose your language'),
      // La langue du projet est proposée en premier.
      (S.event.lang === 'en' ? [...LANGS].reverse() : LANGS).map(([l, flag, name]) => h('button', { class: 'wide big', onclick: () => { useLang(l); render(); scrollTo(0, 0); } }, h('span', { 'aria-hidden': 'true' }, flag), name)))];
}
function profileView() {
  const c = S.team.chef || {}, [c0, n0] = X.phoneSplit(c.phone), code = pf?.code ?? c0, num = pf?.num ?? n0;
  const first = h('input', { autocomplete: 'given-name', required: true, maxlength: 40, value: pf?.first ?? c.first ?? '' });
  const last = h('input', { autocomplete: 'family-name', required: true, maxlength: 40, value: pf?.last ?? c.last ?? '' });
  const cc = h('select', { 'aria-label': tr('Indicatif', 'Country code'), autocomplete: 'tel-country-code' }, X.COUNTRIES.map(([k, f]) => h('option', { value: k, selected: k === code }, `${f} +${k}`)));
  const tel = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', required: true, value: num, placeholder: '6 12 34 56 78', 'aria-label': tr('Numéro', 'Number') });
  const submit = async (e) => {
    e.preventDefault();
    const phone = X.phoneJoin(cc.value, tel.value);
    if (!phone) return toast(tr('Numéro de téléphone incomplet', 'Incomplete phone number'));
    if (busy) return;
    busy = true;
    try { S = await call('profile', { method: 'PUT', body: { first: first.value, last: last.value, phone, lang: X.getLang() } }); profile = false; pf = null; toast(tr('Enregistré', 'Saved')); }
    catch (x) { toast(x.message); }
    busy = false; render();
  };
    // Changer de langue redessine la page : on garde ce qui est déjà tapé.
  const switchTo = (l) => { pf = { first: first.value, last: last.value, code: cc.value, num: tel.value }; useLang(l); render(); };
  return [topbar(c.first ? () => { profile = false; pf = null; render(); } : null, S.event.name || tr('Repas', 'Meals'), S.team.name),
    h('section', { class: 'hello' }, h('div', {}, h('span', {}, c.first ? tr('Réglages', 'Settings') : tr('Bienvenue', 'Welcome')), h('h1', {}, S.team.name))),
    h('form', { class: 'card profile', onsubmit: submit }, h('h2', {}, tr("Chef d'équipe", 'Team leader')),
      h('div', { class: 'two' }, h('label', {}, tr('Prénom', 'First name'), first), h('label', {}, tr('Nom', 'Last name'), last)),
      h('label', {}, tr('Numéro WhatsApp', 'WhatsApp number'), h('div', { class: 'tel' }, cc, tel)),
      h('p', { class: 'hint' }, tr('L’organisateur te contactera sur WhatsApp, même avec un numéro étranger.', 'The organiser will contact you on WhatsApp, even with a foreign number.')),
      h('div', { class: 'langs', role: 'group', 'aria-label': tr('Langue', 'Language') }, LANGS.map(([l, flag, name]) =>
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(X.getLang() === l), onclick: () => switchTo(l) }, `${flag} ${name}`))),
      h('button', { class: 'go wide big' }, c.first ? tr('Enregistrer', 'Save') : tr('Continuer', 'Continue')),
      h('p', { class: 'privacy' }, tr(`Ton nom et ton numéro servent seulement à organiser les repas de ${X.thisNoun(S.event)}. Ils sont effacés automatiquement 7 jours après le dernier repas. `, `Your name and number are only used to organise the meals for ${X.thisNoun(S.event)}. They are deleted automatically 7 days after the last meal. `), h('a', { href: tr('/legal#confidentialite', '/legal?lang=en#confidentialite'), target: '_blank' }, tr('En savoir plus', 'Learn more')))),
    c.first && themeCard()];
}

// Affichage : suit le téléphone, ou forcé clair / sombre pour ce site.
function themeCard() {
  const cur = getTheme();
  return h('section', { class: 'card profile' }, h('h2', {}, tr('Affichage', 'Display')),
    h('div', { class: 'langs', role: 'radiogroup', 'aria-label': tr('Thème', 'Theme') }, [['auto', tr('Auto', 'Auto')], ['light', tr('Clair', 'Light')], ['dark', tr('Sombre', 'Dark')]].map(([t, name]) =>
      h('button', { type: 'button', role: 'radio', 'aria-pressed': String(cur === t), 'aria-checked': String(cur === t), onclick: () => { setTheme(t); render(); } }, name))));
}
function contactCard() {
  const c = S.contact, intl = X.phoneIntl(c.phone);
  const name = X.callName(c);
  if (!name || !intl) return null;
  return h('section', { class: 'contact2', 'aria-label': 'Contact' }, h('div', {}, h('span', {}, tr('Une question ?', 'Any question?')), h('b', {}, `${tr('Contacter', 'Contact')} ${name}${X.roleOf(c) ? ` (${X.roleOf(c)})` : ''}`)),
    h('a', { class: 'ib', href: 'tel:+' + intl, 'aria-label': tr('Appeler ', 'Call ') + name }, svg(ICONS.phone)),
    h('a', { class: 'ib wa', href: X.waContact(c, S.team.name), target: '_blank', rel: 'noopener', 'aria-label': 'WhatsApp ' + name }, svg(ICONS.whatsapp)));
}

// Logo : retour à l'accueil de l'équipe (liste des repas), en haut de page.
const goHome = () => { if (profile && S.team.chef) { profile = false; render(); } else if (slotId) home(); scrollTo({ top: 0, behavior: 'smooth' }); };
const topbar = (back, title, sub) => h('header', { class: 'top' },
  back ? h('button', { class: 'ib ghost', 'aria-label': tr('Retour', 'Back'), onclick: back }, I.back()) : logo(goHome),
  h('div', { class: 'ttl' }, h('b', {}, title), [sub].flat().filter(Boolean).map((t) => h('span', {}, t))));

function tagOf(s) {
  const { o, past, late, redo, locked } = status(s), left = X.minutesLeft(s.m), soon = !o && !past && !locked && left != null && left <= SOON;
  return past ? [tr('Passé', 'Past'), 'off'] : locked ? [tr('Verrouillé', 'Locked'), 'off'] : redo ? [tr('À refaire', 'To redo'), ''] : o ? [o.lines.length ? tr('Commandé', 'Ordered') : tr('Sans repas', 'No meal'), 'ok'] : late ? [tr('En retard', 'Late'), 'alert'] : soon ? [`${left} min`, 'alert'] : [tr('À commander', 'To order'), ''];
}
function mealRow(s) {
  const r = rest(s), [t, c] = tagOf(s), { locked, past } = status(s);
  return h('button', { class: 'mrow', onclick: () => go(s.id) },
    h('span', { class: 'mi' }, h('b', {}, X.mealName(s.m)), h('span', {}, [s.both && sitting(s.svc), r.name, s.time && X.hour(s.time)].filter(Boolean).join(' · '))),
    h('span', { class: 'tag ' + c }, locked && !past && svg(ICONS.lock), t), I.next());
}
// La prochaine commande à passer, en grand : c'est la seule chose à faire.
function hero(s) {
  const r = rest(s), { redo } = status(s), left = X.minutesLeft(s.m), urgent = left != null && left <= SOON;
  return h('button', { class: 'hero' + (urgent ? ' urgent' : '') + (fresh ? ' enter' : ''), onclick: () => go(s.id) },
    h('span', { class: 'pill ' + (urgent ? 'urgent' : 'soon') }, h('i'), redo ? tr('À refaire', 'To redo') : tr('À commander', 'To order')),
    h('b', { class: 'hwhen' }, X.mealName(s.m)),
    h('span', { class: 'hl' }, I.store(), h('span', {}, [s.both && sitting(s.svc), r.name].filter(Boolean).join(' · '))),
    s.time && h('span', { class: 'hl' }, I.clock(), h('span', {}, X.span(s.m, s.time))),
    h('span', { class: 'hfoot' },
      left != null ? h('span', { class: 'cd' }, left > 0 ? tr(`Avant ${X.hour(s.m.deadline)} · encore ${dur(left)}`, `Before ${X.hour(s.m.deadline)} · ${dur(left)} left`) : tr(`Heure limite dépassée (${X.hour(s.m.deadline)})`, `Deadline passed (${X.hour(s.m.deadline)})`)) : h('span'),
      h('span', { class: 'cta' }, tr('Commander', 'Order'), I.next())));
}
function landing() {
  const all = slots(), st = new Map(all.map((s) => [s, status(s)]));
  const todo = all.filter((s) => { const x = st.get(s); return !x.past && !x.readonly && (!x.o || x.redo); });
  const next = all.filter((s) => !st.get(s).past && s !== todo[0]), past = all.filter((s) => st.get(s).past), e = S.event, chef = S.team.chef;
  return [
    topbar(null, e.name || tr('Repas', 'Meals'), [X.spanText(e.start, e.end), e.place]),
    h('section', { class: 'hello' }, h('div', {}, h('span', { class: chef ? 'teamname2' : '' }, chef ? tr(/^[ée]quipe/i.test(S.team.name) ? S.team.name : 'Équipe ' + S.team.name, S.team.name) : tr('Équipe', 'Team')), h('h1', {}, chef ? `${tr('Bonjour', 'Hello')} ${chef.first}` : S.team.name)),
      !admin && chef && h('button', { class: 'ib', 'aria-label': tr('Réglages', 'Settings'), onclick: () => { profile = true; render(); scrollTo(0, 0); } }, I.gear())),
    !all.length && h('div', { class: 'card empty' }, h('b', {}, tr('Aucun repas pour le moment', 'No meals yet'))),
    todo[0] ? hero(todo[0]) : all.length > past.length && h('div', { class: 'card alldone' }, h('span', { class: 'check' }, I.check()), h('b', {}, tr('Tout est commandé', 'Everything is ordered'))),
    next.length > 0 && [h('h2', { class: 'kick' }, tr('Vos repas', 'Your meals')), h('div', { class: 'card list' }, next.map(mealRow))],
    past.length > 0 && h('details', { class: 'pastl' }, h('summary', {}, `${tr('Repas passés', 'Past meals')} (${past.length})`), h('div', { class: 'card list' }, past.map(mealRow))),
  ];
}

// Alerte d'heure limite : discrète, puis rouge dans les SOON dernières minutes, et après.
// Elle ne bloque rien : c'est l'admin qui verrouille le repas.
function deadlineBox(s) {
  const m = s.m, { o, readonly } = status(s), left = X.minutesLeft(m), pending = !o || editing;
  if (readonly || left == null || !pending) return null;
  const who = S.event.prod || tr('l’organisateur', 'the organiser'), at = X.hour(m.deadline);
  if (left > SOON) return h('div', { class: 'deadline calm', id: 'dl' }, I.clock(), h('span', {}, `${tr('Commander avant', 'Order before')} ${at}`, left > 0 && h('small', {}, tr(` · encore ${dur(left)}`, ` · ${dur(left)} left`))));
  const [title, sub] = left > 0
    ? [tr(`Plus que ${left} min !`, `Only ${left} min left!`), tr(`Valide avant ${at} : ${who} va verrouiller le repas.`, `Confirm before ${at}: ${who} will lock the meal.`)]
    : [tr(`Heure limite dépassée (${at})`, `Deadline passed (${at})`), tr(`Valide tout de suite : ${who} peut verrouiller à tout moment.`, `Confirm now: ${who} may lock it at any time.`)];
  return h('div', { class: 'deadline alarm', id: 'dl', role: 'alert' }, h('span', { 'aria-hidden': 'true' }, '⏰'), h('div', {}, h('b', {}, title), h('div', {}, sub)));
}
const tile = (name, time) => h('div', {}, h('span', {}, name), h('b', {}, X.hour(time)));
function mealView(s) {
  const m = s.m, r = rest(s), { o, redo, readonly } = status(s);
  return [
    topbar(home, X.mealName(m), S.team.name),
    h('section', { class: 'card info' },
      h('p', { class: 'kicker' }, [s.both && sitting(s.svc), m.mode ? tr('Repas apporté', 'Meal brought') : tr('Au restaurant', 'At the restaurant')].filter(Boolean).join(' · ')),
      h('h1', {}, r.name),
      s.time && h('div', { class: 'times' }, tile(m.mode ? tr('Repas', 'Meal') : tr('Rendez-vous', 'Meet at'), s.time), X.endOf(m, s.time) && tile(tr('Reprise', 'Back to work'), X.endOf(m, s.time))),
      m.mode ? h('p', { class: 'addr' }, I.pin(), tr('Repas apporté : ', 'Meal brought to: ') + S.event.place)
        : r.address && h('a', { class: 'addr', href: X.mapsUrl(r.name, r.address), target: '_blank', rel: 'noopener' }, I.pin(), h('span', {}, r.address), I.next()),
      m.info && h('p', { class: 'note' }, m.info)),
    admin && m.locked && h('div', { class: 'lock' }, svg(ICONS.lock), h('div', {}, tr('Repas verrouillé pour les équipes. Toi, tu peux modifier.', 'Meal locked for the teams. You can still edit it.'))),
    deadlineBox(s),
    !readonly && redo && X.isStale(o, m) && h('div', { class: 'warn' }, tr('Le restaurant a changé : refais ton choix.', 'The restaurant has changed: please choose again.')),
    readonly ? frozen(s, r) : o && !editing ? done(s, o, r) : editor(s, r),
  ];
}

// Icône et nom si le chef ajoute la page à l'écran d'accueil depuis son navigateur.
function manifest() {
  if (admin || document.querySelector('link[rel=manifest]')) return;
  const icon = (n) => ({ src: `${location.origin}/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' });
  const m = { name: tr(`Repas ${S.team.name}`, `Meals · ${S.team.name}`), short_name: tr('Repas', 'Meals'), start_url: location.href, scope: location.origin + '/', display: 'standalone', background_color: '#101219', theme_color: '#101219', icons: [icon(192), icon(512)] };
  document.head.append(h('link', { rel: 'manifest', href: 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(m)) }));
}

// Onglet de rubrique actif selon la position dans la carte.
function onScroll() {
  const tabs = root.querySelector('.stabs'); if (!tabs) return;
  const lim = tabs.getBoundingClientRect().bottom + 12; let cur = null;
  for (const hd of root.querySelectorAll('h2.sec')) if (hd.getBoundingClientRect().top <= lim) cur = hd.id;
  for (const b of tabs.children) {
    const on = b.dataset.id === (cur || tabs.children[0].dataset.id);
    if (on !== (b.getAttribute('aria-current') === 'true')) { b.setAttribute('aria-current', String(on)); if (on) tabs.scrollTo({ left: b.offsetLeft - 16, behavior: 'smooth' }); }
  }
}
addEventListener('scroll', onScroll, { passive: true });

function render() {
  if (!S) return;
  setBrand(S.event);
  const s = slotId && slot();
  document.documentElement.lang = X.getLang();
  document.title = tr(`Repas ${S.team.name}`, `Meals · ${S.team.name}`);
  const kids = !admin && !S.team.chef && !langChosen ? langView() : !admin && (!S.team.chef || profile) ? profileView()
    : [admin && h('div', { class: 'warn' }, tr(`Mode admin : tu modifies les commandes de ${S.team.name}. `, `Admin mode: you are editing ${S.team.name}’s orders. `), h('a', { href: '/admin' }, tr("Retour à l'admin", 'Back to the console'))), s ? mealView(s) : landing(), contactCard()];
  root.replaceChildren(...[kids].flat(Infinity).filter(Boolean));
  document.body.classList.toggle('locked', !!(s && cartOpen));
  const t = root.querySelector('.top'); if (t) document.documentElement.style.setProperty('--toph', t.offsetHeight + 'px');
  root.querySelectorAll('.pills').forEach((p) => { const b = p.querySelector('[aria-checked=true]'); p.scrollLeft = b ? b.offsetLeft - p.clientWidth / 2 + b.offsetWidth / 2 : 0; });
  bump = pop = fresh = false; onScroll();
}

async function poll() {
  if (document.hidden || busy) return;
  try {
    const data = await call('state');
    if (S && JSON.stringify(data) === JSON.stringify(S)) return;
    if (busy || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || (S && root.querySelector('form.profile'))) return;
    const first = !S;
    setData(data);
    if (first) manifest();
    if (first && history.state?.slot) open(history.state.slot);
    if (first && admin && new URLSearchParams(location.search).get('repas')) open(new URLSearchParams(location.search).get('repas'));
    render();
  } catch (e) {
    if (!S || e.status === 403 || e.status === 401 || e.status === 410) { S = null; root.replaceChildren(h('header', { class: 'brand' }, logo()), h('h1', {}, e.status === 410 ? tr('C’est terminé', 'It’s over') : e.status === 403 ? tr('Lien non valable', 'Invalid link') : e.status === 401 ? 'Session expirée' : tr('Connexion impossible', 'Cannot connect')), h('p', {}, e.message), e.status === 401 ? h('a', { class: 'btn', href: '/admin' }, "Aller à l'admin") : e.status === 403 || e.status === 410 ? '' : h('button', { onclick: () => location.reload() }, tr('Réessayer', 'Try again'))); }
  }
}
applyTheme();
footer();
await poll();
setInterval(poll, 15000);
// Comptes à rebours : rafraîchis toutes les 20 s, sauf pendant une saisie.
setInterval(() => {
  if (!S || busy || document.hidden || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  render();
}, 20000);
document.addEventListener('visibilitychange', poll);
