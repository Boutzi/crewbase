import { h, toast, api, ls, stepper, svg, ICONS, logo, footer, setBrand } from './ui.js';
import * as X from './shared.js';

const root = document.getElementById('app');
// /e#<token> pour une équipe ; /e#admin=<équipe> quand l'admin (connecté) modifie à sa place.
const hash = location.hash.slice(1);
const admin = hash.startsWith('admin=') ? hash.slice(6) : null;
const call = (path, o = {}) => api((admin ? `admin/team/${encodeURIComponent(admin)}/` : 'chef/') + path, { ...o, headers: admin ? {} : { 'x-team-token': hash } });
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
  pin: () => line('M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'),
};
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;
const dur = (n) => (n >= 1440 ? `${Math.round(n / 1440)} j` : n >= 60 ? `${Math.floor(n / 60)}h${String(n % 60).padStart(2, '0')}` : `${n} min`);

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
  document.title = `Repas ${S.team.name}`;
  if (!slotId) return;
  const s = slot();
  if (!s) { slotId = null; toast("Ce repas n'est plus disponible"); return; }
  const now = status(s).readonly;
  if (draft.restaurantId !== s.m.restaurantId) { toast('Le restaurant a changé'); open(slotId); }
  else if (was !== now) { if (s.m.locked && now) toast('Ce repas vient d’être verrouillé'); open(slotId); }
  else if (!editing || now) open(slotId);
}

async function save(empty, reset) {
  if (busy) return;
  if (!empty && !draft.people) return toast('Indique combien vous êtes');
  busy = true; render();
  const s = slot();
  try {
    const body = empty ? { ...draft, lines: [], people: 0 } : { ...draft, lines: draft.lines.filter((l) => l.free == null || l.free.trim()) };
    const data = await call('order', { method: 'PUT', body: { ...body, mealId: s.m.id, svc: s.svc, reset } });
    ls.set(dkey(), null); S = data; open(slotId); justSaved = pop = !empty && !reset;
    if (history.state?.cart) history.back(); // referme le récap sans laisser de doublon dans l'historique
    scrollTo(0, 0); toast(reset ? 'Commande remise à zéro' : empty ? 'C’est noté' : 'Commande enregistrée');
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
  if (!confirm(o ? 'Remettre cette commande à zéro ? Elle sera effacée et il faudra la refaire.' : 'Tout effacer ?')) return;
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
      h('button', { type: 'button', class: 'ib ghost', 'aria-label': 'Fermer', onclick: () => d.close() }, I.close())),
    h('form', { method: 'dialog', onsubmit: () => add({ item: item.id, opts }, 1) },
      groups.map((g) => h('fieldset', { class: 'grp' }, h('legend', {}, g.name), h('div', { class: 'choices' + (g.choices.length > 4 ? ' many' : '') }, g.choices.map((c) => {
        if (c.none) opts[g.id] = c.name;
        return h('label', { class: 'choice' + (c.out ? ' off' : '') }, h('input', { type: 'radio', name: g.id, required: true, disabled: c.out, checked: !!c.none, onchange: () => (opts[g.id] = c.name) }),
          h('span', {}, c.name), c.out ? h('small', {}, 'indisponible') : c.price ? h('small', {}, '+' + X.euro(c.price)) : null);
      })))),
      h('button', { class: 'go wide big' }, 'Ajouter'))));
  document.body.append(d); d.showModal();
}

function itemRow(item) {
  const r = rest(), m = slot().m, mine = draft.lines.filter((l) => l.item === item.id), multi = X.groupsOf(r, item).length > 0;
  const n = mine.reduce((t, l) => t + l.qty, 0);
  return h('div', { class: 'dish' + (item.out ? ' off' : '') + (n ? ' in' : '') },
    h('div', { class: 'dtop' },
      h('div', { class: 'dinfo' }, h('b', {}, item.name), item.desc && h('span', { class: 'desc' }, item.desc), item.price ? h('span', { class: 'price' }, X.euro(item.price)) : null),
      item.out ? h('span', { class: 'tag off' }, 'Indisponible')
        : multi ? h('div', { class: 'step' }, h('button', { class: 'plus', 'aria-label': 'Ajouter ' + item.name, onclick: () => pick(item) }, '+'))
          : stepper(mine[0]?.qty || 0, (q) => add({ item: item.id, opts: {} }, q - (mine[0]?.qty || 0)), item.name)),
    multi && mine.filter((l) => !X.problem(l, r, m)).map((l) => h('div', { class: 'sub' }, h('span', {}, X.label(l, r)), stepper(l.qty, (q) => add(l, q - l.qty), X.label(l, r)))));
}

