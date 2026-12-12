// Bilan de l'événement : chiffres pour la compta (récap CSV) et pour la direction (page imprimable).
// Aucune donnée personnelle : équipes, restaurants, quantités, montants.
import * as X from './shared.js';
import { active, entries, toCsv } from './reports.js';

const sum = (a) => a.reduce((t, x) => t + x, 0);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const tr = X.tr, en = () => X.getLang() === 'en';
const money = (c) => { const s = (c / 100).toFixed(2); return en() ? s : s.replace('.', ','); };
const eur = (c) => { const s = (Math.round(c) / 100).toLocaleString(en() ? 'en-GB' : 'fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return en() ? '€' + s : s + ' €'; };
const date = (d) => d.split('-').reverse().slice(0, 2).join('/');
const short = (d) => X.wd(d) + ' ' + +d.slice(8);
const add = (map, k, f) => { const x = map.get(k) || f(); map.set(k, x); return x; };
// Heure limite d'un service, en heure de Paris (à une heure près l'été).
const limit = (m, v) => (v.deadline ? Date.parse(`${m.date}T${v.deadline}:00+01:00`) : null);

// Boissons et ajouts : exclus du classement des plats (section « extra », ligne libre ajoutée par l'organisateur, ou nom de boisson).
const DRINK = /(?<!\p{L})(bi[eè]res?|vins?|ros[ée]|champagne|coca|pepsi|eaux?|perrier|badoit|evian|vittel|san pellegrino|sodas?|jus|limonade|orangina|ice tea|schweppes|caf[ée]s?(?! gourmand)|th[ée]s?|pression|pintes?|ap[ée]ritif|cocktail|heineken|kronenbourg|leffe|1664|desperados|\d+ ?cl)(?!\p{L})/iu;
const isDish = (l, r) => !X.isExtra(r, l) && l.free == null && !DRINK.test(X.label(l, r));
// Toutes les commandes servies, une ligne par équipe et par service.
export function stats(S) {
  const rows = [], dishes = new Map(), teams = new Map(), rests = new Map(), days = new Map(), meals = [];
  let expected = 0, answered = 0, none = 0, onTime = 0, timed = 0, unpriced = 0;
  for (const m of active(S)) {
    const meal = { m, people: 0, cost: 0 };
    for (const e of entries(S, m)) {
      expected++;
      if (e.o) answered++;
      if (e.o && !e.lines.length) none++;
      if (!e.lines.length) continue;
      const cost = sum(e.lines.map((l) => X.cents(l, e.r) * l.qty)), people = e.o.people;
      unpriced += sum(e.lines.filter((l) => !X.cents(l, e.r)).map((l) => l.qty));
      const t = limit(m, e.v);
      if (t && e.o.chefAt) { timed++; if (e.o.chefAt <= t) onTime++; } // seules les validations des équipes comptent
      rows.push({ m, team: e.team, svc: e.svc, both: e.both, r: e.r, people, cost });
      meal.people += people; meal.cost += cost;
      const tm = add(teams, e.team.id, () => ({ name: e.team.name, people: 0, cost: 0, meals: 0 })); tm.people += people; tm.cost += cost; tm.meals++;
      const rs = add(rests, e.r.id, () => ({ name: e.r.name, people: 0, cost: 0 })); rs.people += people; rs.cost += cost;
      const dy = add(days, m.date, () => ({ date: m.date, people: 0, cost: 0 })); dy.people += people; dy.cost += cost;
      for (const l of e.lines.filter((x) => isDish(x, e.r))) { const d = add(dishes, X.label(l, e.r).toLowerCase(), () => ({ name: X.label(l, e.r), qty: 0 })); d.qty += l.qty; }
    }
    if (meal.people) meals.push(meal);
  }
  const people = sum(rows.map((x) => x.people)), cost = sum(rows.map((x) => x.cost));
  const order = S.services.map((s) => s.id);
  return {
    rows, people, cost, avg: people ? cost / people : 0, unpriced,
    teams: [...teams.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])).map(([, x]) => x),
    rests: [...rests.values()].sort((a, b) => b.cost - a.cost),
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
    meals, peak: meals.reduce((p, x) => (!p || x.people > p.people ? x : p), null),
    dishes: [...dishes.values()].sort((a, b) => b.qty - a.qty),
    expected, answered, none, onTime, timed,
  };
}

