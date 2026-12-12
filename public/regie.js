// Table régie : courses du jour, effectif et conditions, produits et bilan.
import { CATS, CONDS, regieDays, paxOf, need } from './regie-core.js';

let C, rday = null, votes = {};
// ctx : outils de la console (état, rendu, appels serveur, fenêtres).
export function setRegieCtx(ctx) { C = ctx; }

const pname = (p) => C.tr(p.name, p.nameEn || p.name);
const punit = (p) => C.tr(p.unit, p.unitEn || p.unit);
const catName = (id) => { const c = CATS.find((x) => x[0] === id); return c ? C.tr(c[1], c[2]) : id; };
const n2 = (v) => String(Math.round(v * 100) / 100).replace('.', C.X.getLang() === 'en' ? '.' : ',');
const save = (fn, msg = null) => C.run(() => { const r = structuredClone(C.S().regie); fn(r); return C.eapi('regie', { method: 'PUT', body: r }); }, msg);
const ro = () => !!C.S().closed;

// « 4 packs de 24 » / « 12 pièces »
function amount(p, x) {
  if (p.pack > 1) return { main: C.tr(`${x.packs} × ${p.pack}`, `${x.packs} × ${p.pack}`), sub: `${x.buy} ${punit(p)}` };
  return { main: String(x.qty), sub: punit(p) };
}

// ---------- Courses ----------
function viewCourses() {
  const S = C.S(), r = S.regie, days = regieDays(S), h = C.h, tr = C.tr;
  if (rday !== 'all' && !days.includes(rday)) rday = days.find((d) => d >= C.today()) || days[0] || 'all';
  const d = rday === 'all' ? null : rday, key = (p) => `${rday}:${p.id}`;
  const pax = d ? paxOf(r, d) : days.reduce((t, x) => t + paxOf(r, x), 0);
  const chips = h('div', { class: 'picker' }, h('div', { class: 'chips' },
    h('button', { class: 'chip', 'aria-pressed': String(rday === 'all'), onclick: () => { rday = 'all'; C.render(); } }, tr('Tout', 'All')),
    days.map((x) => h('button', { class: 'chip', 'aria-pressed': String(x === rday), onclick: () => { rday = x; C.render(); } }, C.X.dayName(x).replace(/ \d.*/, '') + ' ' + +x.slice(8)))));
  const title = (extra) => h('div', { class: 'lockrow title' }, h('div', { class: 'sum' }, h('h1', {}, d ? C.X.dayName(d) : tr('Tout le projet', 'Whole project')),
    h('span', { class: 'mute' }, C.X.count(pax, ['personne', 'personnes'], ['person', 'people']) + (d ? '' : tr(' · cumul', ' · total')) + (extra || ''))));
  if (!pax) return [chips, title(), C.empty(tr('Aucun effectif', 'No headcount'), null, h('button', { class: 'go', onclick: () => C.goTab('effectif') }, tr('Indiquer l’effectif', 'Enter the headcount')))];
  const rows = r.products.map((p) => ({ p, x: need(r, p, days, d) })).filter((e) => e.x.qty > 0);
  const done = rows.filter((e) => r.checked[key(e.p)]).length;
  const toggle = (p) => !ro() && save((x) => { if (x.checked[key(p)]) delete x.checked[key(p)]; else x.checked[key(p)] = true; });
  const cards = CATS.map(([cat]) => {
    const list = rows.filter((e) => e.p.cat === cat);
    return list.length && h('div', { class: 'card list rglist' }, h('h3', {}, catName(cat)), list.map(({ p, x }) => {
      const a = amount(p, x), on = !!r.checked[key(p)];
      return h('button', { class: 'rgrow' + (on ? ' done' : ''), 'aria-pressed': String(on), onclick: () => toggle(p) },
        h('span', { class: 'rgbox', 'aria-hidden': 'true' }, on ? '✓' : ''), h('span', { class: 'rgname' }, pname(p)), h('span', { class: 'rgqty' }, h('b', {}, a.main), h('small', {}, a.sub)));
    }));
  });
  const text = () => [`*${tr('Courses table régie', 'Craft service shopping')} · ${S.event.name}*`, d ? `${C.X.dayName(d)} · ${C.X.count(pax, ['pers.', 'pers.'], ['people', 'people'])}` : tr('Tout le projet', 'Whole project'), '',
    ...CATS.flatMap(([cat]) => { const l = rows.filter((e) => e.p.cat === cat); return l.length ? [`*${catName(cat)}*`, ...l.map(({ p, x }) => { const a = amount(p, x); return `- ${pname(p)} : ${a.main}${p.pack > 1 ? ` (${a.sub})` : ` ${a.sub}`}`; }), ''] : []; })].join('\n').trim();
  return [chips, title(` · ${done}/${rows.length}`), cards,
    h('div', { class: 'two' }, h('a', { class: 'btn wa', href: 'https://wa.me/?text=' + encodeURIComponent(text()), target: '_blank' }, C.svg(C.ICONS.whatsapp), tr('Partager', 'Share')),
      h('button', { onclick: () => C.copy(text()) }, C.svg(C.I.copy), tr('Copier', 'Copy')))];
}

