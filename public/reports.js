// Récap restaurant, debrief et exports. S = état complet vu par l'admin.
import * as X from './shared.js';

const tr = X.tr;
// Montant « 12,50 » (français) ou « 12.50 » (anglais), sans symbole.
const money = (c) => { const s = (c / 100).toFixed(2); return X.getLang() === 'en' ? s : s.replace('.', ','); };
const sum = (a) => a.reduce((t, x) => t + x, 0);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// v : un service vu comme un repas (X.svcView).
export const restOf = (S, v) => S.restaurants.find((r) => r.id === v?.restaurantId);
export const teamsOf = (S, m) => S.services.filter((s) => m.teams.includes(s.id));
// Services d'un repas qui ont un restaurant (un service sans restaurant est masqué).
export const views = (S, m) => m.services.map((_, i) => X.svcView(m, i + 1)).filter((v) => restOf(S, v));
export const restNames = (S, m) => [...new Set(views(S, m).map((v) => restOf(S, v).name))].join(' / ');
export const active = (S) => S.meals.filter((m) => views(S, m).length).sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));

// Une entrée par commande attendue : une équipe sur les deux services en a deux. n : un seul service.
export function entries(S, m, n) {
  return teamsOf(S, m).flatMap((team) => {
    const svcs = X.svcsOf(m, team.id), both = svcs.length > 1;
    return svcs.filter((k) => !n || k === n).map((k) => {
      const v = X.svcView(m, k), r = restOf(S, v);
      if (!r) return null;
      const o = S.orders[X.orderId(m.id, team.id, k)], past = X.isPast(v), stale = !!o && X.isStale(o, v);
      return { team, svc: k, v, r, time: v.time, o, past, stale, both, redo: !!o && X.needsRedo(o, v, r, past),
        name: both ? `${team.name} (${tr('service', 'sitting')} ${k})` : team.name,
        lines: !o || stale ? [] : o.lines.filter((l) => !X.problem(l, r, v, past)) };
    }).filter(Boolean);
  });
}

// ---------- Message au restaurant : un par service, toutes équipes confondues ----------
// Toujours en français : le restaurant est en France (une langue par restaurant viendra plus tard).
export const restoText = (S, m, n) => X.withLang('fr', () => restoTextFr(S, m, n));
function restoTextFr(S, m, n) {
  const v = X.svcView(m, n), r = restOf(S, v);
  if (!r) return '';
  const rank = X.menuOf(r, v).flatMap((s) => s.items).map((i) => i.id), lines = new Map(), notes = [];
  let people = 0;
  for (const e of entries(S, m, n)) {
    if (!e.lines.length) continue;
    people += e.o.people;
    for (const l of e.lines) {
      const name = X.label(l, r), k = name.toLowerCase().replace(/\s+/g, ' ').trim();
      const x = lines.get(k) || { name, qty: 0, rank: l.free ? 999 : rank.indexOf(l.item) };
      x.qty += l.qty; lines.set(k, x);
    }
    if (e.o.note) notes.push(`💬 Remarque (${e.name}) : ${e.o.note}`);
  }
  if (!lines.size) return '';
  const time = (v.mode && v.pickup) || v.time || '';
  const word = { emporter: 'Retrait à', livraison: 'Livraison à' }[v.mode] || 'Arrivée à';
  const contact = `Contact : ${X.fullName(S.contact)}${X.roleOf(S.contact) ? ` (${X.roleOf(S.contact)})` : ''}, ${X.phoneNice(S.contact.phone)}`;
  const head = [`*Commande ${S.event.prod || 'Arkane Média'} pour ${r.name}*`, X.mealName(m)];
  if (v.mode === 'emporter') head.push('*À EMPORTER*', contact);
  if (v.mode === 'livraison') head.push('*EN LIVRAISON*', [S.event.place, S.event.address].filter(Boolean).join(', '), contact);
  return [...head, '', `*${[time && `${word} ${X.hour(time)}`, `${people} personne${people > 1 ? 's' : ''}`].filter(Boolean).join(', ')}*`,
    ...[...lines.values()].sort((a, c) => a.rank - c.rank).map((l) => `• ${l.qty} × ${l.name}`), ...notes].join('\n');
}
export function detailText(S, m) {
  const two = views(S, m).length > 1;
  return [`${X.mealName(m)} : ${restNames(S, m)}`, ...entries(S, m).filter((e) => e.o?.lines.length && !e.stale).flatMap((e) => {
    const cost = sum(e.lines.map((l) => X.cents(l, e.r) * l.qty));
    return ['', [e.name + (two ? ` – ${e.r.name}` : ''), tr(`${e.o.people} pers.`, `${e.o.people} ppl`), cost && X.euro(cost / 100)].filter(Boolean).join(' · '),
      ...e.o.lines.map((l) => `• ${l.qty} × ${X.label(l, e.r)}${e.lines.includes(l) ? '' : tr(' (À REFAIRE)', ' (TO REDO)')}`), ...(e.o.note ? [tr('💬 Remarque : ', '💬 Note: ') + e.o.note] : [])];
  })].join('\n');
}