// ---------- CSV pour la compta : une ligne par équipe et par repas, puis les totaux ----------
export function recapCsv(S) {
  const s = stats(S), avg = (c, p) => (p ? money(c / p) : '');
  const P = tr('Personnes', 'People'), C = tr('Coût (€)', 'Cost (€)'), A = tr('Moyenne par personne (€)', 'Average per person (€)');
  const out = [['Date', tr('Repas', 'Meal'), tr('Équipe', 'Team'), 'Restaurant', P, C]];
  for (const x of s.rows) out.push([date(x.m.date), cap(X.slotName(x.m.slot)), x.team.name + (x.both ? ` (${tr('service', 'sitting')} ${x.svc})` : ''), x.r.name, x.people, money(x.cost)]);
  out.push([], [tr('PAR ÉQUIPE', 'BY TEAM'), '', tr('Équipe', 'Team'), tr('Repas commandés', 'Meals ordered'), P, C, A]);
  for (const t of s.teams) out.push(['', '', t.name, t.meals, t.people, money(t.cost), avg(t.cost, t.people)]);
  out.push([], [tr('PAR JOUR', 'BY DAY'), '', '', '', P, C, A]);
  for (const d of s.days) out.push([date(d.date), X.dayName(d.date), '', '', d.people, money(d.cost), avg(d.cost, d.people)]);
  out.push([], ['TOTAL', '', '', '', s.people, money(s.cost), avg(s.cost, s.people)]);
  if (s.unpriced) out.push([tr(`${s.unpriced} article(s) sans prix, non compté(s)`, `${s.unpriced} item(s) without a price, not counted`)]);
  return toCsv(out);
}

// ---------- Résumé gardé à la clôture, pour comparer d'une édition à l'autre ----------
export function summary(S) {
  const s = stats(S);
  return { name: S.event.name || '', prod: S.event.prod || '', dates: X.spanText(S.event.start, S.event.end), year: (S.meals.map((m) => m.date).sort()[0] || '').slice(0, 4),
    people: s.people, cost: s.cost, avg: Math.round(s.avg), days: s.days.length, meals: s.meals.length, teams: s.teams.length,
    onTime: s.timed ? Math.round((100 * s.onTime) / s.timed) : null };
}