// ---------- Effectif et conditions ----------
const seg = (opts, cur, onpick, label) => h2('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([id, fr, en]) => h2('button', { type: 'button', 'aria-pressed': String(cur === id), disabled: ro(), onclick: () => cur !== id && onpick(id) }, C.tr(fr, en))));
const h2 = (...a) => C.h(...a);
function viewEffectif() {
  const S = C.S(), r = S.regie, days = regieDays(S), h = C.h, tr = C.tr;
  const num = (v, onset, label) => h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 100000, value: v || '', placeholder: '0', disabled: ro(), 'aria-label': label,
    onchange: (e) => { const n = Math.max(0, Math.floor(+e.target.value || 0)); onset(n); } });
  const pax = h('div', { class: 'card' },
    seg([['total', 'Total', 'Total'], ['day', 'Par jour', 'Per day']], r.pax.mode, (m) => save((x) => { x.pax.mode = m; if (m === 'day') for (const d of days) if (x.pax.days[d] == null) x.pax.days[d] = x.pax.total; }), tr('Effectif', 'Headcount')),
    r.pax.mode === 'total'
      ? h('label', {}, tr('Personnes par jour', 'People per day'), num(r.pax.total, (n) => save((x) => (x.pax.total = n), tr('Enregistré', 'Saved')), tr('Personnes par jour', 'People per day')))
      : days.map((d) => h('div', { class: 'item rgday' }, h('span', { class: 'nm' }, C.X.dayName(d)), num(r.pax.days[d], (n) => save((x) => (x.pax.days[d] = n), tr('Enregistré', 'Saved')), C.X.dayName(d)))));
  const labels = { season: tr('Saison', 'Season'), heat: tr('Chaleur', 'Heat'), place: tr('Lieu', 'Setting'), effort: tr('Activité', 'Activity') };
  const cond = h('div', { class: 'card' }, h('h3', {}, tr('Conditions', 'Conditions')),
    Object.entries(CONDS).map(([k, opts]) => [h('div', { class: 'lab' }, labels[k]), seg(opts, r.cond[k], (v) => save((x) => (x.cond[k] = v)), labels[k])]));
  return [h('h1', {}, tr('Effectif', 'Headcount')), pax, cond];
}

