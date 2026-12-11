import { DurableObject } from 'cloudflare:workers';
import { seed } from './seed.js';
import { applyMcdo } from './mcdo.js';
import { applyBertrand } from './bertrand.js';
import { isPast, svcView, svcsOf, assigned, parseOrderId, phoneIntl, ROLES, MAX_SVC, needsRedo, problem, label, findItem, isStale, visibleMenu } from '../public/shared.js';

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (error, status = 400) => json({ error }, status);
// Messages d'erreur en anglais quand la page (chef ou console) l'est : en-tête x-lang.
const EN = {
  "Ce lien n'est plus valable. Demande le lien de ton équipe à l'organisateur.": 'This link is no longer valid. Ask the organiser for your team’s link.',
  'Cet événement est terminé. Merci et à bientôt !': 'This event is over. Thank you and see you soon!',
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
  'Ce fichier n’est pas une sauvegarde valide.': 'This file is not a valid backup.',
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
const purgeAt = (c) => { const last = c.meals.map((m) => m.date).sort().at(-1); return last ? Date.parse(last + 'T00:00:00+01:00') + (KEEP_DAYS + 1) * DAY : null; };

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

export class Store extends DurableObject {
  async config() {
    let c = await this.ctx.storage.get('config');
    if (c?.v !== 5) {
      const v = c?.v || 0;
      if (c) await this.ctx.storage.put('backup:v' + v, c);
      c = migrate(c || seed());
      if (v < 3) c = applyMcdo(c); // déjà importés ensuite : ne pas écraser les retouches faites dans l'admin
      if (v < 4) c = applyBertrand(c);
      // Avant la v5, une équipe seule au service 2 commandait sous la clé du service 1.
      if (v && v < 5) for (const m of c.meals) for (const [t, a] of Object.entries(m.assign)) {
        if (a !== 2) continue;
        const o = await this.ctx.storage.get(orderKey(m.id, t, 1));
        if (o && !(await this.ctx.storage.get(orderKey(m.id, t, 2)))) { await this.ctx.storage.put(orderKey(m.id, t, 2), o); await this.ctx.storage.delete(orderKey(m.id, t, 1)); }
      }
      await this.ctx.storage.put('config', c);
    }
    if (c.contact && !('first' in c.contact)) { c.contact = cleanContact(c.contact); await this.ctx.storage.put('config', c); }
    return c;
  }
  async state() {
    const config = await this.config();
    const orders = Object.fromEntries([...(await this.ctx.storage.list({ prefix: 'order:' }))].map(([k, v]) => [k.slice(6), v]));
    const archives = [...(await this.ctx.storage.list({ prefix: 'archive:' })).values()];
    return { ...config, orders, archives };
  }
  // Ce qu'une équipe a le droit de voir : ses services (restaurant, heure…), ses commandes, rien d'autre.
  async teamState(team) {
    const c = await this.config(), orders = {}, meals = [];
    for (const m of c.meals) {
      const svcs = svcsOf(m, team.id).map((n) => ({ svc: n, ...m.services[n - 1] })).filter((s) => c.restaurants.some((r) => r.id === s.restaurantId));
      if (!svcs.length) continue;
      for (const s of svcs) { const o = await this.ctx.storage.get(orderKey(m.id, team.id, s.svc)); if (o) orders[`${m.id}:${s.svc}`] = o; }
      meals.push({ id: m.id, date: m.date, slot: m.slot, locked: m.locked, svcs });
    }
    return { team: { id: team.id, name: team.name, chef: team.chef || null }, event: c.event, contact: c.contact, orders, meals,
      restaurants: c.restaurants.filter((r) => meals.some((m) => m.svcs.some((s) => s.restaurantId === r.id))) };
  }

  // ---------- Données personnelles ----------
  // Efface noms, téléphones et remarques ; garde repas, restaurants, quantités et montants pour les archives.
  async purge() {
    const c = await this.config();
    for (const s of c.services) delete s.chef; // les liens restent : ils affichent « événement terminé »
    c.contact = cleanContact();
    c.closed = Date.now(); c.rev++;
    await this.ctx.storage.put('config', c);
    for (const [k, o] of await this.ctx.storage.list({ prefix: 'order:' })) if (o.note) await this.ctx.storage.put(k, { ...o, note: '' });
    for (const prefix of ['backup:', 'tries:']) for (const k of (await this.ctx.storage.list({ prefix })).keys()) await this.ctx.storage.delete(k);
    await this.ctx.storage.deleteAlarm();
  }
  async schedule(c) {
    const at = !c.closed && purgeAt(c);
    if (at) await this.ctx.storage.setAlarm(at); else await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    const c = await this.config(), at = purgeAt(c);
    if (c.closed || !at) return;
    if (Date.now() >= at) await this.purge(); else await this.ctx.storage.setAlarm(at);
  }

  // Routes des chefs d'équipe (lien secret dans l'en-tête x-team-token).
  async chef(req, p, route) {
    const token = req.headers.get('x-team-token') || '';
    const team = token.length >= 32 && (await this.config()).services.find((s) => s.token === token);
    if (!team) return fail("Ce lien n'est plus valable. Demande le lien de ton équipe à l'organisateur.", 403);
    if ((await this.config()).closed) return fail("Cet événement est terminé. Merci et à bientôt !", 410);
    if (route === 'GET /api/chef/state') return json(await this.teamState(team));
    if (route === 'PUT /api/chef/order') return this.saveOrder(await req.json(), team, false);
    if (route === 'PUT /api/chef/profile') {
      const chef = cleanChef(await req.json());
      if (!chef) return fail('Indique ton prénom, ton nom et un numéro de téléphone valable.');
      const c = await this.config(), t = c.services.find((s) => s.id === team.id);
      t.chef = chef; // sans changer la révision : l'admin ouvert ailleurs peut continuer
      await this.ctx.storage.put('config', c);
      return json(await this.teamState(t));
    }
    return fail('Introuvable', 404);
  }

  async fetch(req) { return inLang(await this.handle(req), req.headers.get('x-lang')); }
  async handle(req) {
    if (!this.planned) { this.planned = true; await this.schedule(await this.config()); }
    const { pathname: p } = new URL(req.url);
    const route = `${req.method} ${p}`;
    if (p.startsWith('/api/chef/')) return this.chef(req, p, route);
    if (req.method === 'GET' && p.startsWith('/api/photo/')) {
      const f = await this.ctx.storage.get('photo:' + p.slice(11));
      return f ? new Response(f.data, { headers: { 'content-type': f.type, 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400' } }) : fail('Introuvable', 404);
    }
    // Page des mentions légales : l'organisateur de l'événement en cours (nom seul, jamais le téléphone).
    if (route === 'GET /api/public/info') {
      const c = await this.config();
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
    if (route === 'GET /api/admin/state') return json(await this.state());
    if (route === 'PUT /api/admin/config') return this.saveConfig(await req.json());
    if (route === 'POST /api/admin/restore') return this.restore(await req.json().catch(() => null));
    if (route === 'POST /api/admin/close') {
      // Résumé chiffré de l'édition (sans donnée personnelle), gardé pour comparer avec les suivantes.
      const b = await req.json().catch(() => ({})), s = b?.summary;
      if (s && typeof s === 'object' && JSON.stringify(s).length < 4000) {
        const num = (v) => (Number.isFinite(+v) ? Math.round(+v) : 0);
        await this.ctx.storage.put('archive:' + Date.now(), { closed: Date.now(), name: text(s.name, 200), prod: text(s.prod, 200), dates: text(s.dates, 200), year: text(s.year, 4),
          people: num(s.people), cost: num(s.cost), avg: num(s.avg), days: num(s.days), meals: num(s.meals), teams: num(s.teams), onTime: s.onTime == null ? null : num(s.onTime) });
      }
      await this.purge(); return json(await this.state());
    }
    if (route === 'POST /api/admin/reopen') {
      const c = await this.config();
      if (purgeAt(c) <= Date.now()) return fail('Ajoute d’abord des jours de repas à venir : sinon les données seraient effacées aussitôt.', 409);
      delete c.closed; c.rev++;
      await this.ctx.storage.put('config', c); await this.schedule(c);
      return json(await this.state());
    }
    const [, id, what] = p.match(/^\/api\/admin\/team\/([^/]+)\/(state|order|token)$/) || [];
    if (id) {
      const c = await this.config(), team = c.services.find((s) => s.id === id);
      if (!team) return fail("Cette équipe n'existe plus", 404);
      if (req.method === 'GET' && what === 'state') return json(await this.teamState(team));
      if (req.method === 'PUT' && what === 'order') return this.saveOrder(await req.json(), team, true);
      if (req.method === 'POST' && what === 'token') {
        team.token = newToken(); c.rev++;
        await this.ctx.storage.put('config', c);
        return json(await this.state());
      }
    }
    if (route === 'POST /api/admin/photo') {
      const type = req.headers.get('content-type');
      if (!TYPES.includes(type)) return fail('Format non accepté : photo ou PDF uniquement');
      const data = new Uint8Array(await req.arrayBuffer());
      if (data.length > MAX_FILE) return fail('Fichier trop lourd (1,9 Mo maximum) : prends plutôt une photo');
      const pid = crypto.randomUUID();
      await this.ctx.storage.put('photo:' + pid, { type, data });
      return json({ id: pid, type });
    }
    return fail('Introuvable', 404);
  }
  // restore : rechargement d'une sauvegarde. Les liens secrets et fiches des chefs viennent alors du fichier,
  // et l'état actuel est entièrement remplacé (pas de contrôle de révision ni d'articles déjà commandés).
  async saveConfig(b, restore = false) {
    const cur = await this.state();
    if (!restore && b.rev !== cur.rev) return fail("L'admin a été modifié ailleurs : la page a été rechargée, refais ta modification.", 409);
    if (![b.services, b.meals, b.restaurants].every(Array.isArray) || !b.event || !b.contact) return fail('Données invalides');
    if (!b.meals.length) return fail('Garde au moins un jour.');
    if (b.meals.some((m) => !/^\d{4}-\d\d-\d\d$/.test(m.date) || Number.isNaN(Date.parse(m.date)) || !['midi', 'soir'].includes(m.slot) || m.id !== `${m.date}-${m.slot}`)
      || new Set(b.meals.map((m) => m.id)).size !== b.meals.length) return fail('Date invalide ou en double.');
    // Les liens secrets sont gérés ici uniquement : jamais repris de ce qu'envoie la page.
    const services = b.services.map((s) => {
      const old = cur.services.find((x) => x.id === s.id), chef = restore ? (s.chef ? cleanChef(s.chef) : null) : 'chef' in s ? cleanChef(s.chef) : old?.chef || null;
      const token = restore && /^[0-9a-f]{48}$/.test(s.token || '') ? s.token : old?.token || newToken();
      return { id: String(s.id), name: text(s.name, 60), token, ...(chef ? { chef } : {}) };
    });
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
    const event = Object.fromEntries(['prod', 'name', 'dates', 'place', 'address'].map((k) => [k, text(b.event[k], 200)]));
    // Marque de la production : logo (image déjà envoyée) et couleur dominante.
    event.logo = /^[0-9a-f-]{36}$/.test(b.event.logo || '') ? b.event.logo : '';
    event.color = /^#[0-9a-f]{6}$/i.test(b.event.color || '') ? b.event.color.toLowerCase() : '';
    event.logoInv = !!b.event.logoInv; // logo foncé : affiché en blanc sur fond sombre
    const contact = cleanContact(b.contact);
    const closed = restore ? (Number.isFinite(b.closed) ? b.closed : null) : cur.closed;
    const next = { v: 5, rev: cur.rev + 1, services, meals, restaurants: b.restaurants, event, contact, ...(closed ? { closed } : {}) };
    if (restore) return next;
    await this.ctx.storage.put('config', next); await this.schedule(next);
    return json(await this.state());
  }
  // ---------- Restauration d'une sauvegarde ----------
  // Remplace tout : réglages, liens des équipes, commandes. Les photos du fichier sont rechargées, les résumés d'archives ajoutés.
  async restore(d) {
    const s = d?.state;
    if (!s || s.v !== 5 || !s.orders || typeof s.orders !== 'object') return fail('Ce fichier n’est pas une sauvegarde valide.');
    const next = await this.saveConfig(s, true);
    if (next instanceof Response) return next;
    const st = this.ctx.storage;
    // Filet de sécurité : l'état remplacé reste stocké (effacé à la clôture, comme les autres sauvegardes internes).
    try { await st.put('backup:restore-' + Date.now(), await this.state()); } catch { /* trop volumineux : on continue sans */ }
    for (const [id, f] of Object.entries(d.photos || {})) {
      if (!/^[0-9a-f-]{36}$/.test(id) || !TYPES.includes(f?.type) || typeof f.data !== 'string') continue;
      const data = Uint8Array.from(atob(f.data), (ch) => ch.charCodeAt(0));
      if (data.length <= MAX_FILE) await st.put('photo:' + id, { type: f.type, data });
    }
    for (const k of (await st.list({ prefix: 'order:' })).keys()) await st.delete(k);
    for (const [k, o] of Object.entries(s.orders)) {
      if (!/^[\w-]+:[\w-]+(:\d+)?$/.test(k) || !o || !Array.isArray(o.lines)) continue;
      const num = (v) => (Number.isFinite(v) ? v : 0);
      await st.put('order:' + k, { lines: o.lines.slice(0, 100), people: num(o.people), note: text(o.note, 500), restaurantId: String(o.restaurantId || ''),
        updatedAt: num(o.updatedAt), ...(Number.isFinite(o.chefAt) ? { chefAt: o.chefAt } : {}) });
    }
    const known = new Set([...(await st.list({ prefix: 'archive:' })).values()].map((a) => a.closed));
    for (const a of Array.isArray(s.archives) ? s.archives : []) if (a && Number.isFinite(a.closed) && !known.has(a.closed)) await st.put('archive:' + a.closed, a);
    await st.put('config', next); await this.schedule(next);
    return json(await this.state());
  }
  // ---------- Commandes ----------
  async saveOrder(b, team, isAdmin) {
    const c = await this.config();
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
    const key = orderKey(meal.id, team.id, svc), old = await this.ctx.storage.get(key);
    if ((old?.updatedAt || 0) !== (b.base || 0)) return fail("Cette commande vient d'être modifiée ailleurs.", 409);
    // L'heure limite est indicative : seul le verrou posé par l'admin bloque les équipes.
    // Remise à zéro : la commande disparaît, l'équipe repasse « à commander ».
    if (b.reset === true) {
      await this.ctx.storage.delete(key);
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
    await this.ctx.storage.put(key, { lines, people, note: text(b.note, 500), restaurantId: meal.restaurantId, updatedAt: Math.max(Date.now(), (old?.updatedAt || 0) + 1), ...(chefAt ? { chefAt } : {}) });
    return json(await this.teamState(team));
  }
}

export default {
  async fetch(req, env) {
    try { return await env.STORE.get(env.STORE.idFromName('main')).fetch(req); }
    catch (e) { console.error(e); return fail('Erreur du serveur, réessaie', 500); }
  },
};