// ---------- Page imprimable pour la direction ----------
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (a, b) => (b ? Math.round((100 * a) / b) + ' %' : '–');
// Évolution par rapport à l'édition précédente ; en couleur seulement pour les coûts (hausse = rouge).
const delta = (now, before, was, cost = true) => {
  if (!before) return '';
  const d = Math.round(((now - before) / before) * 100);
  return `<small class="${cost ? (d > 0 ? 'up' : d < 0 ? 'down' : '') : ''}">${d > 0 ? '+' : ''}${d} % (${esc(was)})</small>`;
};
export function bilanHtml(S, archives = []) {
  const s = stats(S), o = location.origin;
  const logo = S.event.logo ? `${o}/api/photo/${S.event.logo}` : `${o}/logo_arkane_media.webp`;
  const prev = archives.filter((a) => a.eventId !== S.id && (a.name !== S.event.name || a.year !== summary(S).year)).sort((a, b) => (b.closed || 0) - (a.closed || 0))[0];
  const bar = (v, max) => `<i style="width:${max ? Math.max(2, Math.round((100 * v) / max)) : 0}%"></i>`;
  const maxT = Math.max(...s.teams.map((t) => t.cost), 0), maxD = Math.max(...s.days.map((d) => d.people), 0), maxR = Math.max(...s.rests.map((r) => r.cost), 0);
  const kpi = (label, value, extra = '') => `<div class="kpi"><span>${label}</span><b>${value}</b>${extra}</div>`;
  const pl = prev ? `${prev.year || ''} ` : '';
  const Mo = tr('Moy. / pers.', 'Avg / person'), Me = tr('Repas', 'Meals'), Co = tr('Coût', 'Cost');
  return `<!doctype html><html lang="${X.getLang()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${tr('Bilan repas', 'Meals report')} – ${esc(S.event.name)}</title>
<style>
/* Charte Crewbase, thème Jour : surfaces neutres, la couleur signal pour les chiffres clés */
:root{--bg:oklch(.975 .004 265);--surface:#fff;--surface-2:oklch(.955 .006 265);--line:oklch(.9 .008 265);--ink:oklch(.2 .02 265);--mute:oklch(.47 .02 265);--faint:oklch(.64 .015 265);--signal:oklch(.81 .165 158);--on-signal:oklch(.25 .06 160);--sink:oklch(.5 .12 160);--ssoft:oklch(.94 .05 160);--danger:oklch(.53 .19 27)}
*{box-sizing:border-box}body{margin:0;font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:var(--bg)}
main{max-width:860px;margin:0 auto;padding:24px 18px 40px}
header{display:flex;align-items:center;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--line)}header img{height:48px;max-width:160px;object-fit:contain}
h1{font-size:28px;line-height:32px;font-weight:800;letter-spacing:-.025em;margin:0}header p{margin:2px 0 0;color:var(--mute)}header p b{color:var(--ink)}
h2{font-size:12px;line-height:16px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--faint);margin:32px 4px 10px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:20px}
.kpi{background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:14px 16px;display:grid;gap:2px}.kpi span{font-size:13px;color:var(--mute);font-weight:600}
.kpi b{font-size:26px;line-height:30px;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.kpi.main{background:var(--ssoft);border-color:color-mix(in oklab,var(--signal) 45%,var(--line))}.kpi.main span{color:var(--sink)}
.kpi small,td small{font-size:12px;color:var(--mute)}.up{color:var(--danger)!important}.down{color:var(--sink)!important}
table{width:100%;border-collapse:separate;border-spacing:0;background:var(--surface);border:1px solid var(--line);border-radius:18px;overflow:hidden}
th,td{padding:10px 12px;text-align:left;border-top:1px solid var(--line);vertical-align:middle;font-variant-numeric:tabular-nums}
th{font-size:12.5px;color:var(--mute);font-weight:600;border:0;background:var(--surface-2)}
td.n,th.n{text-align:right;white-space:nowrap}td.b{width:32%}td.b i{display:block;height:8px;border-radius:9px;background:var(--signal)}
tfoot td{font-weight:800;background:var(--surface-2)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:640px){.two{grid-template-columns:1fr}td.b,th.p,td.p{display:none}th,td{padding:8px}}
ol{background:var(--surface);border:1px solid var(--line);border-radius:18px;margin:0;padding:12px 16px 12px 38px}ol li{padding:4px 0}ol b{float:right;font-variant-numeric:tabular-nums}
.note{font-size:13px;color:var(--mute);margin-top:14px}
.print{position:fixed;right:16px;bottom:16px;border:0;border-radius:99px;padding:13px 22px;background:var(--signal);color:var(--on-signal);font:700 15px system-ui;box-shadow:0 8px 24px color-mix(in oklab,var(--signal) 35%,transparent);cursor:pointer}
@media print{body{background:#fff}.print{display:none}h2{break-after:avoid}table,ol,.kpis{break-inside:avoid}}
</style></head><body><main>
<header><img src="${logo}" alt=""><div><h1>${tr('Bilan des repas', 'Meals report')}</h1><p><b>${esc(S.event.name)}</b></p>${S.event.start ? `<p>${esc(X.spanText(S.event.start, S.event.end))}</p>` : ''}</div></header>
<div class="kpis">
${kpi(tr('Coût total', 'Total cost'), eur(s.cost), delta(s.cost, prev?.cost, pl + ': ' + eur(prev?.cost || 0)))}
${kpi(tr('Moyenne par personne', 'Average per person'), eur(s.avg), delta(s.avg, prev?.avg, pl + ': ' + eur(prev?.avg || 0))).replace('class="kpi"', 'class="kpi main"')}
${kpi('Restaurants', s.rests.length)}
${s.timed ? kpi(tr('Commandes à l’heure', 'Orders on time'), pct(s.onTime, s.timed), prev?.onTime != null ? `<small>${pl}: ${prev.onTime} %</small>` : '') : ''}
</div>
<p class="note">${tr('Moyenne par personne : coût total divisé par le nombre de couverts. Quelqu’un qui déjeune trois jours compte trois fois : c’est le coût moyen d’un repas.', 'Average per person: total cost divided by the number of meals served. Someone who has lunch on three days counts three times: this is the average cost of one meal.')}</p>

<h2>${tr('Par équipe', 'By team')}</h2>
<table><thead><tr><th>${tr('Équipe', 'Team')}</th><th class="n">${Me}</th><th class="n">${Co}</th><th class="n">${Mo}</th><th class="n p">${tr('Part', 'Share')}</th><th></th></tr></thead><tbody>
${s.teams.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${t.people}</td><td class="n">${eur(t.cost)}</td><td class="n">${t.people ? eur(t.cost / t.people) : '–'}</td><td class="n p">${pct(t.cost, s.cost)}</td><td class="b">${bar(t.cost, maxT)}</td></tr>`).join('')}
</tbody><tfoot><tr><td>Total</td><td class="n">${s.people}</td><td class="n">${eur(s.cost)}</td><td class="n">${eur(s.avg)}</td><td class="n p">100 %</td><td></td></tr></tfoot></table>