// ---------- Produits et bilan ----------
function editProduct(p) {
  const h = C.h, tr = C.tr, en = C.X.getLang() === 'en', isNew = !p;
  p = p || { id: '', name: '', nameEn: '', unit: tr('pièces', 'pieces'), unitEn: '', per: 1, pack: 1, cat: 'snack' };
  C.dialog(isNew ? tr('Nouveau produit', 'New product') : pname(p), (close) => {
    const name = h('input', { value: en ? p.nameEn || p.name : p.name, maxlength: 60 }), unit = h('input', { value: en ? p.unitEn || p.unit : p.unit, maxlength: 30 });
    const per = h('input', { type: 'number', inputmode: 'decimal', min: 0, step: 0.05, value: p.per }), pack = h('input', { type: 'number', inputmode: 'numeric', min: 1, step: 1, value: p.pack });
    const cat = h('select', {}, CATS.map(([id, fr, e]) => h('option', { value: id, selected: id === p.cat }, tr(fr, e))));
    return [h('label', {}, tr('Nom', 'Name'), name), h('div', { class: 'two' }, h('label', {}, tr('Par personne et par jour', 'Per person per day'), per), h('label', {}, tr('Unité', 'Unit'), unit)),
      h('div', { class: 'two' }, h('label', {}, tr('Conditionnement', 'Pack size'), pack), h('label', {}, tr('Famille', 'Group'), cat)),
      h('button', { class: 'go wide', onclick: async () => {
        if (!name.value.trim()) return C.toast(tr('Indique le nom', 'Enter the name'));
        const v = { ...p, per: Math.max(0, +per.value || 0), pack: Math.max(1, Math.floor(+pack.value || 1)), cat: cat.value };
        if (en) { v.nameEn = name.value.trim(); v.unitEn = unit.value.trim(); if (isNew) { v.name = v.nameEn; v.unit = v.unitEn; } } else { v.name = name.value.trim(); v.unit = unit.value.trim(); }
        if (isNew) v.id = 'p' + Math.random().toString(36).slice(2, 8);
        if (await save((x) => { const i = x.products.findIndex((y) => y.id === v.id); if (i < 0) x.products.push(v); else x.products[i] = v; }, isNew ? tr('Produit ajouté', 'Product added') : tr('Enregistré', 'Saved'))) close();
      } }, tr('Enregistrer', 'Save')),
      !isNew && h('button', { class: 'wide danger', onclick: async () => { if (confirm(tr(`Retirer ${pname(p)} ?`, `Remove ${pname(p)}?`)) && (await save((x) => (x.products = x.products.filter((y) => y.id !== p.id)), tr('Produit retiré', 'Product removed')))) close(); } }, tr('Retirer', 'Remove'))];
  });
}
function viewProduits() {
  const S = C.S(), r = S.regie, h = C.h, tr = C.tr;
  const cards = CATS.map(([cat]) => {
    const list = r.products.filter((p) => p.cat === cat);
    return list.length && h('div', { class: 'card list' }, h('h3', {}, catName(cat)), list.map((p) =>
      h('button', { class: 'rgprod', disabled: ro(), onclick: () => editProduct(p) }, h('span', { class: 'sum' }, h('b', {}, pname(p)),
        h('span', {}, `${n2(p.per)} ${punit(p)} ${tr('par pers.', 'per person')}${p.pack > 1 ? ` · ${tr('pack de', 'pack of')} ${p.pack}` : ''}`)))));
  });
  // Bilan : une seule fois par projet ; il règle les quantités des projets suivants.
  const bilan = r.bilan
    ? h('div', { class: 'card' }, h('h3', {}, tr('Bilan', 'Report')), h('p', { class: 'mute' }, tr('Enregistré le ', 'Saved on ') + new Date(r.bilan.at).toLocaleDateString(C.X.getLang() === 'en' ? 'en-GB' : 'fr-FR')))
    : h('div', { class: 'card list' }, h('h3', {}, tr('Bilan', 'Report')),
      r.products.map((p) => h('div', { class: 'item rgvote' }, h('span', { class: 'nm' }, pname(p)),
        h('div', { class: 'seg' }, [[-1, 'Manqué', 'Short'], [0, 'Juste', 'Right'], [1, 'Trop', 'Too much']].map(([v, fr, en]) =>
          h('button', { type: 'button', 'aria-pressed': String((votes[p.id] ?? 0) === v), onclick: (e) => { votes[p.id] = v; e.currentTarget.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, tr(fr, en)))))),
      h('button', { class: 'go wide', onclick: () => confirm(tr('Enregistrer le bilan ? Il ajuste les quantités des prochains projets.', 'Save the report? It adjusts the quantities for future projects.'))
        && C.run(() => C.eapi('regie/bilan', { method: 'POST', body: { rev: r.rev, votes } }), tr('Bilan enregistré', 'Report saved')).then((ok) => ok && (votes = {})) }, tr('Enregistrer le bilan', 'Save the report')));
  return [h('div', { class: 'lockrow title' }, h('h1', {}, tr('Produits', 'Products')), !ro() && h('button', { class: 'go small', onclick: () => editProduct(null) }, C.svg(C.I.plus), tr('Ajouter', 'Add'))), cards, bilan];
}

export const REGIE_TABS = () => [['courses', C.tr('Courses', 'Shopping'), 'cart'], ['effectif', C.tr('Effectif', 'Headcount'), 'users'], ['produits', C.tr('Produits', 'Products'), 'box'], ['reglages', C.tr('Réglages', 'Settings'), 'gear']];
export const regieView = (t) => ({ courses: viewCourses, effectif: viewEffectif, produits: viewProduits }[t] || viewCourses)();
