// Table régie : catalogue, conditions et calcul des quantités. Partagé par le serveur et la console.

// Familles de produits : elles décident quelles conditions jouent sur la quantité.
// froid : boissons fraîches (chaleur, été, extérieur, effort) ; chaud : café, thé et leurs consommables (hiver) ;
// snack : grignotage (effort, extérieur) ; autre : ne varie qu'avec l'effectif.
export const CATS = [
  ['froid', 'Boissons fraîches', 'Cold drinks'],
  ['chaud', 'Boissons chaudes', 'Hot drinks'],
  ['snack', 'Grignotage', 'Snacks'],
  ['autre', 'Consommables', 'Supplies'],
];

// Quantité de base par personne et par jour (conditions normales), conditionnement d'achat.
// [id, nom FR, nom EN, unité FR, unité EN, par personne et par jour, conditionnement, famille]
const BASE = [
  ['eau', 'Eau 50 cl', 'Water 50 cl', 'bouteilles', 'bottles', 3, 24, 'froid'],
  ['soda', 'Sodas 33 cl', 'Soft drinks 33 cl', 'canettes', 'cans', 0.5, 24, 'froid'],
  ['jus', 'Jus de fruits 1 L', 'Fruit juice 1 L', 'briques', 'cartons', 0.1, 6, 'froid'],
  ['cafe', 'Café', 'Coffee', 'dosettes', 'pods', 2, 50, 'chaud'],
  ['the', 'Thé', 'Tea', 'sachets', 'bags', 0.4, 25, 'chaud'],
  ['sucre', 'Sucre', 'Sugar', 'bûchettes', 'sticks', 1.5, 100, 'chaud'],
  ['lait', 'Lait', 'Milk', 'dosettes', 'portions', 0.5, 50, 'chaud'],
  ['touillettes', 'Touillettes', 'Stirrers', 'pièces', 'pieces', 2.5, 100, 'chaud'],
  ['gobelets', 'Gobelets', 'Cups', 'pièces', 'pieces', 3, 50, 'chaud'],
  ['fruits', 'Fruits', 'Fruit', 'pièces', 'pieces', 1, 1, 'snack'],
  ['barres', 'Barres de céréales', 'Cereal bars', 'pièces', 'pieces', 1, 24, 'snack'],
  ['biscuits', 'Biscuits', 'Biscuits', 'paquets', 'packs', 0.3, 1, 'snack'],
  ['bonbons', 'Bonbons', 'Sweets', 'sachets', 'bags', 0.1, 1, 'snack'],
  ['serviettes', 'Serviettes', 'Napkins', 'pièces', 'pieces', 2, 100, 'autre'],
  ['poubelle', 'Sacs poubelle', 'Bin bags', 'sacs', 'bags', 0.05, 20, 'autre'],
];
export const DEFAULT_PRODUCTS = BASE.map(([id, name, nameEn, unit, unitEn, per, pack, cat]) => ({ id, name, nameEn, unit, unitEn, per, pack, cat }));

// Conditions du projet : chaque réglage a ses valeurs, la première est la valeur par défaut.
export const CONDS = {
  season: [['mi', 'Mi-saison', 'Mid-season'], ['ete', 'Été', 'Summer'], ['hiver', 'Hiver', 'Winter']],
  heat: [['normale', 'Normale', 'Normal'], ['chaude', 'Chaude', 'Hot'], ['canicule', 'Canicule', 'Heatwave']],
  place: [['int', 'Intérieur', 'Indoors'], ['ext', 'Extérieur', 'Outdoors']],
  effort: [['calme', 'Calme', 'Light'], ['physique', 'Physique', 'Physical']],
};
// Coefficients par famille et par condition.
const K = {
  froid: { season: { mi: 1, ete: 1.15, hiver: 0.8 }, heat: { normale: 1, chaude: 1.35, canicule: 1.7 }, place: { int: 1, ext: 1.15 }, effort: { calme: 1, physique: 1.3 } },
  chaud: { season: { mi: 1, ete: 0.8, hiver: 1.25 }, heat: { normale: 1, chaude: 0.85, canicule: 0.7 }, place: { int: 1, ext: 1 }, effort: { calme: 1, physique: 1 } },
  snack: { season: { mi: 1, ete: 1, hiver: 1.05 }, heat: { normale: 1, chaude: 0.95, canicule: 0.9 }, place: { int: 1, ext: 1.1 }, effort: { calme: 1, physique: 1.25 } },
  autre: {},
};
export const factor = (cat, cond = {}) => Object.entries(K[cat] || {}).reduce((f, [k, t]) => f * (t[cond[k]] ?? 1), 1);