<h2>${tr('Par jour', 'By day')}</h2>
<table><thead><tr><th>${tr('Jour', 'Day')}</th><th class="n">${Me}</th><th class="n">${Co}</th><th class="n">${Mo}</th><th></th></tr></thead><tbody>
${s.days.map((d) => `<tr><td>${esc(X.dayName(d.date))}</td><td class="n">${d.people}</td><td class="n">${eur(d.cost)}</td><td class="n">${eur(d.cost / d.people)}</td><td class="b">${bar(d.people, maxD)}</td></tr>`).join('')}
</tbody></table>
${s.peak ? `<p class="note">${tr(`Pic : ${s.peak.people} repas le ${esc(X.mealName(s.peak.m).toLowerCase())}.`, `Peak: ${s.peak.people} meals on ${esc(X.mealName(s.peak.m))}.`)}</p>` : ''}

<h2>${tr('Par restaurant', 'By restaurant')}</h2>
<table><thead><tr><th>Restaurant</th><th class="n">${Me}</th><th class="n">${Co}</th><th class="n">${Mo}</th><th></th></tr></thead><tbody>
${s.rests.map((r) => `<tr><td>${esc(r.name)}</td><td class="n">${r.people}</td><td class="n">${eur(r.cost)}</td><td class="n">${eur(r.cost / r.people)}</td><td class="b">${bar(r.cost, maxR)}</td></tr>`).join('')}
</tbody></table>

<div class="two"><div><h2>${tr('Plats les plus commandés', 'Most ordered dishes')}</h2><!-- boissons exclues --><ol>${s.dishes.slice(0, 10).map((d) => `<li>${esc(d.name)}<b>${d.qty}</b></li>`).join('')}</ol></div>
<div><h2>${tr('Organisation', 'Organisation')}</h2><table><tbody>
<tr><td>${tr('Réponses des équipes', 'Team responses')}</td><td class="n">${s.answered} / ${s.expected}</td></tr>
${s.timed ? `<tr><td>${tr('Commandes avant l’heure limite', 'Orders before the deadline')}</td><td class="n">${s.onTime} / ${s.timed}</td></tr>` : ''}
<tr><td>${tr('« On ne mange pas »', '“Not eating”')}</td><td class="n">${s.none}</td></tr>
<tr><td>${tr('Repas organisés', 'Meals organised')}</td><td class="n">${s.meals.length}</td></tr>
</tbody></table></div></div>
${prev ? `<p class="note">${tr('Comparaison avec l’édition précédente : ', 'Compared with the previous edition: ')}${esc(prev.name)}${prev.dates ? ' (' + esc(prev.dates) + ')' : ''}.</p>` : `<p class="note">${tr('La comparaison avec l’édition précédente apparaîtra ici dès le prochain projet clôturé.', 'The comparison with the previous edition will appear here once the next project is closed.')}</p>`}
${s.unpriced ? `<p class="note">⚠️ ${tr(`${s.unpriced} article(s) sans prix ne sont pas comptés.`, `${s.unpriced} item(s) without a price are not counted.`)}</p>` : ''}
${s.timed ? `<p class="note">${tr('Commandes « à l’heure » : dernière validation par l’équipe avant l’heure limite du service. Les ajouts faits par l’organisateur ne comptent pas.', 'Orders “on time”: the team’s last confirmation came before the sitting’s deadline. Additions made by the organiser do not count.')}</p>` : ''}
<button class="print" onclick="print()">${tr('Imprimer · PDF', 'Print · PDF')}</button>
</main></body></html>`;
}