// ---------- Compta : par équipe et par repas, ses deux services additionnés ----------
export function bill(S, m) {
  const all = entries(S, m);
  return teamsOf(S, m).map((team) => {
    const rows = new Map();
    for (const e of all.filter((x) => x.team.id === team.id)) for (const l of e.lines) {
      const name = X.label(l, e.r), unit = X.cents(l, e.r), k = [e.r.id, name, unit].join('|');
      const x = rows.get(k) || { name, unit, qty: 0, rest: e.r.name };
      x.qty += l.qty; rows.set(k, x);
    }
    const list = [...rows.values()];
    return { team, rows: list, total: sum(list.map((x) => x.unit * x.qty)), unpriced: sum(list.filter((x) => !x.unit).map((x) => x.qty)) };
  }).filter((b) => b.rows.length);
}
export const mealTotal = (S, m) => sum(bill(S, m).map((b) => b.total));
export const unpriced = (S, m) => sum(bill(S, m).map((b) => b.unpriced));
const svcLines = (S, m, n) => entries(S, m, n).flatMap((e) => e.lines.map((l) => ({ qty: l.qty, unit: X.cents(l, e.r) })));
export const svcTotal = (S, m, n) => sum(svcLines(S, m, n).map((x) => x.unit * x.qty));
export const svcUnpriced = (S, m, n) => sum(svcLines(S, m, n).filter((x) => !x.unit).map((x) => x.qty));
export const noPrice = (n) => tr(`⚠️ ${n} article${n > 1 ? 's' : ''} sans prix, non compté${n > 1 ? 's' : ''}`, `⚠️ ${n} item${n > 1 ? 's' : ''} without a price, not counted`);

export function debrief(S, date) {
  const meals = active(S).filter((m) => m.date === date);
  const cur = (c) => (X.getLang() === 'en' ? '€' + money(c) : money(c) + ' €');
  const out = [tr(`REPAS DU ${X.dayName(date).toUpperCase()} ${date.slice(0, 4)}`, `MEALS – ${X.dayName(date).toUpperCase()} ${date.slice(0, 4)}`)];
  let total = 0;
  for (const m of meals) {
    const b = bill(S, m), t = sum(b.map((x) => x.total)), u = unpriced(S, m);
    total += t;
    out.push('', `${cap(X.slotName(m.slot))} - ${restNames(S, m)}`, ...(b.length ? b.map((x) => `${x.team.name}${tr(' : ', ': ')}${cur(x.total)}`) : [tr('Aucune commande', 'No orders')]));
    if (b.length) out.push(`Total ${X.slotName(m.slot)}${tr(' : ', ': ')}${cur(t)}`);
    if (u) out.push(noPrice(u));
  }
  if (!meals.length) out.push('', tr('Aucun repas prévu', 'No meals planned'));
  return [...out, '', `${tr('TOTAL DU JOUR : ', 'DAY TOTAL: ')}${cur(total)}`].join('\n');
}