// Jours du projet : ceux qui ont au moins un repas.
export const regieDays = (c) => {
  let s = c.event?.start, e = c.event?.end;
  if (!s || !e) { const d = (c.meals || []).map((m) => m.date).sort(); [s, e] = [d[0], d.at(-1)]; }
  const out = [];
  if (s && e) for (let t = Date.parse(s + 'T12:00:00Z'); t <= Date.parse(e + 'T12:00:00Z') && out.length < 400; t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
};
// Effectif d'un jour : le total partout, ou le nombre du jour.
export const paxOf = (r, d) => (r.pax.mode === 'day' ? r.pax.days[d] || 0 : r.pax.total || 0);
// Quantité d'un produit pour un jour (null = tout le projet), arrondie au conditionnement.
export function need(r, p, days, d = null) {
  const f = factor(p.cat, r.cond);
  const qty = (d ? [d] : days).reduce((t, x) => t + Math.ceil(paxOf(r, x) * p.per * f), 0);
  const packs = p.pack > 1 ? Math.ceil(qty / p.pack) : qty;
  return { qty, packs, buy: p.pack > 1 ? packs * p.pack : qty };
}

// ---------- Validation (serveur) ----------
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const num = (v, max) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x * 1000) / 1000) : 0; };
const ISO = /^\d{4}-\d\d-\d\d$/;
export function cleanProduct(p = {}) {
  return { id: str(p.id, 40).replace(/[^\w-]/g, '') || 'p' + Math.random().toString(36).slice(2, 8), name: str(p.name, 60), nameEn: str(p.nameEn, 60), unit: str(p.unit, 30), unitEn: str(p.unitEn, 30),
    per: num(p.per, 100), pack: Math.max(1, Math.floor(num(p.pack, 10000)) || 1), cat: CATS.some((c) => c[0] === p.cat) ? p.cat : 'autre' };
}
export function cleanRegie(r = {}, products = DEFAULT_PRODUCTS) {
  const cond = Object.fromEntries(Object.entries(CONDS).map(([k, v]) => [k, v.some((x) => x[0] === r.cond?.[k]) ? r.cond[k] : v[0][0]]));
  const days = Object.fromEntries(Object.entries(r.pax?.days || {}).filter(([d]) => ISO.test(d)).map(([d, n]) => [d, Math.floor(num(n, 100000))]).slice(0, 400));
  const list = (Array.isArray(r.products) ? r.products : products).slice(0, 200).map(cleanProduct).filter((p) => p.name);
  const ids = new Set(); const uniq = list.filter((p) => !ids.has(p.id) && ids.add(p.id));
  const checked = Object.fromEntries(Object.entries(r.checked || {}).filter(([k, v]) => v === true && /^(\d{4}-\d\d-\d\d|all):[\w-]+$/.test(k)).slice(0, 5000));
  const votes = r.bilan && typeof r.bilan.votes === 'object' ? Object.fromEntries(Object.entries(r.bilan.votes).filter(([, v]) => [-1, 0, 1].includes(v))) : null;
  return { rev: Math.floor(num(r.rev, 1e9)), pax: { mode: r.pax?.mode === 'day' ? 'day' : 'total', total: Math.floor(num(r.pax?.total, 100000)), days }, cond, products: uniq, checked,
    ...(votes && Number.isFinite(r.bilan.at) ? { bilan: { at: r.bilan.at, votes } } : {}) };
}
// Bilan : ce qui a manqué augmente de 20 %, ce qui était en trop baisse de 15 %.
export const learn = (per, vote) => Math.round(per * (vote < 0 ? 1.2 : vote > 0 ? 0.85 : 1) * 1000) / 1000;
