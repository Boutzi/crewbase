// Catalogue McDonald's (prix_mcdo_paris.csv), appliqué une seule fois. Ensuite, tout se modifie dans l'admin.
import { importCatalog } from '../public/reports.js';

const CSV = `categorie;article;prix
Petite faim salée;Étoiles Secret Santa au Cheddar x4;4.50
Petite faim salée;P'tit Wrap Ranch;2.95
Petite faim salée;P'tit Wrap Ranch Veggie;2.95
Petite faim salée;Double Cheese Bacon;7.20
Petite faim salée;Double Cheeseburger;6.50
Petite faim salée;Cheeseburger;3.90
Petite faim salée;Hamburger;3.20
Petite faim salée;4 Chicken McNuggets;4.20
Petite faim salée;6 Chicken McNuggets;6.90
Petite faim salée;9 Chicken McNuggets;8.20
Petite faim salée;4 Veggie McPlant Nuggets;4.20
Petite faim salée;6 Veggie McPlant Nuggets;6.90
Petite faim salée;9 Veggie McPlant Nuggets;8.20
Petite faim salée;Egg & Bacon McMuffin;4.30
Frites;Petite Frite;2.50
Frites;Moyenne Frite;3.80
Frites;Grande Frite;4.20
Frites;Moyenne Deluxe Potatoes;3.80
Frites;Grande Deluxe Potatoes;4.20
Sauces;Sauce Chinoise;0.40
Sauces;Sauce Classic Moutarde;0.40
Sauces;Sauce Classic Barbecue;0.40
Sauces;Sauce Curry;0.40
Sauces;Sauce Creamy Deluxe;0.40
Sauces;Sauce Caesar;0.20
Sauces;Vinaigrette à l'Huile de Noisette;0.15
Sauces;Sauce saveur Truffe;0.30
Produits à partager;Boîte à partager;14.90
Produits à partager;20 Chicken McNuggets;13.90
Boissons froides;Soda 25cl (Coca, Coca sans sucres, Ice Tea, Fanta, Oasis...);2.50
Boissons froides;Soda 40cl (Coca, Coca sans sucres, Ice Tea, Fanta, Oasis...);3.70
Boissons froides;Soda 50cl (Coca, Coca sans sucres, Ice Tea, Fanta, Oasis...);3.90
Boissons froides;Eau by McDo Plate 40cl;3.00
Boissons froides;Eau by McDo Plate 50cl;3.50
Boissons chaudes;Ristretto;1.50
Boissons chaudes;Espresso;1.50
Boissons chaudes;Double Espresso;2.50
Boissons chaudes;Café Allongé;2.00
Boissons chaudes;Grand Café Allongé;4.00
Boissons chaudes;Café Latte;2.00
Boissons chaudes;Grand Café Latte;4.00
Boissons chaudes;Café Latte Gourmand;3.00
Boissons chaudes;Grand Café Latte Gourmand;5.00
Boissons chaudes;Cappuccino;2.00
Boissons chaudes;Grand Cappuccino;4.00
Boissons chaudes;Chocolat Chaud;2.00
Boissons chaudes;Grand Chocolat Chaud;4.00
Boissons chaudes;Chocolat Chaud Gourmand;3.00
Boissons chaudes;Grand Chocolat Chaud Gourmand;5.00
Boissons chaudes;Thé Earl Grey Bio;2.70
Boissons chaudes;Grand Thé Earl Grey Bio;3.50
Desserts;Danonino Go Fraise;2.00
Desserts;P'tit Ananas;2.20
Desserts;P'tite Pomme;2.20
Desserts;P'tites Tomates;2.10
Desserts;Berlingo' Pomme-Pêche;1.80
Desserts;Bio à boire saveur fraise;2.00
Desserts;Apple Pie;2.50
Desserts;Sachet de 5 McPops;5.00
Desserts;Sachet de 3 McPops;3.50
Desserts;McPops Saveur Noisette;1.50
Desserts;McPops Fruits Rouges;1.50
Desserts;McPops saveur chocolat noisette;1.50
Desserts;Donut Sucré;3.00
Desserts;Donut cacao-noisette;3.00
Desserts;McFlurry Daim;4.60
Desserts;McFlurry Nature;4.60
Desserts;McFlurry KitKat;4.60
Burgers;Bacon & Beef McMuffin;4.00
Burgers;Egg & Cheese McMuffin;3.20
Burgers;Filet-O-Fish;6.40
Burgers;McFish;3.20
Burgers;Royal Deluxe;7.90
Burgers;Royal Bacon;7.90
Burgers;Royal Cheese;7.90
Burgers;Big Mac;6.95
Burgers;McChicken;6.40
Burgers;McWrap Poulet Bacon & New York;8.00
Burgers;Double Filet-O-Fish;7.60
Burgers;Big Tasty 1 steak;9.20
Burgers;Big Tasty 2 steaks;11.30
Burgers;CBO;9.20
Burgers;Double Fish New York;8.20
Burgers;McExtreme 1 steak;9.90
Burgers;McExtreme 2 steaks;12.90
Burgers;McWrap Veggie;7.80
Burgers;Secret Santa Beef Burger;10.70
Burgers;Secret Santa Chicken Burger;9.50
Burgers;Secret Santa Double Chicken Burger;11.50
Burgers;Secret Santa Double Beef Burger;12.70
Burgers;280 Original;9.60
Burgers;Fish New York;6.90
Menu Best Of;Best Of Royal Deluxe;10.80
Menu Best Of;Best Of Royal Bacon;10.90
Menu Best Of;Best Of Royal Cheese;10.80
Menu Best Of;Best Of Big Mac;10.80
Menu Best Of;Best Of McWrap Poulet Bacon & New York;10.80
Menu Best Of;Best Of Double Filet-O-Fish;10.60
Menu Best Of;Best Of Double Cheese Bacon;10.20
Menu Best Of;Best Of CBO;12.50
Menu Best Of;Best Of 9 Chicken McNuggets;11.20
Menu Best Of;Best Of 6 Chicken McNuggets;10.80
Menu Best Of;Best Of 9 Veggie McPlant Nuggets;11.20
Menu Best Of;Best Of 6 Veggie McPlant Nuggets;10.80
Menu Best Of;Best Of Big Tasty 1 steak;12.20
Menu Best Of;Best Of Big Tasty 2 steaks;14.30
Menu Best Of;Best Of 280 Original;12.60
Menu Best Of;Best Of McWrap Veggie;10.80
Menu Best Of;Best Of Fish New York;9.90
Menu Best Of;Best Of Double Fish New York;11.20
Menu Best Of;Best Of McExtreme 1 steak;12.90
Menu Best Of;Best Of McExtreme 2 steaks;15.90
Menu Best Of;Best Of Secret Santa Beef Burger;13.70
Menu Best Of;Best Of Secret Santa Double Beef Burger;15.70
Menu Best Of;Best Of Secret Santa Chicken Burger;12.50
Menu Best Of;Best Of Secret Santa Double Chicken Burger;14.50
Menu Best Of;Best Of Double Cheeseburger;7.50
Menu Best Of;Best Of McChicken;7.50
Menu Best Of;Best Of Filet-O-Fish;7.50
Menu Maxi Best Of;Maxi Best Of McChicken;10.60
Menu Maxi Best Of;Maxi Best Of McWrap Poulet Bacon & New York;12.00
Menu Maxi Best Of;Maxi Best Of Double Cheeseburger;10.60
Menu Maxi Best Of;Maxi Best Of Double Cheese Bacon;11.40
Menu Maxi Best Of;Maxi Best Of Filet-O-Fish;10.60
Menu Maxi Best Of;Maxi Best Of Double Filet-O-Fish;11.80
Menu Maxi Best Of;Maxi Best Of Big Tasty 1 steak;13.40
Menu Maxi Best Of;Maxi Best Of Big Tasty 2 steaks;15.50
Menu Maxi Best Of;Maxi Best Of CBO;13.40
Menu Maxi Best Of;Maxi Best Of Royal Deluxe;12.00
Menu Maxi Best Of;Maxi Best Of Royal Cheese;12.00
Menu Maxi Best Of;Maxi Best Of Royal Bacon;12.10
Menu Maxi Best Of;Maxi Best Of Big Mac;12.00
Menu Maxi Best Of;Maxi Best Of Double Fish New York;12.40
Menu Maxi Best Of;Maxi Best Of McExtreme 1 steak;14.10
Menu Maxi Best Of;Maxi Best Of McExtreme 2 steaks;17.10
Menu Maxi Best Of;Maxi Best Of 9 Chicken McNuggets;12.40
Menu Maxi Best Of;Maxi Best Of 6 Chicken McNuggets;12.00
Menu Maxi Best Of;Maxi Best Of 6 Veggie McPlant Nuggets;12.00
Menu Maxi Best Of;Maxi Best Of 9 Veggie McPlant Nuggets;12.40
Menu Maxi Best Of;Maxi Best Of Secret Santa Beef Burger;14.90
Menu Maxi Best Of;Maxi Best Of Secret Santa Double Beef Burger;16.90
Menu Maxi Best Of;Maxi Best Of Secret Santa Chicken Burger;13.70
Menu Maxi Best Of;Maxi Best Of Secret Santa Double Chicken Burger;15.70
Menu Maxi Best Of;Maxi Best Of 280 Original;13.80
Menu Maxi Best Of;Maxi Best Of McWrap Veggie;12.00
Menu Maxi Best Of;Maxi Best Of Fish New York;11.10
Boissons chaudes;Thé Vert Menthe Bio;2.70
Boissons chaudes;Grand Thé Vert Menthe Bio;3.50
Boissons chaudes;Infusion Citron Gingembre Bio;2.70
Boissons chaudes;Grande Infusion Citron Gingembre Bio;3.50
Desserts;Café Gourmand McPops;2.50
Desserts;Café Gourmand Macaron;3.75
Produits à partager;Menu Best Of Duo 20 nuggets;16.80
Produits à partager;Menu Maxi Best Of Duo 20 nuggets;19.20
Produits à partager;Menu Best Of Trio 20 nuggets;19.80
Produits à partager;Menu Maxi Best Of Trio 20 nuggets;23.40
Sauces;Ketchup (supplément);0.10
Sauces;Mayonnaise (supplément);0.10
Menu Golden Ligue 1;Golden Secret Santa Beef Burger;14.90
Menu Golden Ligue 1;Golden Secret Santa Double Beef Burger;16.90
Menu Golden Ligue 1;Golden Secret Santa Chicken Burger;13.70
Menu Golden Ligue 1;Golden Secret Santa Double Chicken Burger;15.70
Menu Golden Ligue 1;Golden 280 Original;13.20
Menu Golden Ligue 1;Golden McWrap Veggie;12.70
Menu Golden Ligue 1;Golden Fish New York;11.10
Menu Golden Ligue 1;Golden Double Fish New York;12.40
Menu Golden Ligue 1;Golden McExtreme 1 steak;14.10
Menu Golden Ligue 1;Golden McExtreme 2 steaks;17.10
Menu Golden Ligue 1;Golden 6 Chicken McNuggets;12.00
Menu Golden Ligue 1;Golden 6 Veggie McPlant Nuggets;12.00
Menu Golden Ligue 1;Golden 9 Veggie McPlant Nuggets;12.40
Menu Golden Ligue 1;Golden Royal Bacon;12.00
Menu Golden Ligue 1;Golden McChicken;9.00
Menu Golden Ligue 1;Golden Royal Cheese;12.00
Menu Golden Ligue 1;Golden Double Cheeseburger;9.00
Menu Golden Ligue 1;Golden Filet-O-Fish;9.00
Menu Golden Ligue 1;Golden Royal Deluxe;12.00
Menu Golden Ligue 1;Golden CBO;12.70
Menu Golden Ligue 1;Golden McWrap Poulet Bacon & New York;12.70
Menu Golden Ligue 1;Golden Double Cheese Bacon;11.10
Menu Golden Ligue 1;Golden Double Filet-O-Fish;12.70
Menu Golden Ligue 1;Golden Big Tasty 1 steak;12.20
Menu Golden Ligue 1;Golden Big Tasty 2 steaks;15.50
Menu Golden Ligue 1;Golden Big Mac;12.00`;
const ORDER = ['Menu Best Of', 'Menu Maxi Best Of', 'Menu Golden Ligue 1', 'Burgers', 'Petite faim salée', 'Frites', 'Sauces', 'Boissons froides', 'Desserts', 'Boissons chaudes', 'Produits à partager'];
const group = (id, name, names) => ({ id, name, choices: names.map((n) => ({ name: n, price: 0, out: false })) });