const cell = (v) => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[;"\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v; };
export const toCsv = (rows) => '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
export function fullCsv(S) {
  const rows = [[tr('Date', 'Date'), tr('Repas', 'Meal'), tr('Équipe', 'Team'), 'Restaurant', tr('Article', 'Item'), tr('Quantité', 'Quantity'), tr('Prix unitaire (€)', 'Unit price (€)'), tr('Sous-total (€)', 'Subtotal (€)')]], days = new Map(), blank = ['', '', '', '', ''];
  for (const m of active(S)) {
    const date = m.date.split('-').reverse().join('/');
    for (const b of bill(S, m)) for (const x of b.rows) rows.push([date, cap(X.slotName(m.slot)), b.team.name, x.rest, x.name, x.qty, x.unit ? money(x.unit) : tr('prix manquant', 'no price'), money(x.unit * x.qty)]);
    days.set(date, (days.get(date) || 0) + mealTotal(S, m));
  }
  rows.push(['', '', ...blank, '']);
  for (const [d, t] of days) rows.push([d, tr('Total du jour', 'Day total'), ...blank, money(t)]);
  rows.push(['', tr('TOTAL GÉNÉRAL', 'GRAND TOTAL'), ...blank, money(sum([...days.values()]))]);
  return toCsv(rows);
}
export function mealCsv(S, m) {
  return toCsv([[tr('Service', 'Sitting'), 'Restaurant', tr('Équipe', 'Team'), tr('Plat', 'Dish'), tr('Quantité', 'Quantity'), tr('Remarque', 'Note')],
    ...entries(S, m).flatMap((e) => e.lines.map((l, i) => [e.svc, e.r.name, e.name, X.label(l, e.r), l.qty, i ? '' : e.o.note]))]);
}

// ---------- Import d'un catalogue « catégorie;article;prix » ----------
// Les articles déjà connus gardent leur identifiant (donc les commandes existantes) ; ceux absents du fichier sont masqués.
function splitCsv(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === ';' && !q) { out.push(cur); cur = ''; }
    else cur += c;
  }
  return [...out, cur].map((x) => x.trim());
}
export function importCatalog(r, text, uid) {
  const rows = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim()).map(splitCsv);
  if (/^cat/i.test(rows[0]?.[0] || '')) rows.shift();
  const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const old = r.sections.flatMap((s) => s.items.map((i) => ({ i, s }))), bad = [], used = new Set(), secs = new Map();
  for (const [cat, name, p] of rows) {
    const price = p ? Number(p.replace(',', '.').replace(/[€\s]/g, '')) : NaN;
    if (!cat || !name || !(price >= 0)) { bad.push([cat, name, p].join(';')); continue; }
    const same = old.filter((x) => norm(x.i.name) === norm(name) && !used.has(x.i.id));
    const hit = (same.find((x) => norm(x.s.name) === norm(cat)) || same[0])?.i;
    const item = hit ? { ...hit, price, hidden: false } : { id: uid(), name, desc: '', price, groups: [], out: false, hidden: false };
    used.add(item.id);
    const k = norm(cat);
    if (!secs.has(k)) secs.set(k, { id: r.sections.find((s) => norm(s.name) === k)?.id || uid(), name: cat, days: null, items: [] });
    secs.get(k).items.push(item);
  }
  const count = used.size;
  if (!count) return { count, bad, hidden: 0 };
  let hidden = 0;
  for (const s of r.sections) for (const i of s.items) if (!used.has(i.id)) {
    hidden++;
    const k = norm(s.name);
    if (!secs.has(k)) secs.set(k, { ...s, items: [] });
    secs.get(k).items.push({ ...i, hidden: true });
  }
  r.sections = [...secs.values()];
  return { count, bad, hidden };
}
