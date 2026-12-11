// Carte de Chez Bertrand (photo du 8 décembre 2026), appliquée une seule fois. Ensuite, tout se modifie dans l'admin.
const ch = (...names) => names.map((n) => (typeof n === 'string' ? { name: n, price: 0, out: false } : { price: 0, out: false, ...n }));

const GROUPS = [
  { id: 'cuisson', name: 'Cuisson', choices: ch('Bleu', 'Saignant', 'À point', 'Bien cuit') },
  { id: 'coupe', name: 'Coupe', choices: ch('Colonel', 'Williamine') },
  { id: 'garniture', name: 'Garniture', choices: ch('Frites fraîches', 'Riz sauvage bio', 'Purée de pommes de terre', 'Haricots verts', 'Salade verte') },
  { id: 'sauce', name: 'Sauce', choices: ch('Poivre', 'Morilles', 'Béarnaise', 'Crème à la moutarde ancienne') },
  { id: 'nappage', name: 'Nappage', choices: ch('Chocolat chaud', 'Caramel') },
  { id: 'vin', name: 'Vin', choices: ch('Rouge', 'Blanc', 'Rosé') },
  // « item » relie le choix au plat de la carte : en rupture à la carte, il l'est aussi dans la formule.
  { id: 'f-entree', name: 'Entrée', choices: ch({ name: 'Œufs mayonnaise', item: 'i36' }, { name: 'Soupe du moment', item: 'bt-soupe' }) },
  { id: 'f-plat', name: 'Plat', choices: ch({ name: 'Moules marinières et frites maison', item: 'i46' }, { name: 'Steak tartare', item: 'i45' }) },
  { id: 'f-dessert', name: 'Dessert', choices: ch({ name: 'Crème brûlée', item: 'i54' }, { name: 'Crémeux citron et sablé breton', item: 'bt-citron' }) },
];
const CARTE = [
  { id: 'bt-formules', name: 'Formule déjeuner', days: [1, 2, 3, 4, 5], slot: 'midi', items: [
    ['bt-f1', 'Formule entrée + plat', 20, '', ['f-entree', 'f-plat']],
    ['bt-f2', 'Formule plat + dessert', 20, '', ['f-plat', 'f-dessert']],
    ['bt-pichet', 'Pichet de vin 50 cl', 15, '', ['vin']]] },
  { id: 's40', name: 'Entrées', items: [
    ['i36', 'Œufs mayonnaise presque champion du monde', 9],
    ['i30', 'Camembert rôti au miel et thym', 12],
    ['bt-haricots', 'Salade de haricots verts et champignons de Paris', 11],
    ['i34', 'Pâté en croûte au foie gras', 18],
    ['i33', 'Planche de charcuteries', 15.5],
    ['bt-escargots', '6 escargots de Bourgogne', 17],
    ['i37', 'Gravlax de saumon', 11, 'Mayonnaise au wasabi'],
    ['bt-saucisson', 'Assiette de saucisson', 10],
    ['bt-soupe', 'Soupe du moment', 9],
    ['bt-oeuf', 'Œuf poché aux morilles', 10]] },
  { id: 's52', name: 'Plats', items: [
    ['bt-canard', 'Cuisse de canard confite', 24, "Pommes sautées à l'ail"],
    ['i42', 'Saucisse au couteau', 20, 'Pommes purée au beurre'],
    ['bt-veau', 'Escalope de veau à la normande', 28, '', ['garniture']],
    ['i43', 'Le Mc Bertrand du moment', 22, 'Burger', ['garniture']],
    ['i51', 'Filet de bœuf au poivre', 35, '', ['cuisson', 'garniture']],
    ['i50', 'Andouillette AAAAA', 23, "Crème de moutarde à l'ancienne", ['garniture']],
    ['i46', 'Moules marinières', 18, 'Frites maison'],
    ['i44', 'Pièce du boucher', 24, '', ['cuisson', 'sauce', 'garniture']],
    ['i45', 'Steak tartare haché « Menut »', 19, '', ['garniture']],
    ['bt-peche', 'Pêche côtière rôtie', 29, 'Fondue de poireaux, sauce au vin blanc'],
    ['i48', 'Cuisses de grenouilles persillées', 24, '', ['garniture']]] },
  { id: 'bt-partager', name: 'À partager et supplément', items: [
    ['i49', 'Côte de bœuf (pour 2)', 70, '', ['cuisson', 'sauce', 'garniture']],
    ['bt-garniture', 'Supplément garniture', 3, '', ['garniture']]] },
  { id: 's60', name: 'Fromage et desserts', items: [
    ['i53', 'Saint-Nectaire de chez Souchal', 12],
    ['i54', 'Crème brûlée', 10],
    ['bt-fondant', 'Fondant au chocolat', 12, 'Chantilly pralinée amande et noisette'],
    ['bt-citron', 'Crémeux citron et sablé breton', 9],
    ['i59', 'Glace vanille minute', 8, 'Noisettes torréfiées', ['nappage']],
    ['i56', 'Cookie au chocolat', 14, 'Glace vanille bourbon, à partager ou pas'],
    ['i58', 'Coupe alcoolisée', 12, '', ['coupe']]] },
];

export function applyBertrand(config) {
  const r = config.restaurants.find((x) => x.id === 'bertrand');
  if (!r) return config;
  const old = r.sections.flatMap((s) => s.items), used = new Set();
  const sections = CARTE.map((s) => ({ days: null, ...s, items: s.items.map(([id, name, price, desc = '', groups = []]) => {
    used.add(id);
    return { id, name, price, desc, groups, out: !!old.find((i) => i.id === id)?.out, hidden: false };
  }) }));
  // Les plats qui ne sont plus à la carte sont masqués, pas supprimés.
  for (const s of r.sections) {
    const gone = s.items.filter((i) => !used.has(i.id)).map((i) => ({ ...i, hidden: true }));
    if (!gone.length) continue;
    const t = sections.find((x) => x.id === s.id);
    t ? t.items.push(...gone) : sections.push({ ...s, items: gone });
  }
  r.sections = sections;
  r.groups = [...structuredClone(GROUPS), ...r.groups.filter((g) => !GROUPS.some((x) => x.id === g.id))];
  return config;
}