export function applyMcdo(config) {
  const r = config.restaurants.find((x) => x.id === 'mcdo');
  if (!r) return config;
  let n = 0;
  importCatalog(r, CSV, () => 'mc' + ++n);
  const has = (id) => r.groups.some((g) => g.id === id);
  if (!has('soda')) r.groups.push(group('soda', 'Boisson', ['Coca-Cola', 'Coca sans sucres', 'Ice Tea', 'Fanta', 'Oasis']));
  if (!has('golden')) r.groups.push(group('golden', 'Produit Golden en plus', ['Cheeseburger', 'Hamburger', 'Croque McDo', '4 Chicken McNuggets', '4 Veggie McPlant Nuggets']));
  for (const s of r.sections) for (const i of s.items) {
    if (i.hidden) continue;
    const g = [];
    if (/^Menu (Maxi )?Best Of$|^Menu Golden/.test(s.name)) g.push('acc', 'boisson');
    if (s.name.startsWith('Menu Golden')) g.push('golden');
    if (/nuggets/i.test(i.name) && !/Duo|Trio/.test(i.name)) g.push('sauce');
    if (i.name.startsWith('Soda')) g.push('soda');
    i.groups = g.filter(has);
    if (/Duo|Trio/.test(i.name)) i.desc = 'Boissons, frites et sauces à préciser en remarque';
  }
  const rank = (s) => { const k = ORDER.indexOf(s.name); return k < 0 ? 99 : k; };
  r.sections.sort((a, b) => rank(a) - rank(b));
  return config;
}
