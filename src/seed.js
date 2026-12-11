// Données de départ. Ensuite, tout se modifie depuis la page admin.
let n = 0;
const it = (name, price, desc = '', groups = []) => ({ id: 'i' + ++n, name, price, desc, groups, out: false });
const ch = (...names) => names.map((c) => (typeof c === 'string' ? { name: c, price: 0, out: false } : { price: 0, out: false, ...c }));
const sec = (name, items, days) => ({ id: 's' + ++n, name, days: days || null, items });
const cuisson = { id: 'cuisson', name: 'Cuisson', choices: ch('Bleu', 'Saignant', 'À point', 'Bien cuit') };

export const seed = () => {
  n = 0;
  const T = 'Tomate San Marzano, fior di latte, ';
  return {
    rev: 1,
    services: [{ id: 'arkane', name: 'Arkane Media' }],
    meals: ['2026-12-09', '2026-12-10', '2026-12-11'].flatMap((date) =>
      ['midi', 'soir'].map((slot) => ({ id: `${date}-${slot}`, date, slot, restaurantId: '', time: '', deadline: '', note: '' }))),
    restaurants: [
      { id: 'bellagio', name: 'Trattoria di Bellagio', address: '101 avenue des Ternes, 75017 Paris', phone: '', photos: [],
        groups: [{ id: 'acc', name: 'Accompagnement', choices: ch('Pommes de terre', 'Légumes grillés', 'Salade verte', 'Spaghetti au beurre', 'Spaghetti sauce tomate') }, cuisson],
        sections: [
          sec('Pizzas', [
            it('Margherita', 12, T + 'basilic'), it('Diva', 16, T + 'jambon cuit, champignons frais'),
            it('Burrata', 17, T + 'tomates cerises, burrata des Pouilles, roquette'), it('Vegetariana', 15, T + 'légumes grillés, roquette'),
            it('Calzone', 17, T + "jambon cuit, jaune d'œuf"), it('Gusto Rosso', 17, T + 'gorgonzola, stracchino, taleggio'),
            it('Giorgio', 18, T + 'saucisse piquante, scamorza'), it('San Daniele', 19, T + 'jambon cru San Daniele, roquette, parmesan'),
            it('Tartufo', 20, 'Crème de truffe, fontina, roquette, parmesan râpé')]),
          sec('Pâtes', [
            it("Spaghetti ail, piment et huile d'olive", 13), it('Spaghetti bolognaise', 17), it('Spaghetti carbonara', 18),
            it('Linguine tomate et basilic', 14), it('Linguine alle vongole', 22, 'Palourdes'), it("Penne all'arrabbiata", 15),
            it('Penne alla norcina', 23), it('Lasagnes à la viande', 19)]),
          sec('Pâtes fraîches maison', [
            it('Gnocchi alla sorrentina', 15), it('Gnocchi quatre fromages et pistaches', 18), it('Rigatoni alla Norma', 17),
            it('Torcetti au pesto et stracciatella', 18), it('Ravioli ricotta, épinards et sauge', 22)]),
          sec('Viandes', [
            it('Veau au citron', 22, 'Fines tranches', ['acc']), it('Escalope de veau milanaise', 24, '', ['acc']),
            it('Tagliata de filet de bœuf', 32, '', ['cuisson', 'acc'])]),
        ] },
      { id: 'bertrand', name: 'Chez Bertrand Bistrot', address: '99 avenue des Ternes, 75017 Paris', phone: '01 45 74 10 57', photos: [],
        groups: [structuredClone(cuisson),
          { id: 'jambon', name: 'Jambon', choices: ch('Sans jambon', { name: 'Avec jambon', price: 5 }) },
          { id: 'coupe', name: 'Coupe', choices: ch('Colonel', 'Williamine') }],
        sections: [
          sec('Entrées', [
            it('Camembert rôti au miel et au thym', 12), it('Salade de pastèque', 11, 'Feta, amandes, menthe fraîche'),
            it('Planchette de charcuteries', 9), it('Planche de charcuteries', 15.5), it('Pâté en croûte au foie gras', 18),
            it('Burratina et tomates multicolores', 14), it('Œuf mayonnaise', 9), it('Gravlax de saumon', 11, 'Mayonnaise au wasabi'),
            it('Carpaccio de courgettes', 12, 'Chèvre frais au basilic'), it('Radis et beurre parfumé', 9)]),
          sec('Plats', [
            it('Salade de chèvre chaud', 20, '', ['jambon']), it('Saucisse au couteau', 20, 'Purée au beurre'), it('Le Mc Bertrand', 22, 'Burger'),
            it('Pièce du boucher', 24, 'Sauce au choix : à préciser en remarque', ['cuisson']), it('Steak tartare', 19, 'Frites et salade'),
            it('Moules marinières', 18, 'Frites maison'), it('Volaille croustillante', 22, 'Salade romaine et sauce césar'),
            it('Cuisses de grenouilles', 24, 'Ail et persil'), it('Côte de bœuf (pour 2)', 68, '', ['cuisson']),
            it('Andouillette AAAAA', 23, "Crème de moutarde à l'ancienne"), it('Filet de bœuf au poivre', 35, '', ['cuisson'])]),
          sec('Fromage et desserts', [
            it('Saint-Nectaire', 12), it('Crème brûlée', 10), it('Mousse au chocolat', 12), it('Cookie au chocolat', 14, 'Glace vanille'),
            it('Pavlova aux fruits rouges', 13), it('Coupe alcoolisée', 12, 'Colonel ou Williamine', ['coupe']),
            it('Glace vanille', 8, 'Chocolat chaud, caramel et noisettes')]),
        ] },
      { id: 'maillot', name: 'Le Petit Maillot', address: '269 boulevard Pereire, 75017 Paris', phone: '', photos: [],
        groups: [{ id: 'sup', name: 'Supplément', choices: ch({ name: 'Sans supplément', none: true }, { name: 'Extra merguez', price: 3 }, { name: 'Extra boulette', price: 3 }) }],
        sections: [sec('Couscous du jeudi', [
          it('Couscous poulet fermier', 19.5, 'Servi avec une merguez', ['sup']), it('Couscous boulettes de bœuf', 19.9, 'Servi avec une merguez', ['sup']),
          it('Couscous bœuf', 19.9, 'Servi avec une merguez', ['sup']), it("Couscous méchoui d'agneau", 23.5, 'Servi avec une merguez', ['sup']),
          it('Couscous Petit Maillot', 26.5, '3 viandes : poulet, bœuf, merguez', ['sup'])], [4])] },
      // McDonald's fixe ses prix restaurant par restaurant : aucun prix affiché.
      { id: 'mcdo', name: "McDonald's", address: '277 boulevard Pereire, place de la Porte Maillot, 75017 Paris', phone: '', photos: [],
        groups: [
          { id: 'taille', name: 'Taille', choices: ch('Best Of', 'Maxi Best Of') },
          { id: 'acc', name: 'Accompagnement', choices: ch('Frites', 'Deluxe Potatoes', "P'tite Salade") },
          { id: 'boisson', name: 'Boisson', choices: ch('Coca-Cola', 'Coca-Cola Zéro', 'Coca Zéro poire cannelle', 'Fanta', 'Sprite', 'Ice Tea', "Jus d'orange", 'Eau plate', 'Eau gazeuse') },
          { id: 'sauce', name: 'Sauce', choices: ch({ name: 'Sans sauce', none: true }, 'Ketchup', 'Mayonnaise', 'Barbecue', 'Curry', 'Chinoise', 'Potatoes', 'Truffe') },
          { id: 'mcdeal', name: 'Sandwich', choices: ch('Bœuf', 'Poulet', 'Poisson') },
          { id: 'dessert', name: 'Dessert ou café', choices: ch("P'tit Sundae", 'Milkshake vanille', 'Milkshake fraise', 'Donut sucré', 'McPops', 'Espresso', 'Café allongé') },
        ],
        sections: (() => {
          const M = ['taille', 'acc', 'boisson', 'sauce'];
          const noel = [['Secret Santa Beef', 'Bœuf, cheddar blanc, bacon, oignons frits, sauce érable et épices'], ['Secret Santa Double Beef', 'La même, double steak'],
            ['Secret Santa Chicken', 'Poulet pané, cheddar blanc, oignons frits, sauce érable et épices'], ['Secret Santa Double Chicken', 'La même, double poulet']];
          const base = ['Big Mac', '280 Original', 'Royal Deluxe', 'Royal Bacon', 'Royal Cheese', 'CBO', 'McChicken', 'Filet-O-Fish', 'McExtreme 1 steak', 'McExtreme 2 steaks', 'Double Cheese', 'Double Cheese Bacon', 'McWrap'];
          const desc = (b) => (b === 'McWrap' ? 'Recette à préciser en remarque' : '');
          return [
            sec('En ce moment', [...noel.map(([b, d]) => it('Menu ' + b, 0, d, M)), it('Étoiles Secret Santa au cheddar (x4)', 0, 'Avec sauce saveur truffe'),
              it('McFlurry Nocciola & cajou caramélisée', 0)]),
            sec('Menus', [...base.map((b) => it('Menu ' + b, 0, desc(b), M)), it('Menu 6 Chicken McNuggets', 0, '', M), it('Menu 9 Chicken McNuggets', 0, '', M),
              it('Menu Salade Caesar Poulet', 0, '', ['boisson']), it('Menu Salade Caesar Veggie', 0, 'Végétarien', ['boisson']),
              it('McDeal', 0, 'Sandwich, petite frite, petite boisson, dessert ou café', ['mcdeal', 'boisson', 'dessert'])]),
            sec('Sans menu', [...noel.map(([b]) => it(b, 0)), ...base.map((b) => it(b, 0, desc(b))), it('Hamburger', 0), it('Cheeseburger', 0), it('Croque McDo', 0),
              it('6 Chicken McNuggets', 0, '', ['sauce']), it('9 Chicken McNuggets', 0, '', ['sauce']), it('20 Chicken McNuggets', 0, 'À partager', ['sauce']),
              it('4 Veggie McPlant Nuggets', 0, 'Végétarien', ['sauce']), it('Salade Caesar Poulet', 0), it('Salade Caesar Veggie', 0, 'Végétarien')]),
            sec('Accompagnements', [it('Frites', 0, '', ['sauce']), it('Deluxe Potatoes', 0, '', ['sauce']), it("P'tite Salade", 0)]),
            sec('Desserts', [it('Sundae', 0, 'Parfum à préciser en remarque'), it('Milkshake vanille', 0), it('Milkshake fraise', 0), it('Donut sucré', 0), it('McPops', 0)]),
            sec('Boissons', [it('Boisson froide', 0, '', ['boisson']), it('Espresso', 0), it('Café allongé', 0)]),
          ];
        })() },
    ],
  };
};
