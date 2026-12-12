import { DurableObject } from 'cloudflare:workers';
import { applyMcdo } from './mcdo.js';
import { DEFAULT_PRODUCTS, cleanRegie, learn } from '../public/regie-core.js';
import { applyBertrand } from './bertrand.js';
import { KINDS, isPast, svcView, svcsOf, assigned, parseOrderId, phoneIntl, ROLES, MAX_SVC, needsRedo, problem, label, findItem, isStale, visibleMenu } from '../public/shared.js';

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (error, status = 400) => json({ error }, status);
// Messages d'erreur en anglais quand la page (chef ou console) l'est : en-tête x-lang.
const EN = {
  "Ce lien n'est plus valable. Demande le lien de ton équipe à l'organisateur.": 'This link is no longer valid. Ask the organiser for your team’s link.',
  'Indique ton prénom, ton nom et un numéro de téléphone valable.': 'Enter your first name, last name and a valid phone number.',
  "Ce repas n'existe plus": 'This meal no longer exists',
  "Ton équipe n'est pas prévue pour ce repas.": 'Your team is not planned for this meal.',
  "Ce service n'existe plus": 'This sitting no longer exists',
  'Ce repas est verrouillé.': 'This meal is locked.',
  'Ce repas est passé.': 'This meal is over.',
  'Le restaurant vient de changer : refais ton choix.': 'The restaurant has just changed: please choose again.',
  "Cette commande vient d'être modifiée ailleurs.": 'This order has just been changed on another device.',
  'Choisis les plats dans la carte.': 'Choose the dishes from the menu.',
  'Introuvable': 'Not found',
  'Indique combien vous êtes': 'Enter how many of you there are',
  'Choisis au moins un plat': 'Choose at least one dish',
  'Erreur du serveur, réessaie': 'Server error, please try again',
  'Connecte-toi pour continuer': 'Sign in to continue',
  "Le mot de passe admin n'est pas configuré": 'The admin password is not set up',
  "Trop d'essais. Réessaie dans 5 min.": 'Too many attempts. Try again in 5 min.',
  'Mot de passe incorrect': 'Wrong password',
  'Ajoute d’abord des jours de repas à venir : sinon les données seraient effacées aussitôt.': 'First add upcoming meal days: otherwise the data would be erased straight away.',
  "Cette équipe n'existe plus": 'This team no longer exists',
  'Format non accepté : photo ou PDF uniquement': 'Format not accepted: photo or PDF only',
  'Fichier trop lourd (1,9 Mo maximum) : prends plutôt une photo': 'File too large (1.9 MB maximum): take a photo instead',
  "L'admin a été modifié ailleurs : la page a été rechargée, refais ta modification.": 'The console was changed elsewhere: the page has been reloaded, please make your change again.',
  'Données invalides': 'Invalid data',
  'Garde au moins un jour.': 'Keep at least one day.',
  'Date invalide ou en double.': 'Invalid or duplicate date.',
  'Décalage invalide.': 'Invalid shift.',
  'Ce jour n’existe plus.': 'This day no longer exists.',
  'Ce jour existe déjà.': 'This day already exists.',
  'Bilan déjà enregistré.': 'Report already saved.',
  'Ce fichier n’est pas une sauvegarde valide.': 'This file is not a valid backup.',
  'Projet clôturé : rouvre-le pour le modifier.': 'Project closed: reopen it to make changes.',
  "Ce projet n'existe plus": 'This project no longer exists',
  'Indique le nom du projet.': 'Enter the project name.',
  'Choisis au moins un jour et un repas.': 'Choose at least one day and one meal.',
};
const PARTS = [[/^Trop d'essais\. Réessaie dans (\d+) min\.$/, 'Too many attempts. Try again in $1 min.'], [/^« (.+) » a déjà été commandé : masque-le au lieu de le supprimer\.$/, '“$1” has already been ordered: hide it instead of deleting it.'], [/^Plat supprimé/, 'Deleted dish'], [/ : plus à la carte$/, ': no longer on the menu'], [/ : Plus à la carte$/, ': no longer on the menu'], [/ : Indisponible : /, ': unavailable: '], [/ : Indisponible$/, ': unavailable'], [/ : (.+) à choisir$/, ': choose $1']];
async function inLang(res, lang) {
  if (lang !== 'en' || res.ok) return res;
  const { error } = await res.clone().json().catch(() => ({}));
  if (!error) return res;
  const en = EN[error] ?? PARTS.reduce((t, [a, b]) => t.replace(a, b), error);
  return json({ error: en }, res.status);
}
const text = (v, max) => String(v ?? '').trim().slice(0, max);
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_FILE = 1_900_000; // une valeur stockée est limitée à 2 Mo
const COOKIE = '__Host-admin', SESSION_S = 7 * 86400;
const MAX_TRIES = 5, BLOCK_MS = 5 * 60_000;
const KEEP_DAYS = 7, DAY = 86_400_000; // données personnelles effacées 7 jours après le dernier repas
// Fin de conservation : minuit (heure de Paris, à une heure près) après le 7e jour qui suit le dernier repas.
const SLOTS = ['matin', 'midi', 'soir'];
const isoDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '') && !Number.isNaN(Date.parse(d));
// Dates du projet : du premier au dernier jour, repas ou pas. Anciens projets : déduites des repas.
const spanOf = (c) => {
  if (isoDay(c.event?.start) && isoDay(c.event?.end)) return [c.event.start, c.event.end];
  const d = (c.meals || []).map((m) => m.date).sort();
  return [d[0] || '', d.at(-1) || ''];
};
const purgeAt = (c) => { const last = spanOf(c)[1]; return last ? Date.parse(last + 'T00:00:00+01:00') + (KEEP_DAYS + 1) * DAY : null; };

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const newToken = () => random(24); // 24 octets aléatoires
const sha = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const sameText = async (a, b) => { const [x, y] = await Promise.all([sha(a), sha(b)]); return crypto.subtle.timingSafeEqual(x, y); };
const orderKey = (meal, team, svc) => `order:${meal}:${team}${svc > 1 ? ':' + svc : ''}`;

const DEFAULTS = {
  event: { prod: 'Arkane Média', name: '5ᵉ CONGRÈS NATIONAL DES COMMISSAIRES DE JUSTICE', dates: '10 & 11 décembre 2026', place: 'Palais des Congrès de Paris', address: '2 place de la Porte Maillot, 75017 Paris' },
  contact: { first: 'Joseph', last: 'Girardi', role: '', phone: '' },
};
// Fiche du chef d'équipe, saisie à sa première visite : prénom, nom, téléphone international.
function cleanChef(c) {
  if (!c) return null;
  const chef = { first: text(c.first, 40), last: text(c.last, 40), phone: phoneIntl(c.phone) ? '+' + phoneIntl(c.phone) : '', lang: c.lang === 'en' ? 'en' : 'fr' };
  return chef.first && chef.last && chef.phone ? chef : null;
}
// Contact des équipes (organisateur des repas) : prénom, nom, rôle, téléphone. Ancien format { name, phone } repris.
const cleanContact = (c = {}) => ({ first: text(c.first ?? c.name, 40), last: text(c.last, 40), nick: text(c.nick, 40), roleId: ROLES.some((r) => r[0] === c.roleId) ? c.roleId : '', role: text(c.role, 60), phone: text(c.phone, 30) });
const hhmm = (v) => (/^\d\d:\d\d$/.test(v || '') ? v : '');
function cleanSvc(s = {}) {
  return { restaurantId: text(s.restaurantId, 40), mode: ['emporter', 'livraison'].includes(s.mode) ? s.mode : '', pickup: hhmm(s.pickup), time: hhmm(s.time),
    deadline: hhmm(s.deadline), info: text(s.info, 500), ...(s.duration == null ? {} : { duration: Math.min(600, Math.max(0, Math.floor(Number(s.duration) || 0))) }) };
}
// Ancien repas (réglages au niveau du repas) : ils deviennent ceux du service 1. Un service 2 existant
// reprend les mêmes réglages, sauf son heure.
function migrateMeal(m, all) {
  if (m.services) return m;
  const s1 = cleanSvc(m), t2 = hhmm(m.time2) || hhmm(Object.values(m.splits || {})[0]), assign = {};
  if (t2) { for (const t of m.second || []) assign[t] = 2; for (const t of Object.keys(m.splits || {})) assign[t] = 'both'; }
  return { id: m.id, date: m.date, slot: m.slot, locked: !!m.locked, teams: m.teams || all, assign, services: t2 ? [s1, { ...s1, pickup: '', time: t2 }] : [s1] };
}
// Mise à jour des données enregistrées : on complète et on convertit, sans rien effacer.
function migrate(c) {
  const all = c.services.map((s) => s.id);
  return { ...c, v: 5, rev: c.rev + 1, event: c.event || DEFAULTS.event, contact: c.contact || DEFAULTS.contact,
    services: c.services.map((s) => ({ ...s, token: s.token || newToken() })), meals: c.meals.map((m) => migrateMeal(m, all)) };
}

// ---------- Plusieurs projets ----------
// Une seule base : chaque projet range ses réglages et commandes sous « ev:<id>: ».
// « events » : liste des projets ; « tok:<lien secret> » : projet de chaque équipe.
// Communs à tous : photos, sessions admin, résumés d'archives.
const newEvId = () => 'ev' + random(5);
const LANGS = ['fr', 'en'];
const lastDay = (c) => spanOf(c)[1];
const firstDay = (c) => spanOf(c)[0];
const todayParis = () => new Date().toLocaleDateString('sv', { timeZone: 'Europe/Paris' });
const blankMeal = (date, slot, teams) => ({ id: `${date}-${slot}`, date, slot, locked: false, teams, assign: {}, services: [cleanSvc()] });
const CLOSED = 'Projet clôturé : rouvre-le pour le modifier.';
const kindId = (k) => (KINDS.some((x) => x[0] === k) ? k : '');

class Ev {
  constructor(store, id) { this.s = store; this.st = store.ctx.storage; this.id = id; this.pre = `ev:${id}:`; }
  key(k) { return this.pre + k; }
  async config() {
    const c = await this.st.get(this.key('config'));
    if (c?.event && !(isoDay(c.event.start) && isoDay(c.event.end))) [c.event.start, c.event.end] = spanOf(c);
    return c;
  }
  // Clés du projet commençant par prefix, sans « ev:<id>: » (ex. « order:2027-12-09-midi:equipe »).
  async list(prefix) { return [...(await this.st.list({ prefix: this.key(prefix) }))].map(([k, v]) => [k.slice(this.pre.length), v]); }
  async state() {
    const c = await this.config(), orders = Object.fromEntries((await this.list('order:')).map(([k, v]) => [k.slice(6), v]));
    const archives = [...(await this.st.list({ prefix: 'archive:' })).values()];
    return { ...c, id: this.id, orders, archives, regie: await this.regie() };
  }
  // Table régie du projet ; tant qu'elle n'a pas été enregistrée : le catalogue appris sur les projets précédents.
  async regie() { return (await this.st.get(this.key('regie'))) || cleanRegie({}, (await this.st.get('regie:catalog')) || DEFAULT_PRODUCTS); }
  async saveRegie(b) {
    const c = await this.config(), cur = await this.regie();
    if (c.closed) return fail(CLOSED, 423);
    if (b?.rev !== cur.rev) return fail("L'admin a été modifié ailleurs : la page a été rechargée, refais ta modification.", 409);
    const next = cleanRegie(b, cur.products);
    delete next.bilan; if (cur.bilan) next.bilan = cur.bilan; // le bilan passe par sa propre route
    next.rev = cur.rev + 1;
    await this.st.put(this.key('regie'), next);
    return json(await this.state());
  }
  // Bilan de fin de projet : ajuste les quantités par personne ici, et dans le catalogue des prochains projets.
  async regieBilan(b) {
    const cur = await this.regie(), votes = cleanRegie({ bilan: { at: 1, votes: b?.votes } }).bilan?.votes || {};
    if (b?.rev !== cur.rev) return fail("L'admin a été modifié ailleurs : la page a été rechargée, refais ta modification.", 409);
    if (cur.bilan) return fail('Bilan déjà enregistré.', 409);
    for (const p of cur.products) p.per = learn(p.per, votes[p.id] || 0);
    const catalog = (await this.st.get('regie:catalog')) || DEFAULT_PRODUCTS;
    const merged = [...cur.products, ...catalog.filter((x) => !cur.products.some((p) => p.id === x.id))];
    await this.st.put('regie:catalog', merged.map(({ id, name, nameEn, unit, unitEn, per, pack, cat }) => ({ id, name, nameEn, unit, unitEn, per, pack, cat })));
    cur.bilan = { at: Date.now(), votes }; cur.rev++;
    await this.st.put(this.key('regie'), cur);
    return json(await this.state());
  }
  // Ce qu'une équipe a le droit de voir : ses services (restaurant, heure…), ses commandes, rien d'autre.
  async teamState(team) {
    const c = await this.config(), orders = {}, meals = [];
    for (const m of c.meals) {
      const svcs = svcsOf(m, team.id).map((n) => ({ svc: n, ...m.services[n - 1] })).filter((s) => c.restaurants.some((r) => r.id === s.restaurantId));
      if (!svcs.length) continue;
      for (const s of svcs) { const o = await this.st.get(this.key(orderKey(m.id, team.id, s.svc))); if (o) orders[`${m.id}:${s.svc}`] = o; }
      meals.push({ id: m.id, date: m.date, slot: m.slot, locked: m.locked, svcs });
    }
    return { eventId: this.id, team: { id: team.id, name: team.name, chef: team.chef || null }, event: c.event, contact: c.contact, orders, meals,
      restaurants: c.restaurants.filter((r) => meals.some((m) => m.svcs.some((s) => s.restaurantId === r.id))) };
  }
  // Index des liens secrets : retire ceux qui ont disparu, ajoute les nouveaux.
  async reindex(before, after) {
    const keep = new Set(after.map((s) => s.token));
    for (const s of before) if (!keep.has(s.token) && (await this.st.get('tok:' + s.token)) === this.id) await this.st.delete('tok:' + s.token);
    for (const s of after) await this.st.put('tok:' + s.token, this.id);
  }
  // Efface noms, téléphones et remarques ; garde repas, restaurants, quantités et montants pour les archives.
  async purge() {
    const c = await this.config();
    for (const s of c.services) delete s.chef; // les liens restent : ils affichent « projet terminé »
    c.contact = cleanContact();
    c.closed = Date.now(); c.rev++;
    await this.st.put(this.key('config'), c);
    for (const [k, o] of await this.list('order:')) if (o.note) await this.st.put(this.key(k), { ...o, note: '' });
    for (const [k] of await this.list('backup:')) await this.st.delete(this.key(k));
  }
  // Suppression complète : réglages, commandes, liens. Les photos restent (elles peuvent servir ailleurs).
  async remove() {
    const c = await this.config();
    for (const s of c?.services || []) if ((await this.st.get('tok:' + s.token)) === this.id) await this.st.delete('tok:' + s.token);
    for (const k of (await this.st.list({ prefix: this.pre })).keys()) await this.st.delete(k);
  }
  // restore : rechargement d'une sauvegarde. Les liens secrets et fiches des chefs viennent alors du fichier,
  // et l'état actuel est entièrement remplacé (pas de contrôle de révision ni d'articles déjà commandés).
  async saveConfig(b, restore = false) {
    const cur = await this.state();
    if (!restore && cur.closed) return fail(CLOSED, 423);
    if (!restore && b.rev !== cur.rev) return fail("L'admin a été modifié ailleurs : la page a été rechargée, refais ta modification.", 409);
    if (![b.services, b.meals, b.restaurants].every(Array.isArray) || !b.event || !b.contact) return fail('Données invalides');
    if (b.meals.some((m) => !isoDay(m.date) || !SLOTS.includes(m.slot) || m.id !== `${m.date}-${m.slot}`)
      || new Set(b.meals.map((m) => m.id)).size !== b.meals.length) return fail('Date invalide ou en double.');
    // Les liens secrets sont gérés ici uniquement : jamais repris de ce qu'envoie la page.
    // Une sauvegarde rechargée garde ses liens, sauf s'ils servent déjà à un autre projet.
    const services = [];
    for (const s of b.services) {
      const old = cur.services.find((x) => x.id === s.id), chef = restore ? (s.chef ? cleanChef(s.chef) : null) : 'chef' in s ? cleanChef(s.chef) : old?.chef || null;
      let token = old?.token || newToken();
      if (restore && /^[0-9a-f]{48}$/.test(s.token || '')) { const owner = await this.st.get('tok:' + s.token); token = !owner || owner === this.id ? s.token : newToken(); }
      services.push({ id: String(s.id), name: text(s.name, 60), token, ...(chef ? { chef } : {}) });
    }
    const ids = new Set(services.map((s) => s.id)), all = services.map((s) => s.id);
    // Une commande d'un service retiré à une équipe est gardée, mais n'est plus comptée.
    const meals = b.meals.map((x) => {
      const m = migrateMeal(x, all), teams = [...new Set(m.teams || [])].filter((t) => ids.has(t));
      const svcs = (Array.isArray(m.services) ? m.services : []).slice(0, MAX_SVC).map(cleanSvc);
      if (!svcs.length) svcs.push(cleanSvc());
      // Services de chaque équipe, en liste ; le service 1 seul est la valeur par défaut, non stockée.
      const assign = {};
      for (const t of teams) { const a = assigned({ ...m, services: svcs }, t); if (a.join() !== '1') assign[t] = a; }
      return { id: m.id, date: m.date, slot: m.slot, locked: !!m.locked, teams, assign, services: svcs };
    }).sort((a, z) => (a.id < z.id ? -1 : 1));
    // Un article déjà commandé ne peut qu'être masqué : le supprimer fausserait la compta.
    if (!restore) for (const [k, o] of Object.entries(cur.orders)) {
      const { mealId, teamId: t, svc } = parseOrderId(k), om = cur.meals.find((m) => m.id === mealId), v = om && svcView(om, svc);
      if (!ids.has(t) || !v || isStale(o, v)) continue;
      const was = cur.restaurants.find((r) => r.id === o.restaurantId), now = b.restaurants.find((r) => r.id === o.restaurantId);
      const lost = o.lines.find((l) => l.item && findItem(was, l.item) && !findItem(now, l.item));
      if (lost) return fail(`« ${label(lost, was)} » a déjà été commandé : masque-le au lieu de le supprimer.`, 409);
    }
    const event = Object.fromEntries(['prod', 'name', 'place', 'address'].map((k) => [k, text(b.event[k], 200)]));
    [event.start, event.end] = spanOf({ event: b.event, meals: b.meals });
    if (!event.start) return fail('Indique les dates du projet.');
    if (event.end < event.start || Date.parse(event.end) - Date.parse(event.start) > 366 * DAY) return fail('Dates du projet invalides.');
    if (b.meals.some((m) => m.date < event.start || m.date > event.end)) return fail('Des repas sont prévus hors des dates du projet.');
    // Marque de la production : logo (image déjà envoyée) et couleur dominante.
    event.logo = /^[0-9a-f-]{36}$/.test(b.event.logo || '') ? b.event.logo : '';
    event.color = /^#[0-9a-f]{6}$/i.test(b.event.color || '') ? b.event.color.toLowerCase() : '';
    event.logoInv = !!b.event.logoInv; // logo foncé : affiché en blanc sur fond sombre
    event.lang = LANGS.includes(b.event.lang) ? b.event.lang : cur.event?.lang || 'fr'; // langue du projet (annonces, accueil des chefs)
    event.kind = kindId(b.event.kind) || cur.event?.kind || ''; // type : long métrage, série, congrès…
    const contact = cleanContact(b.contact);
    const closed = restore ? (Number.isFinite(b.closed) ? b.closed : null) : cur.closed;
    const next = { v: 5, rev: (cur.rev || 0) + 1, services, meals, restaurants: b.restaurants, event, contact, ...(closed ? { closed } : {}) };
    if (restore) return next;
    await this.st.put(this.key('config'), next); await this.reindex(cur.services, next.services); await this.s.schedule();
    return json(await this.state());
  }
  // ---------- Changer les dates ----------
  // Un jour vers une autre date ({ from, to }), ou tout le projet décalé de N jours ({ by }).
  // Les repas gardent leurs réglages et leurs commandes (rangées sous l'identifiant du repas, qui contient la date).
  async move(b, rev) {
    const c = await this.config();
    if (c.closed) return fail(CLOSED, 423);
    if (rev !== c.rev) return fail("L'admin a été modifié ailleurs : la page a été rechargée, refais ta modification.", 409);
    const iso = (d) => /^\d{4}-\d\d-\d\d$/.test(d || '') && !Number.isNaN(Date.parse(d));
    const plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    let map;
    if (b.by != null) {
      const n = Math.trunc(Number(b.by));
      if (!n || Math.abs(n) > 3650) return fail('Décalage invalide.');
      map = (d) => plus(d, n);
      if (isoDay(c.event?.start) && isoDay(c.event?.end)) { c.event.start = plus(c.event.start, n); c.event.end = plus(c.event.end, n); }
    } else {
      if (!iso(b.from) || !iso(b.to)) return fail('Date invalide ou en double.');
      if (!c.meals.some((m) => m.date === b.from)) return fail('Ce jour n’existe plus.', 409);
      if (b.from !== b.to && c.meals.some((m) => m.date === b.to)) return fail('Ce jour existe déjà.');
      map = (d) => (d === b.from ? b.to : d);
    }
    const ren = {};
    for (const m of c.meals) { const d = map(m.date), id = `${d}-${m.slot}`; if (id !== m.id) ren[m.id] = id; m.date = d; m.id = id; }
    c.meals.sort((a, z) => (a.id < z.id ? -1 : 1));
    // Commandes : nouvelles clés écrites d'abord, puis les anciennes retirées (aucune collision : les nouveaux jours étaient libres ou tout bouge ensemble).
    const moves = (await this.list('order:')).map(([k, v]) => { const [, meal, ...rest] = k.split(':'); return ren[meal] ? [k, ['order', ren[meal], ...rest].join(':'), v] : null; }).filter(Boolean);
    const put = Object.fromEntries(moves.map(([, nk, v]) => [this.key(nk), v])), gone = new Set(Object.keys(put));
    const del = moves.map(([k]) => this.key(k)).filter((k) => !gone.has(k));
    c.rev++;
    for (let i = 0, e = Object.entries(put); i < e.length; i += 100) await this.st.put(Object.fromEntries(e.slice(i, i + 100)));
    for (let i = 0; i < del.length; i += 100) await this.st.delete(del.slice(i, i + 100));
    await this.st.put(this.key('config'), c); await this.s.schedule();
    const rg = await this.st.get(this.key('regie'));
    if (rg) {
      const dm = (d) => (/^\d{4}-/.test(d) ? map(d) : d);
      rg.pax.days = Object.fromEntries(Object.entries(rg.pax.days).map(([d, n]) => [dm(d), n]));
      rg.checked = Object.fromEntries(Object.entries(rg.checked).map(([k, v]) => { const [d, p] = k.split(':'); return [`${dm(d)}:${p}`, v]; }));
      rg.rev++; await this.st.put(this.key('regie'), rg);
    }
    return json(await this.state());
  }
  // ---------- Restauration d'une sauvegarde ----------
  // Remplace tout le projet : réglages, liens des équipes, commandes. Les photos du fichier sont rechargées, les résumés d'archives ajoutés.
  async restore(d) {
    const s = d?.state;
    if (!s || s.v !== 5 || !s.orders || typeof s.orders !== 'object') return fail('Ce fichier n’est pas une sauvegarde valide.');
    const next = await this.saveConfig(s, true);
    if (next instanceof Response) return next;
    const st = this.st, cur = await this.config();
    // Filet de sécurité : l'état remplacé reste stocké (effacé à la clôture, comme les autres sauvegardes internes).
    try { await st.put(this.key('backup:restore-' + Date.now()), await this.state()); } catch { /* trop volumineux : on continue sans */ }
    for (const [id, f] of Object.entries(d.photos || {})) {
      if (!/^[0-9a-f-]{36}$/.test(id) || !TYPES.includes(f?.type) || typeof f.data !== 'string') continue;
      const data = Uint8Array.from(atob(f.data), (ch) => ch.charCodeAt(0));
      if (data.length <= MAX_FILE) await st.put('photo:' + id, { type: f.type, data });
    }
    for (const [k] of await this.list('order:')) await st.delete(this.key(k));
    for (const [k, o] of Object.entries(s.orders)) {
      if (!/^[\w-]+:[\w-]+(:\d+)?$/.test(k) || !o || !Array.isArray(o.lines)) continue;
      const num = (v) => (Number.isFinite(v) ? v : 0);
      await st.put(this.key('order:' + k), { lines: o.lines.slice(0, 100), people: num(o.people), note: text(o.note, 500), restaurantId: String(o.restaurantId || ''),
        updatedAt: num(o.updatedAt), ...(Number.isFinite(o.chefAt) ? { chefAt: o.chefAt } : {}) });
    }
    const known = new Set([...(await st.list({ prefix: 'archive:' })).values()].map((a) => a.closed));
    for (const a of Array.isArray(s.archives) ? s.archives : []) if (a && Number.isFinite(a.closed) && !known.has(a.closed)) await st.put('archive:' + a.closed, a);
    await st.put(this.key('config'), next); await this.reindex(cur?.services || [], next.services); await this.s.schedule();
    if (s.regie) { const rg = cleanRegie(s.regie); rg.rev = ((await this.st.get(this.key('regie')))?.rev || 0) + 1; await st.put(this.key('regie'), rg); }
    return json(await this.state());
  }
  // ---------- Commandes ----------
  async saveOrder(b, team, isAdmin) {
    const c = await this.config();
    if (c.closed) return fail(CLOSED, 423);
    // « meal » est le service commandé, vu comme un repas : restaurant, heure, heure limite propres.
    const svc = Math.max(1, Math.floor(Number(b.svc)) || 1), found = c.meals.find((m) => m.id === b.mealId), meal = found && svcView(found, svc);
    const r = meal && c.restaurants.find((x) => x.id === meal.restaurantId);
    if (!r) return fail("Ce repas n'existe plus", 409);
    if (!meal.teams.includes(team.id)) return fail("Ton équipe n'est pas prévue pour ce repas.", 403);
    if (!svcsOf(meal, team.id).includes(svc)) return fail("Ce service n'existe plus", 409);
    if (meal.locked && !isAdmin) return fail('Ce repas est verrouillé.', 423);
    const past = isPast(meal);
    if (past && !isAdmin) return fail('Ce repas est passé.', 409);
    if (b.restaurantId !== meal.restaurantId) return fail('Le restaurant vient de changer : refais ton choix.', 409);
    const key = this.key(orderKey(meal.id, team.id, svc)), old = await this.st.get(key);
    if ((old?.updatedAt || 0) !== (b.base || 0)) return fail("Cette commande vient d'être modifiée ailleurs.", 409);
    // L'heure limite est indicative : seul le verrou posé par l'admin bloque les équipes.
    // Remise à zéro : la commande disparaît, l'équipe repasse « à commander ».
    if (b.reset === true) {
      await this.st.delete(key);
      return json(await this.teamState(team));
    }
    const had = (f) => !!old && !isStale(old, meal) && old.lines.some(f), lines = [];
    for (const l of (Array.isArray(b.lines) ? b.lines : []).slice(0, 100)) {
      const qty = Math.floor(Number(l.qty));
      if (!(qty >= 1 && qty <= 99)) continue;
      const line = l.free ? { free: text(l.free, 120), qty } : { item: String(l.item), opts: l.opts || {}, qty };
      if (l.free && !line.free) continue;
      // Texte libre seulement si le restaurant n'a pas de carte : sinon le prix du catalogue doit s'appliquer.
      if (line.free && visibleMenu(r, meal).length && !had((x) => x.free === line.free)) return fail('Choisis les plats dans la carte.', 409);
      const pb = problem(line, r, meal, past);
      if (pb) return fail(`${label(line, r)} : ${pb}`, 409);
      if (!line.free) {
        const item = findItem(r, line.item);
        if (!item || (item.hidden && !had((x) => x.item === line.item))) return fail(`${label(line, r)} : plus à la carte`, 409);
        line.name = label(line, r);
      }
      lines.push(line);
    }
    const people = Math.min(99, Math.max(0, Math.floor(Number(b.people) || 0)));
    if (lines.length && !people) return fail('Indique combien vous êtes');
    if (people && !lines.length) return fail('Choisis au moins un plat');
    // chefAt : dernière validation par l'équipe elle-même. Les ajouts de l'organisateur (boissons, desserts…) ne la changent pas.
    const chefAt = isAdmin ? old?.chefAt ?? null : Date.now();
    await this.st.put(key, { lines, people, note: text(b.note, 500), restaurantId: meal.restaurantId, updatedAt: Math.max(Date.now(), (old?.updatedAt || 0) + 1), ...(chefAt ? { chefAt } : {}) });
    return json(await this.teamState(team));
  }
}

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(() => this.upgrade());
  }
  // Ancienne base à un seul projet : elle devient le premier projet de la liste, sans rien perdre.
  // Les nouvelles clés sont écrites avant que les anciennes soient effacées.
  async upgrade() {
    const st = this.ctx.storage;
    if (await st.get('events')) return;
    const ids = [];
    if (await st.get('config')) {
      const c = await this.legacyConfig(), id = newEvId(), ev = new Ev(this, id);
      c.event = { ...c.event, lang: c.event?.lang || 'fr' };
      for (const prefix of ['order:', 'backup:']) for (const [k, v] of await st.list({ prefix })) await st.put(ev.key(k), v);
      await st.put(ev.key('config'), c);
      for (const s of c.services) await st.put('tok:' + s.token, id);
      ids.push(id);
    }
    await st.put('events', ids);
    for (const prefix of ['order:', 'backup:']) for (const k of (await st.list({ prefix })).keys()) await st.delete(k);
    await st.delete('config');
  }
  // Lecture de l'ancienne base, avec ses mises à jour successives (formats v1 à v4).
  async legacyConfig() {
    let c = await this.ctx.storage.get('config');
    if (c?.v !== 5) {
      const v = c?.v || 0;
      await this.ctx.storage.put('backup:v' + v, c);
      c = migrate(c);
      if (v < 3) c = applyMcdo(c); // déjà importés ensuite : ne pas écraser les retouches faites dans l'admin
      if (v < 4) c = applyBertrand(c);
      // Avant la v5, une équipe seule au service 2 commandait sous la clé du service 1.
      if (v && v < 5) for (const m of c.meals) for (const [t, a] of Object.entries(m.assign)) {
        if (a !== 2) continue;
        const o = await this.ctx.storage.get(orderKey(m.id, t, 1));
        if (o && !(await this.ctx.storage.get(orderKey(m.id, t, 2)))) { await this.ctx.storage.put(orderKey(m.id, t, 2), o); await this.ctx.storage.delete(orderKey(m.id, t, 1)); }
      }
    }
    if (c.contact && !('first' in c.contact)) c.contact = cleanContact(c.contact);
    return c;
  }
  async ids() { return (await this.ctx.storage.get('events')) || []; }
  async ev(id) { return (await this.ids()).includes(id) ? new Ev(this, id) : null; }
  // Liste des projets pour l'accueil de la console : les prochains d'abord, puis les terminés.
  async events() {
    const out = [];
    for (const id of await this.ids()) {
      const ev = new Ev(this, id), c = await ev.config();
      if (!c) continue;
      const orders = (await ev.list('order:')).filter(([, o]) => o.lines?.length).length;
      out.push({ id, ...Object.fromEntries(['name', 'prod', 'place', 'logo', 'logoInv', 'color', 'lang', 'kind'].map((k) => [k, c.event?.[k] ?? ''])),
        first: firstDay(c), last: lastDay(c), closed: c.closed || null, teams: c.services.length, meals: c.meals.length, orders });
    }
    const t = todayParis(), done = (e) => !!e.closed || e.last < t;
    return out.sort((a, z) => done(a) - done(z) || (done(a) ? z.last.localeCompare(a.last) : a.first.localeCompare(z.first)));
  }
  // Nouvel projet. Avec « from » : reprend production, contact, équipes (nouveaux liens, sans chefs) et restaurants d'un autre.
  async createEvent(b) {
    const name = text(b?.name, 200), lang = LANGS.includes(b?.lang) ? b.lang : 'fr';
    const days = [...new Set(Array.isArray(b?.days) ? b.days : [])].filter((d) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d))).sort().slice(0, 60);
    const slots = SLOTS.filter((s) => (Array.isArray(b?.slots) ? b.slots : []).includes(s));
    if (!name) return fail('Indique le nom du projet.');
    if (!days.length) return fail('Indique les dates du projet.');
    const base = b.from ? await (await this.ev(b.from))?.config() : null;
    const services = (base?.services || []).map((s) => ({ id: s.id, name: s.name, token: newToken() }));
    // Restaurants repris tels quels, sauf les ruptures du moment.
    const restaurants = structuredClone(base?.restaurants || []);
    for (const r of restaurants) { for (const s of r.sections || []) for (const i of s.items || []) i.out = false; for (const g of r.groups || []) for (const ch of g.choices || []) ch.out = false; }
    const event = { prod: base?.event?.prod || '', name, start: days[0], end: days.at(-1), place: base?.event?.place || '', address: base?.event?.address || '',
      logo: base?.event?.logo || '', color: base?.event?.color || '', logoInv: !!base?.event?.logoInv, lang, kind: kindId(b.kind) || base?.event?.kind || '' };
    const teams = services.map((s) => s.id);
    const c = { v: 5, rev: 1, services, restaurants, event, contact: cleanContact(base?.contact), meals: days.flatMap((d) => slots.map((s) => blankMeal(d, s, teams))) };
    const id = newEvId(), ev = new Ev(this, id);
    await this.ctx.storage.put(ev.key('config'), c);
    const brg = b.from && (await this.ctx.storage.get(`ev:${b.from}:regie`));
    if (brg) await this.ctx.storage.put(ev.key('regie'), cleanRegie({ cond: brg.cond, products: brg.products }));
    await ev.reindex([], services);
    await this.ctx.storage.put('events', [...(await this.ids()), id]);
    await this.schedule();
    return json({ id });
  }

  // ---------- Effacement automatique des données personnelles ----------
  // Une seule alarme : la prochaine échéance parmi les projets en cours.
  async schedule() {
    let at = null;
    for (const id of await this.ids()) { const c = await new Ev(this, id).config(), t = c && !c.closed && purgeAt(c); if (t && (!at || t < at)) at = t; }
    if (at) await this.ctx.storage.setAlarm(at); else await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    for (const id of await this.ids()) {
      const ev = new Ev(this, id), c = await ev.config(), t = c && !c.closed && purgeAt(c);
      if (t && Date.now() >= t) await ev.purge();
    }
    for (const [k, x] of await this.ctx.storage.list({ prefix: 'tries:' })) if (Date.now() - (x.at || 0) > DAY) await this.ctx.storage.delete(k);
    await this.schedule();
  }

  // Routes des chefs d'équipe (lien secret dans l'en-tête x-team-token).
  async chef(req, p, route) {
    const token = req.headers.get('x-team-token') || '';
    const id = /^[0-9a-f]{48}$/.test(token) && (await this.ctx.storage.get('tok:' + token)), ev = id && (await this.ev(id));
    const c = ev && (await ev.config()), team = c?.services.find((s) => s.token === token);
    if (!team) return fail("Ce lien n'est plus valable. Demande le lien de ton équipe à l'organisateur.", 403);
    // Fin du projet, avec le mot de son type : « Ce tournage est terminé », « This shoot is over ».
    if (c.closed) { const k = KINDS.find((x) => x[0] === c.event?.kind) || KINDS.find((x) => x[0] === 'evenement'), f = k[5] === 'cette';
      return fail(req.headers.get('x-lang') === 'en' ? `This ${k[4]} is over. Thank you and see you soon!` : `${k[5][0].toUpperCase() + k[5].slice(1)} ${k[3]} est terminé${f ? 'e' : ''}. Merci et à bientôt !`, 410); }
    if (route === 'GET /api/chef/state') return json(await ev.teamState(team));
    if (route === 'PUT /api/chef/order') return ev.saveOrder(await req.json(), team, false);
    if (route === 'PUT /api/chef/profile') {
      const chef = cleanChef(await req.json());
      if (!chef) return fail('Indique ton prénom, ton nom et un numéro de téléphone valable.');
      const cur = await ev.config(), t = cur.services.find((s) => s.id === team.id);
      t.chef = chef; // sans changer la révision : l'admin ouvert ailleurs peut continuer
      await this.ctx.storage.put(ev.key('config'), cur);
      return json(await ev.teamState(t));
    }
    return fail('Introuvable', 404);
  }

  async fetch(req) { return inLang(await this.handle(req), req.headers.get('x-lang')); }
  async handle(req) {
    if (!this.planned) { this.planned = true; await this.schedule(); }
    const url = new URL(req.url), p = url.pathname;
    const route = `${req.method} ${p}`;
    if (p.startsWith('/api/chef/')) return this.chef(req, p, route);
    if (req.method === 'GET' && p.startsWith('/api/photo/')) {
      const f = await this.ctx.storage.get('photo:' + p.slice(11));
      return f ? new Response(f.data, { headers: { 'content-type': f.type, 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400' } }) : fail('Introuvable', 404);
    }
    // Page des mentions légales : l'organisateur d'un projet (nom seul, jamais le téléphone).
    // ?e=<projet> depuis la page d'une équipe ; sinon le projet en cours ou le prochain.
    if (route === 'GET /api/public/info') {
      const list = await this.events(), e = list.find((x) => x.id === url.searchParams.get('e')) || list[0];
      const c = e && (await new Ev(this, e.id).config());
      if (!c) return json({});
      const brand = { prod: c.event?.prod || '', logo: c.event?.logo || '', logoInv: !!c.event?.logoInv, color: c.event?.color || '' };
      return json(c.closed ? brand : { ...brand, event: c.event?.name || '', organizer: [c.contact?.first, c.contact?.last].filter(Boolean).join(' '), role: c.contact?.role || '', roleId: c.contact?.roleId || '' });
    }
    if (route === 'POST /api/admin/login') return this.login(req);
    if (p.startsWith('/api/admin/')) {
      const sid = await this.session(req);
      if (!sid) return fail('Connecte-toi pour continuer', 401);
      return this.admin(req, route, p, sid);
    }
    return fail('Introuvable', 404);
  }

  // ---------- Connexion admin ----------
  async login(req) {
    const good = this.env.ADMIN_PASSWORD;
    if (!good) return fail("Le mot de passe admin n'est pas configuré", 503);
    const { password } = await req.json();
    const ip = req.headers.get('cf-connecting-ip') || 'local', key = 'tries:' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);
    const now = Date.now();
    let t = await this.ctx.storage.get(key);
    if (t?.until > now) return fail(`Trop d'essais. Réessaie dans ${Math.ceil((t.until - now) / 60000)} min.`, 429);
    if (!t || t.until || now - t.at > BLOCK_MS) t = { n: 0 };
    // L'essai est compté avant la vérification, pour que des essais simultanés comptent tous.
    t = { n: t.n + 1, at: now, until: t.n + 1 >= MAX_TRIES ? now + BLOCK_MS : 0 };
    await this.ctx.storage.put(key, t);
    if (!(await sameText(String(password ?? ''), good))) return t.until ? fail("Trop d'essais. Réessaie dans 5 min.", 429) : fail('Mot de passe incorrect', 401);
    await this.ctx.storage.delete(key);
    for (const [k, x] of await this.ctx.storage.list({ prefix: 'tries:' })) if (now - (x.at || 0) > DAY) await this.ctx.storage.delete(k);
    for (const [k, s] of await this.ctx.storage.list({ prefix: 'session:' })) if (s.exp < now) await this.ctx.storage.delete(k);
    const sid = random(32);
    await this.ctx.storage.put('session:' + hex(await sha(sid)), { exp: now + SESSION_S * 1000 });
    return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_S}` });
  }
  async session(req) {
    const sid = (req.headers.get('cookie') || '').match(/(?:^|;\s*)__Host-admin=([0-9a-f]{64})(?:;|$)/)?.[1];
    if (!sid) return null;
    const key = 'session:' + hex(await sha(sid)), s = await this.ctx.storage.get(key);
    return s && s.exp > Date.now() ? key : null;
  }

  // ---------- Admin (session déjà vérifiée) ----------
  async admin(req, route, p, sid) {
    if (route === 'POST /api/admin/logout') {
      await this.ctx.storage.delete(sid);
      return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
    }
    if (route === 'GET /api/admin/events') return json(await this.events());
    if (route === 'POST /api/admin/events') return this.createEvent(await req.json().catch(() => null));
    if (route === 'POST /api/admin/photo') {
      const type = req.headers.get('content-type');
      if (!TYPES.includes(type)) return fail('Format non accepté : photo ou PDF uniquement');
      const data = new Uint8Array(await req.arrayBuffer());
      if (data.length > MAX_FILE) return fail('Fichier trop lourd (1,9 Mo maximum) : prends plutôt une photo');
      const pid = crypto.randomUUID();
      await this.ctx.storage.put('photo:' + pid, { type, data });
      return json({ id: pid, type });
    }
    // Routes d'un projet : /api/admin/e/<projet>/…
    const [, eid, rest = ''] = p.match(/^\/api\/admin\/e\/([\w-]+)(\/.*)?$/) || [];
    if (!eid) return fail('Introuvable', 404);
    const ev = await this.ev(eid);
    if (!ev) return fail("Ce projet n'existe plus", 404);
    const r = `${req.method} ${rest}`;
    if (r === 'DELETE ') {
      await ev.remove();
      await this.ctx.storage.put('events', (await this.ids()).filter((x) => x !== ev.id));
      await this.schedule();
      return json(await this.events());
    }
    if (r === 'GET /state') return json(await ev.state());
    if (r === 'PUT /config') return ev.saveConfig(await req.json());
    if (r === 'POST /restore') return ev.restore(await req.json().catch(() => null));
    if (r === 'POST /close') {
      // Résumé chiffré de l'édition (sans donnée personnelle), gardé pour comparer avec les suivantes.
      const b = await req.json().catch(() => ({})), s = b?.summary;
      if (s && typeof s === 'object' && JSON.stringify(s).length < 4000) {
        const num = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);
        await this.ctx.storage.put('archive:' + Date.now(), { closed: Date.now(), eventId: ev.id, name: text(s.name, 200), prod: text(s.prod, 200), dates: text(s.dates, 200), year: text(s.year, 4),
          people: num(s.people), cost: num(s.cost), avg: num(s.avg), days: num(s.days), meals: num(s.meals), teams: num(s.teams), onTime: s.onTime == null ? null : num(s.onTime) });
      }
      await ev.purge(); await this.schedule(); return json(await ev.state());
    }
    if (r === 'PUT /regie') return ev.saveRegie(await req.json());
    if (r === 'POST /regie/bilan') return ev.regieBilan(await req.json());
    if (r === 'POST /move') { const b = await req.json(); return ev.move(b, b.rev); }
    if (r === 'POST /reopen') {
      const c = await ev.config();
      if (purgeAt(c) <= Date.now()) return fail('Repousse d’abord la fin du projet : sinon les données seraient effacées aussitôt.', 409);
      delete c.closed; c.rev++;
      await this.ctx.storage.put(ev.key('config'), c); await this.schedule();
      return json(await ev.state());
    }
    const [, id, what] = rest.match(/^\/team\/([^/]+)\/(state|order|token)$/) || [];
    if (id) {
      const c = await ev.config(), team = c.services.find((s) => s.id === id);
      if (!team) return fail("Cette équipe n'existe plus", 404);
      if (req.method === 'GET' && what === 'state') return json(await ev.teamState(team));
      if (req.method === 'PUT' && what === 'order') return ev.saveOrder(await req.json(), team, true);
      if (req.method === 'POST' && what === 'token') {
        if (c.closed) return fail(CLOSED, 423);
        const before = structuredClone(c.services);
        team.token = newToken(); c.rev++;
        await this.ctx.storage.put(ev.key('config'), c); await ev.reindex(before, c.services);
        return json(await ev.state());
      }
    }
    return fail('Introuvable', 404);
  }
}

export default {
  async fetch(req, env) {
    let res;
    try { res = await env.STORE.get(env.STORE.idFromName('main')).fetch(req); }
    catch (e) { console.error(e); res = fail('Erreur du serveur, réessaie', 500); }
    // Version déployée : une page restée ouverte voit qu'une nouvelle version est en ligne.
    const v = env.CF_VERSION_METADATA?.id;
    if (!v) return res;
    res = new Response(res.body, res); res.headers.set('x-app-version', v);
    if (env.CF_VERSION_METADATA.timestamp) res.headers.set('x-app-built', env.CF_VERSION_METADATA.timestamp);
    return res;
  },
};