// Nombre de convives : pastilles qui défilent sous le pouce.
function peoplePick() {
  return h('section', { class: 'card people' }, h('div', { class: 'phead' }, h('b', {}, 'Combien êtes-vous ?'), draft.people ? h('span', { class: 'count' }, `${draft.people} pers.`) : null),
    h('div', { class: 'pills', role: 'radiogroup', 'aria-label': 'Nombre de personnes' }, Array.from({ length: 40 }, (_, i) => i + 1).map((n) =>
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
    broken.length > 0 && h('div', { class: 'warn' }, 'À remplacer avant de valider :', broken.map((l) => h('div', { class: 'row' },
      h('span', {}, `${l.qty} × ${X.label(l, r)} : ${X.problem(l, r, m, past)}`), h('button', { onclick: () => { draft.lines.splice(draft.lines.indexOf(l), 1); keep(); render(); } }, 'Retirer')))),
    peoplePick(),
    r.photos.length > 0 && h('details', { class: 'card photos', open: free }, h('summary', {}, 'Voir la carte du restaurant'), r.photos.map((p) => p.type === 'application/pdf'
      ? h('a', { class: 'btn wide', href: '/api/photo/' + p.id, target: '_blank' }, 'Ouvrir la carte (PDF)')
      : h('a', { href: '/api/photo/' + p.id, target: '_blank' }, h('img', { class: 'photo', src: '/api/photo/' + p.id, alt: 'Carte du restaurant' })))),
    hidden.length > 0 && h('div', { class: 'card menu' }, h('h3', {}, 'Déjà dans ta commande'), hidden.map((l) => h('div', { class: 'sub' }, h('span', {}, X.label(l, r)), stepper(l.qty, (q) => add(l, q - l.qty), X.label(l, r))))),
    sections.length > 1 && h('nav', { class: 'stabs', 'aria-label': 'Rubriques' }, sections.map((x) => h('button', { 'data-id': x.id, onclick: () => document.getElementById(x.id).scrollIntoView({ behavior: 'smooth' }) }, x.name))),
    sections.map((x) => [h('h2', { id: x.id, class: 'sec' }, x.name), h('div', { class: 'card menu' }, x.items.map(itemRow))]),
    (free || frees.length > 0) && h('div', { class: 'card menu' }, h('h3', {}, 'Écris les plats'), frees.map((l) => h('div', { class: 'sub' },
      h('input', { value: l.free, maxlength: 120, placeholder: 'Ex. Entrecôte, à point', 'aria-label': 'Plat', oninput: (e) => { l.free = e.target.value; keep(); }, onchange: () => setTimeout(render) }),
      stepper(l.qty, (q) => setFree(l, q), 'ce plat'))),
      free && h('button', { class: 'wide', onclick: () => { draft.lines.push({ free: '', qty: 1 }); render(); } }, '+ Un autre plat')),
    h('button', { class: 'link skip', onclick: () => confirm('Confirmer : personne de ton équipe ne mange à ce repas ?') && save(true) }, 'On ne mange pas à ce repas'),
    h('div', { class: 'cartdock' }, h('button', { class: 'cartbar' + (left != null ? ' urgent' : '') + (bump ? ' bump' : ''), disabled: !count, onclick: openCart },
      h('span', { class: 'bag' }, I.bag(), count ? h('i', {}, String(count)) : null),
      h('span', { class: 'what' }, h('b', {}, count ? what : 'Choisis les plats'),
        h('span', {}, [draft.people ? `${draft.people} pers.` : 'Combien êtes-vous ?', left != null && (left > 0 ? `⏰ ${left} min` : '⏰ heure dépassée')].filter(Boolean).join(' · '))),
      count ? h('span', { class: 'cta' }, 'Valider', I.next()) : null)),
    cartOpen && count > 0 && cartSheet(s, r),
  ];
}

// Récapitulatif avant validation : on relit, on ajuste, on valide.
function cartSheet(s, r) {
  const { valid, count, what } = tally(r), { o, past } = status(s), left = urgency(s.m);
  const broken = draft.lines.some((l) => X.problem(l, r, s.m, past));
  return [h('div', { class: 'scrim', onclick: closeCart }),
    h('section', { class: 'sheet open', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Ta commande' }, h('div', { class: 'sin' },
      h('div', { class: 'grab', 'aria-hidden': 'true' }),
      h('div', { class: 'shead' }, h('div', {}, h('h2', {}, 'Ta commande'), h('span', { class: 'mute' }, what)), h('button', { class: 'ib ghost', 'aria-label': 'Fermer', onclick: closeCart }, I.close())),
      h('div', { class: 'lines' }, valid.map((l) => h('div', { class: 'line' }, h('span', {}, X.label(l, r)), stepper(l.qty, (q) => (l.free != null ? setFree(l, q) : add(l, q - l.qty)), X.label(l, r))))),
      peoplePick(),
      h('p', { class: 'forteam' }, 'Commande au nom de ', h('b', {}, /^[ée]quipe\b/i.test(S.team.name) ? S.team.name : 'l’équipe ' + S.team.name)),
      h('label', { class: 'note' }, 'Remarque pour le restaurant', h('textarea', { value: draft.note, maxlength: 500, rows: 2, placeholder: 'Allergie, sans porc, cuisson…', oninput: (e) => { draft.note = e.target.value; keep(); } })),
      h('button', { class: 'go wide big' + (left != null ? ' pulse' : ''), disabled: busy || !count || broken, onclick: () => save() }, busy ? 'Envoi…' : draft.people ? `Valider pour ${draft.people} pers.` : 'Valider'),
      canReset() && h('button', { class: 'link danger', disabled: busy || !(o || count || draft.note), onclick: reset }, o ? 'Remettre à zéro' : 'Tout effacer')))];
}

function shareText(s, r) {
  const m = s.m, end = X.endOf(m, s.time);
  return [`🍽️ *${X.mealName(m)}*${s.both ? ` (service ${s.svc})` : ''}`, `*${r.name}*`,
    s.time && (m.mode ? `Repas à ${X.hour(s.time)}` : `Rendez-vous sur place à ${X.hour(s.time)}`), end && `Reprise du travail à ${X.hour(end)}`,
    m.mode ? `Repas apporté : ${S.event.place}` : r.address && `📍 ${r.address}\n${X.mapsUrl(r.name, r.address)}`, m.info].filter(Boolean).join('\n');
}
function recap(s, o, r, title) {
  const eat = o.lines.length > 0, { what } = { what: [X.countDishes(o.lines, r) && plural(X.countDishes(o.lines, r), 'plat'), X.countExtras(o.lines, r) && plural(X.countExtras(o.lines, r), 'boisson')].filter(Boolean).join(' · ') };
  return [h('h2', {}, eat ? title : 'Pas de repas pour vous'),
    eat && h('p', { class: 'mute' }, [plural(o.people, 'personne'), what].join(' · ')),
    eat && h('div', { class: 'lines' }, o.lines.map((l) => h('div', { class: 'line' }, h('span', {}, X.label(l, r)), h('b', {}, '× ' + l.qty)))),
    o.note && h('p', { class: 'remark' }, o.note),
    eat && h('a', { class: 'btn wa wide', href: 'https://wa.me/?text=' + encodeURIComponent(shareText(s, r)), target: '_blank', rel: 'noopener' }, svg(ICONS.whatsapp), 'Partager à mon équipe')];
}
function done(s, o, r) {
  const eat = o.lines.length > 0;
  return h('section', { class: 'card done' + (pop ? ' pop' : '') },
    h('div', { class: 'check' + (eat ? '' : ' no') }, eat ? I.check() : I.close()),
    recap(s, o, r, justSaved ? 'Commande envoyée' : 'Commande enregistrée'),
    h('div', { class: 'acts' }, h('button', { onclick: () => { editing = true; justSaved = false; render(); } }, 'Modifier'),
      canReset() && h('button', { class: 'danger', disabled: busy, onclick: reset }, 'Remettre à zéro')));
}
// Repas verrouillé ou passé : tout se relit, rien ne se modifie.
function frozen(s, r) {
  const { o, past, locked } = status(s), who = X.callName(S.contact) || 'l’organisateur', stale = o && X.isStale(o, s.m);
  const why = past ? ['Repas passé', ''] : locked ? ['Repas verrouillé', `Pour un changement, contacte ${who}.`] : ['Commandes closes', `Pour un changement, contacte ${who}.`];
  return [h('div', { class: 'lock', role: 'status' }, svg(ICONS.lock), h('div', {}, h('b', {}, why[0]), why[1] && h('div', {}, why[1]))),
    !o || stale ? h('div', { class: 'card empty' }, 'Aucune commande pour ce repas.') : h('section', { class: 'card done ro' }, recap(s, o, r, 'Votre commande'))];
}

// Fiche du chef d'équipe : demandée à la première visite, modifiable ensuite.
function profileView() {
  const c = S.team.chef || {}, [code, num] = X.phoneSplit(c.phone);
  const first = h('input', { autocomplete: 'given-name', required: true, maxlength: 40, value: c.first || '' });
  const last = h('input', { autocomplete: 'family-name', required: true, maxlength: 40, value: c.last || '' });
  const cc = h('select', { 'aria-label': 'Indicatif', autocomplete: 'tel-country-code' }, X.COUNTRIES.map(([k, f]) => h('option', { value: k, selected: k === code }, `${f} +${k}`)));
  const tel = h('input', { type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', required: true, value: num, placeholder: '6 12 34 56 78', 'aria-label': 'Numéro' });
  const submit = async (e) => {
    e.preventDefault();
    const phone = X.phoneJoin(cc.value, tel.value);
    if (!phone) return toast('Numéro de téléphone incomplet');
    if (busy) return;
    busy = true;
    try { S = await call('profile', { method: 'PUT', body: { first: first.value, last: last.value, phone } }); profile = false; toast('Enregistré'); }
    catch (x) { toast(x.message); }
    busy = false; render();
  };
  return [topbar(c.first ? () => { profile = false; render(); } : null, S.event.name || 'Repas', S.team.name),
    h('section', { class: 'hello' }, h('div', {}, h('span', {}, c.first ? 'Ma fiche' : 'Bienvenue'), h('h1', {}, S.team.name))),
    h('form', { class: 'card profile', onsubmit: submit }, h('h2', {}, "Chef d'équipe"),
      h('div', { class: 'two' }, h('label', {}, 'Prénom', first), h('label', {}, 'Nom', last)),
      h('label', {}, 'Téléphone', h('div', { class: 'tel' }, cc, tel)),
      h('button', { class: 'go wide big' }, c.first ? 'Enregistrer' : 'Continuer'),
      h('p', { class: 'privacy' }, 'Ton nom et ton numéro servent seulement à organiser les repas de cet événement. Ils sont effacés automatiquement 7 jours après le dernier repas. ', h('a', { href: '/legal#confidentialite', target: '_blank' }, 'En savoir plus')))];
}

function contactCard() {
  const c = S.contact, intl = X.phoneIntl(c.phone);
  const name = X.callName(c);
  if (!name || !intl) return null;
  return h('section', { class: 'contact2', 'aria-label': 'Contact' }, h('div', {}, h('span', {}, 'Une question ?'), h('b', {}, `Contacter ${name}${c.role ? ` (${c.role})` : ''}`)),
    h('a', { class: 'ib', href: 'tel:+' + intl, 'aria-label': 'Appeler ' + name }, svg(ICONS.phone)),
    h('a', { class: 'ib wa', href: X.waContact(c, S.team.name), target: '_blank', rel: 'noopener', 'aria-label': 'WhatsApp ' + name }, svg(ICONS.whatsapp)));
}

// Logo : retour à l'accueil de l'équipe (liste des repas), en haut de page.
const goHome = () => { if (profile && S.team.chef) { profile = false; render(); } else if (slotId) home(); scrollTo({ top: 0, behavior: 'smooth' }); };
const topbar = (back, title, sub) => h('header', { class: 'top' },
  back ? h('button', { class: 'ib ghost', 'aria-label': 'Retour', onclick: back }, I.back()) : logo(goHome),
  h('div', { class: 'ttl' }, h('b', {}, title), sub && h('span', {}, sub)));

function tagOf(s) {
  const { o, past, late, redo, locked } = status(s), left = X.minutesLeft(s.m), soon = !o && !past && !locked && left != null && left <= SOON;
  return past ? ['Passé', 'off'] : locked ? ['Verrouillé', 'off'] : redo ? ['À refaire', ''] : o ? [o.lines.length ? 'Commandé' : 'Sans repas', 'ok'] : late ? ['En retard', 'alert'] : soon ? [`${left} min`, 'alert'] : ['À commander', ''];
}
function mealRow(s) {
  const r = rest(s), [t, c] = tagOf(s), { locked, past } = status(s);
  return h('button', { class: 'mrow', onclick: () => go(s.id) },
    h('span', { class: 'mi' }, h('b', {}, X.mealName(s.m)), h('span', {}, [s.both && `Service ${s.svc}`, r.name, s.time && X.hour(s.time)].filter(Boolean).join(' · '))),
    h('span', { class: 'tag ' + c }, locked && !past && svg(ICONS.lock), t), I.next());
}
// La prochaine commande à passer, en grand : c'est la seule chose à faire.
function hero(s) {
  const r = rest(s), { redo } = status(s), left = X.minutesLeft(s.m), urgent = left != null && left <= SOON;
  return h('button', { class: 'hero' + (urgent ? ' urgent' : '') + (fresh ? ' enter' : ''), onclick: () => go(s.id) },
    h('span', { class: 'kicker' }, redo ? 'À refaire' : 'À commander'),
    h('b', { class: 'hwhen' }, X.mealName(s.m)),
    h('span', { class: 'hwhere' }, [s.both && `Service ${s.svc}`, r.name, s.time && X.span(s.m, s.time)].filter(Boolean).join(' · ')),
    h('span', { class: 'hfoot' },
      left != null ? h('span', { class: 'cd' }, I.clock(), left > 0 ? `Avant ${X.hour(s.m.deadline)} · encore ${dur(left)}` : `Heure limite dépassée (${X.hour(s.m.deadline)})`) : h('span'),
      h('span', { class: 'cta' }, 'Commander', I.next())));
}
function landing() {
  const all = slots(), st = new Map(all.map((s) => [s, status(s)]));
  const todo = all.filter((s) => { const x = st.get(s); return !x.past && !x.readonly && (!x.o || x.redo); });
  const next = all.filter((s) => !st.get(s).past && s !== todo[0]), past = all.filter((s) => st.get(s).past), e = S.event, chef = S.team.chef;
  return [
    topbar(null, e.name || 'Repas', [e.dates, e.place].filter(Boolean).join(' · ')),
    h('section', { class: 'hello' }, h('div', {}, h('span', { class: chef ? 'teamname2' : '' }, chef ? (/^[ée]quipe/i.test(S.team.name) ? S.team.name : 'Équipe ' + S.team.name) : 'Équipe'), h('h1', {}, chef ? `Bonjour ${chef.first}` : S.team.name)),
      !admin && chef && h('button', { class: 'ib', 'aria-label': 'Ma fiche', onclick: () => { profile = true; render(); scrollTo(0, 0); } }, I.user())),
    !all.length && h('div', { class: 'card empty' }, h('b', {}, 'Aucun repas pour le moment')),
    todo[0] ? hero(todo[0]) : all.length > past.length && h('div', { class: 'card alldone' }, h('span', { class: 'check' }, I.check()), h('b', {}, 'Tout est commandé')),
    next.length > 0 && [h('h2', {}, 'Vos repas'), h('div', { class: 'card list' }, next.map(mealRow))],
    past.length > 0 && h('details', { class: 'pastl' }, h('summary', {}, `Repas passés (${past.length})`), h('div', { class: 'card list' }, past.map(mealRow))),
  ];
}

// Alerte d'heure limite : discrète, puis rouge dans les SOON dernières minutes, et après.
// Elle ne bloque rien : c'est l'admin qui verrouille le repas.
function deadlineBox(s) {
  const m = s.m, { o, readonly } = status(s), left = X.minutesLeft(m), pending = !o || editing;
  if (readonly || left == null || !pending) return null;
  const who = S.event.prod || 'Arkane Média', at = X.hour(m.deadline);
  if (left > SOON) return h('div', { class: 'deadline', id: 'dl' }, I.clock(), h('span', {}, `Avant ${at}`, left > 0 && h('small', {}, ` · encore ${dur(left)}`)));
  const [title, sub] = left > 0
    ? [`Plus que ${left} min !`, `Valide avant ${at} : ${who} va verrouiller le repas.`]
    : [`Heure limite dépassée (${at})`, `Valide tout de suite : ${who} peut verrouiller à tout moment.`];
  return h('div', { class: 'deadline alarm', id: 'dl', role: 'alert' }, h('span', { 'aria-hidden': 'true' }, '⏰'), h('div', {}, h('b', {}, title), h('div', {}, sub)));
}
const tile = (name, time) => h('div', {}, h('span', {}, name), h('b', {}, X.hour(time)));
function mealView(s) {
  const m = s.m, r = rest(s), { o, redo, readonly } = status(s);
  return [
    topbar(home, X.mealName(m), S.team.name),
    h('section', { class: 'card info' },
      s.both && h('span', { class: 'pill' }, 'Service ' + s.svc),
      h('h1', {}, r.name),
      s.time && h('div', { class: 'times' }, tile(m.mode ? 'Repas' : 'Rendez-vous', s.time), X.endOf(m, s.time) && tile('Reprise', X.endOf(m, s.time))),
      m.mode ? h('p', { class: 'addr' }, I.pin(), `Repas apporté : ${S.event.place}`)
        : r.address && h('a', { class: 'addr', href: X.mapsUrl(r.name, r.address), target: '_blank', rel: 'noopener' }, I.pin(), h('span', {}, r.address), I.next()),
      m.info && h('p', { class: 'note' }, m.info)),
    admin && m.locked && h('div', { class: 'lock' }, svg(ICONS.lock), h('div', {}, 'Repas verrouillé pour les équipes. Toi, tu peux modifier.')),
    deadlineBox(s),
    !readonly && redo && X.isStale(o, m) && h('div', { class: 'warn' }, 'Le restaurant a changé : refais ton choix.'),
    readonly ? frozen(s, r) : o && !editing ? done(s, o, r) : editor(s, r),
  ];
}

// Icône et nom si le chef ajoute la page à l'écran d'accueil depuis son navigateur.
function manifest() {
  if (admin || document.querySelector('link[rel=manifest]')) return;
  const icon = (n) => ({ src: `${location.origin}/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' });
  const m = { name: `Repas ${S.team.name}`, short_name: 'Repas', start_url: location.href, scope: location.origin + '/', display: 'standalone', background_color: '#101219', theme_color: '#101219', icons: [icon(192), icon(512)] };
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
  const kids = !admin && (!S.team.chef || profile) ? profileView()
    : [admin && h('div', { class: 'warn' }, `Mode admin : tu modifies les commandes de ${S.team.name}. `, h('a', { href: '/admin' }, "Retour à l'admin")), s ? mealView(s) : landing(), contactCard()];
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
    if (!S || e.status === 403 || e.status === 401 || e.status === 410) { S = null; root.replaceChildren(h('header', { class: 'brand' }, logo()), h('h1', {}, e.status === 410 ? 'Événement terminé' : e.status === 403 ? 'Lien non valable' : e.status === 401 ? 'Session expirée' : 'Connexion impossible'), h('p', {}, e.message), e.status === 401 ? h('a', { class: 'btn', href: '/admin' }, "Aller à l'admin") : e.status === 403 || e.status === 410 ? '' : h('button', { onclick: () => location.reload() }, 'Réessayer')); }
  }
}
footer();
await poll();
setInterval(poll, 15000);
// Comptes à rebours : rafraîchis toutes les 20 s, sauf pendant une saisie.
setInterval(() => {
  if (!S || busy || document.hidden || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  render();
}, 20000);
document.addEventListener('visibilitychange', poll);
