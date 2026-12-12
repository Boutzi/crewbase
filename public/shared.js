// Règles communes au serveur et aux pages (aucun accès au DOM ici).
// Langue des pages des chefs : français (par défaut) ou anglais. Le serveur et la console restent en français.
let L = 'fr';
export const setLang = (l) => { L = l === 'en' ? 'en' : 'fr'; return L; };
export const getLang = () => L;
export const tr = (fr, en) => (L === 'en' ? en : fr);
// Exécute fn dans une langue donnée (ex. messages aux restaurants, toujours en français).
export const withLang = (l, fn) => { const was = L; L = l === 'en' ? 'en' : 'fr'; try { return fn(); } finally { L = was; } };
// « 3 plats » / « 3 dishes » : formes [singulier, pluriel] dans chaque langue.
export const count = (n, fr, en) => `${n} ${(L === 'en' ? en : fr)[(L === 'en' ? n !== 1 : n > 1) ? 1 : 0]}`;
// Rôles proposés pour le contact des équipes : [identifiant, français, anglais]. « Autre » = texte libre (contact.role).
export const ROLES = [
  ['producteur', 'Producteur', 'Producer'], ['productrice', 'Productrice', 'Producer'],
  ['directeur-production', 'Directeur de production', 'Line Producer'], ['directrice-production', 'Directrice de production', 'Line Producer'],
  ['charge-production', 'Chargé de production', 'Production coordinator'], ['chargee-production', 'Chargée de production', 'Production coordinator'],
  ['assistant-production', 'Assistant de production', 'Production assistant'], ['assistante-production', 'Assistante de production', 'Production assistant'],
  ['regisseur-general', 'Régisseur général', 'Location manager'], ['regisseuse-generale', 'Régisseuse générale', 'Location manager'],
  ['regisseur-adjoint', 'Régisseur adjoint', 'Key Assistant Location Manager'], ['regisseuse-adjointe', 'Régisseuse adjointe', 'Key Assistant Location Manager'],
];
// Rôle de la liste (traduit) ; sinon le texte libre. Un ancien texte identique à un rôle de la liste est reconnu.
export const roleEntry = (c) => ROLES.find((r) => r[0] === c?.roleId) || (!c?.roleId && ROLES.find((r) => r[1].toLowerCase() === String(c?.role || '').trim().toLowerCase()));
// Type de projet, choisi à la création : il donne le mot employé avec les équipes (« ce tournage », « cet événement »).
// [id, nom FR, nom EN, mot FR, mot EN, « ce/cet/cette » FR]
export const KINDS = [
  ['film', 'Long métrage', 'Feature film', 'tournage', 'shoot', 'ce'],
  ['court', 'Court métrage', 'Short film', 'tournage', 'shoot', 'ce'],
  ['serie', 'Série', 'Series', 'tournage', 'shoot', 'ce'],
  ['pub', 'Publicité', 'Commercial', 'tournage', 'shoot', 'ce'],
  ['clip', 'Clip', 'Music video', 'tournage', 'shoot', 'ce'],
  ['doc', 'Documentaire', 'Documentary', 'tournage', 'shoot', 'ce'],
  ['evenement', 'Congrès / événement', 'Conference / event', 'événement', 'event', 'cet'],
  ['captation', 'Concert / captation', 'Concert / live recording', 'captation', 'recording', 'cette'],
  ['autre', 'Autre', 'Other', 'projet', 'project', 'ce'],
];
// Projets d'avant les types : c'étaient des événements (congrès).
export const kindOf = (e) => KINDS.find((k) => k[0] === e?.kind) || KINDS.find((k) => k[0] === 'evenement');
// Familles de types, pour filtrer la liste des projets : tous les films sont des tournages.
export const FAMILIES = [['tournage', 'Tournages', 'Shoots'], ['captation', 'Concerts et captations', 'Concerts & recordings'], ['événement', 'Événements', 'Events'], ['projet', 'Autres', 'Other']];
export const familyOf = (e) => kindOf(e)[3];
export const kindName = (e) => { const k = kindOf(e); return L === 'en' ? k[2] : k[1]; };
export const noun = (e) => { const k = kindOf(e); return L === 'en' ? k[4] : k[3]; };
export const thisNoun = (e) => { const k = kindOf(e); return L === 'en' ? 'this ' + k[4] : `${k[5]} ${k[3]}`; };
export const roleOf = (c) => { const r = roleEntry(c); return r ? r[L === 'en' ? 2 : 1] : c?.role || ''; };
export const SLOTS = ['matin', 'midi', 'soir'];
export const slotName = (slot) => (L === 'en' ? { matin: 'breakfast', midi: 'lunch', soir: 'dinner' }[slot] || slot : slot);
// Jours du projet, du premier au dernier, repas ou pas.
export const projectDays = (c) => {
  let s = c.event?.start, e = c.event?.end;
  if (!s || !e) { const d = (c.meals || []).map((m) => m.date).sort(); [s, e] = [d[0], d.at(-1)]; }
  const out = [];
  if (s && e) for (let t = Date.parse(s + 'T12:00:00Z'); t <= Date.parse(e + 'T12:00:00Z') && out.length < 400; t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
// « 10 – 11 décembre 2026 », « 28 avril – 2 mai 2027 », « 30 décembre 2026 – 3 janvier 2027 ».
// En anglais : « December 10 – 11, 2026 », « April 28 – May 2, 2027 », « December 30, 2026 – January 3, 2027 ».
export function spanText(first, last) {
  if (!first) return '';
  last = last || first;
  if (L === 'en') {
    const md = (x) => fmt(x, { month: 'long', day: 'numeric' }), y = (x) => x.slice(0, 4);
    if (first === last) return `${md(first)}, ${y(first)}`;
    if (first.slice(0, 7) === last.slice(0, 7)) return `${md(first)} – ${+last.slice(8)}, ${y(last)}`;
    if (y(first) === y(last)) return `${md(first)} – ${md(last)}, ${y(last)}`;
    return `${md(first)}, ${y(first)} – ${md(last)}, ${y(last)}`;
  }
  const dm = (x) => fmt(x, { day: 'numeric', month: 'long' }), d = (x) => dm(x) + ' ' + x.slice(0, 4);
  if (first === last) return d(first);
  if (first.slice(0, 7) === last.slice(0, 7)) return `${+first.slice(8)} – ${d(last)}`;
  if (first.slice(0, 4) === last.slice(0, 4)) return `${dm(first)} – ${d(last)}`;
  return `${d(first)} – ${d(last)}`;
}
const weekday = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
// Heure de Paris -> instant réel, été comme hiver.
function parisMs(date, time) {
  const t = Date.parse(`${date}T${time}:00Z`);
  const p = new Intl.DateTimeFormat('sv', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'medium' }).format(t);
  return t - (Date.parse(p.replace(' ', 'T') + 'Z') - t);
}
// Un repas a un ou plusieurs services (1, 2, 3…), chacun avec ses réglages :
// restaurant, mode, heure, durée, heure limite, info. Un service sans restaurant est masqué.
// m.assign[équipe] = liste des services de l'équipe, ex. [2] ou [1, 3]. Absente : service 1.
// (Anciennes données : 2 = [2], 'both' = [1, 2].)
// svcView donne un « repas » à plat pour un service : toutes les règles ci-dessous s'y appliquent.
export const MAX_SVC = 6;
export const svcView = (m, n) => (m.services?.[n - 1] ? { ...m, ...m.services[n - 1], svc: n } : null);
export function assigned(m, teamId) {
  const a = m.assign?.[teamId], n = m.services?.length || 1;
  const list = (Array.isArray(a) ? a : a === 'both' ? [1, 2] : a === 2 ? [2] : [1]).map(Number).filter((k) => k >= 1 && k <= n);
  return list.length ? [...new Set(list)].sort((x, y) => x - y) : [1];
}
export const svcsOf = (m, teamId) => (m.teams.includes(teamId) ? assigned(m, teamId) : []);
export const orderId = (mealId, teamId, n) => `${mealId}:${teamId}${n > 1 ? ':' + n : ''}`;
// Clé de commande « repas:équipe[:service] » -> ses morceaux.
export const parseOrderId = (k) => { const [mealId, teamId, n] = k.split(':'); return { mealId, teamId, svc: Number(n) || 1 }; };
export const isLate = (m) => !!m.deadline && Date.now() >= parisMs(m.date, m.deadline);
// Minutes restantes avant l'heure limite (négatif une fois passée), ou null sans heure limite.
export const minutesLeft = (m) => (m.deadline ? Math.ceil((parisMs(m.date, m.deadline) - Date.now()) / 60000) : null);
// time : heure du service concerné (service 1 = heure du repas).
export const isPast = (m, time = m.time) => Date.now() >= parisMs(m.date, time || ({ matin: '11:00', midi: '15:00' }[m.slot] || '23:00'));

// Une section peut être réservée à certains jours et à un service (« midi » ou « soir »).
export const menuOf = (r, m) => (r?.sections || []).filter((s) => s.items.length && (!s.days || s.days.includes(weekday(m.date))) && (!s.slot || s.slot === m.slot));
// Ce que les équipes peuvent choisir : sans les articles masqués.
export const visibleMenu = (r, m) => menuOf(r, m).map((s) => ({ ...s, items: s.items.filter((i) => !i.hidden) })).filter((s) => s.items.length);
export const findItem = (r, id) => (r?.sections || []).flatMap((s) => s.items).find((i) => i.id === id);
// Un choix relié à un plat de la carte (formules) suit sa rupture.
const soldOut = (r, c) => { const i = c.item && findItem(r, c.item); return !!c.out || (!!i && !!(i.out || i.hidden)); };
export const groupsOf = (r, item) => (item.groups || []).map((g) => r.groups.find((x) => x.id === g)).filter(Boolean)
  .map((g) => ({ ...g, choices: g.choices.map((c) => ({ ...c, out: soldOut(r, c) })) }));

// Raison pour laquelle une ligne ne peut plus être servie, ou null.
// Un repas passé a déjà été servi : une rupture déclarée ensuite ne l'invalide pas.
// Un article masqué reste valable dans les commandes qui le contiennent déjà.
export function problem(line, r, m, past = false) {
  if (line.free != null || past) return null; // saisie libre (même vide : elle est ignorée à l'envoi)
  const item = menuOf(r, m).flatMap((s) => s.items).find((i) => i.id === line.item);
  if (!item) return tr('Plus à la carte', 'No longer on the menu');
  if (item.out) return tr('Indisponible', 'Unavailable');
  for (const g of groupsOf(r, item)) {
    const c = g.choices.find((x) => x.name === line.opts?.[g.id]);
    if (!c) return tr(`${g.name} à choisir`, `Choose: ${g.name}`);
    if (c.out) return tr(`Indisponible : ${c.name}`, `Unavailable: ${c.name}`);
  }
  return null;
}
export function label(line, r) {
  if (line.free) return line.free;
  const item = findItem(r, line.item);
  if (!item) return line.name || tr('Plat supprimé', 'Deleted dish');
  const o = groupsOf(r, item).map((g) => g.choices.find((c) => c.name === line.opts?.[g.id]) || { name: line.opts?.[g.id], none: !line.opts?.[g.id] })
    .filter((c) => !c.none).map((c) => c.name);
  return item.name + (o.length ? ` (${o.join(', ')})` : '');
}
// Prix unitaire en centimes, toujours lu dans le catalogue actuel (jamais copié dans la commande).
export function cents(line, r) {
  const item = !line.free && findItem(r, line.item);
  if (!item) return 0;
  return Math.round(100 * ((item.price || 0) + groupsOf(r, item).reduce((t, g) => t + (g.choices.find((c) => c.name === line.opts?.[g.id])?.price || 0), 0)));
}
// Article d'une rubrique « boissons / extras » : il ne compte pas comme un plat.
// Article d'une rubrique marquée « boissons » (boissons, cafés, extras).
export const isExtra = (r, line) => !line.free && (r?.sections || []).some((s) => s.extra && s.items.some((i) => i.id === line.item));
export const countDishes = (lines, r) => lines.reduce((t, l) => t + (isExtra(r, l) ? 0 : l.qty), 0);
export const countExtras = (lines, r) => lines.reduce((t, l) => t + (isExtra(r, l) ? l.qty : 0), 0);
// Téléphone international « +33612345678 » à partir d'un indicatif et d'un numéro national.
export function phoneJoin(code, num) {
  const d = String(num || '').replace(/\D/g, '').replace(/^0+/, '');
  const full = String(code).replace(/\D/g, '') + d;
  return d.length >= 6 && full.length <= 15 ? '+' + full : '';
}
// Indicatifs proposés pour le téléphone du chef d'équipe (le premier est celui par défaut).
export const COUNTRIES = [['33', '🇫🇷'], ['32', '🇧🇪'], ['41', '🇨🇭'], ['352', '🇱🇺'], ['377', '🇲🇨'], ['44', '🇬🇧'], ['34', '🇪🇸'], ['39', '🇮🇹'], ['49', '🇩🇪'], ['351', '🇵🇹'], ['31', '🇳🇱'], ['1', '🇺🇸'], ['212', '🇲🇦'], ['213', '🇩🇿'], ['216', '🇹🇳']];
// « +33612345678 » -> ['33', '612345678'] pour pré-remplir le formulaire.
export function phoneSplit(p) {
  const d = String(p || '').replace(/\D/g, '');
  const c = COUNTRIES.map((x) => x[0]).sort((a, b) => b.length - a.length).find((k) => d.startsWith(k));
  return c ? [c, d.slice(c.length)] : ['33', ''];
}
export const isStale = (o, m) => o.lines.length > 0 && o.restaurantId !== m.restaurantId;
export const problems = (o, m, r, past) => o.lines.filter((l) => problem(l, r, m, past));
export const needsRedo = (o, m, r, past) => isStale(o, m) || problems(o, m, r, past).length > 0;

export const euro = (n) => { const s = n.toLocaleString(L === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); return L === 'en' ? '€' + s : s + ' €'; };
export const hour = (t) => { if (!t) return ''; const [a, b] = t.split(':'); return L === 'en' ? `${+a % 12 || 12}${b === '00' ? '' : ':' + b} ${+a < 12 ? 'AM' : 'PM'}` : `${+a}h${b === '00' ? '' : b}`; };
// Durée en minutes (0 = non précisée). Par défaut : 1h le midi, rien le soir.
export const durationOf = (m) => (m.duration == null ? (m.slot === 'midi' ? 60 : 0) : Number(m.duration) || 0);
// Heure de reprise « HH:MM », ou '' si l'heure ou la durée manque.
export function endOf(m, time) {
  if (!time || !durationOf(m)) return '';
  const [a, b] = time.split(':').map(Number), t = (a * 60 + b + durationOf(m)) % 1440;
  return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
}
export const span = (m, time) => [time, endOf(m, time)].filter(Boolean).map(hour).join(' – ');
// Dates : en français « Mercredi 30 décembre », en anglais à l'américaine « Wednesday, December 30 ».
const fmt = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString(L === 'en' ? 'en-US' : 'fr-FR', { timeZone: 'UTC', ...o });
const capf = (s) => s[0].toUpperCase() + s.slice(1);
export const dayName = (d) => capf(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }));
// Avec l'année : « mercredi 30 décembre 2026 », « Wednesday, December 30, 2026 ».
export const dateFull = (d) => capf(fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
// Jour de la semaine abrégé : « Mer. », « Wed ».
export const wd = (d) => (L === 'en' ? fmt(d, { weekday: 'short' }) : capf(fmt(d, { weekday: 'short' })));
// Pastilles de jour : « Mercredi 30 », « Wed, Dec 30 ».
export const dayChip = (d) => (L === 'en' ? fmt(d, { weekday: 'short', month: 'short', day: 'numeric' }) : capf(fmt(d, { weekday: 'long' })) + ' ' + +d.slice(8));
export const mealName = (m) => `${dayName(m.date)}, ${slotName(m.slot)}`;
export const mealShort = (m) => `${wd(m.date)} ${+m.date.slice(8)} ${slotName(m.slot)}`;
export const mapsUrl = (name, address) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${name} ${address}`);

// Téléphone saisi « à la française » -> 33761896251 (sans +), ou '' si illisible.
export function phoneIntl(p) {
  let d = String(p || '').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  d = d.startsWith('+') ? d.slice(1) : d.startsWith('00') ? d.slice(2) : d.startsWith('0') ? '33' + d.slice(1) : d;
  return /^\d{8,15}$/.test(d) ? d : '';
}
export function phoneNice(p) {
  const d = phoneIntl(p);
  return /^33\d{9}$/.test(d) ? ('0' + d.slice(2)).replace(/(\d\d)(?=\d)/g, '$1 ') : d ? '+' + d : String(p || '');
}
export const fullName = (c) => [c?.first, c?.last].filter(Boolean).join(' ');
// Nom utilisé avec les équipes : le surnom s'il y en a un, sinon le prénom.
export const callName = (c) => c?.nick || c?.first || '';
export const waContact = (contact, team) => `https://wa.me/${phoneIntl(contact.phone)}?text=` + encodeURIComponent(tr(`Bonjour ${callName(contact)}, c'est l'équipe ${team} au sujet des repas :\n`, `Hi ${callName(contact)}, it's the ${team} team about the meals:\n`));
