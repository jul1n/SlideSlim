// Mesures faites avec engine.js, dans Edge, sur les six fichiers d'origine de Wikimedia
// Commons (voir CREDITS.md), chaque photo occupant la moitié de la largeur d'une diapositive.
// Pour chaque profil : [octets de l'image dans la copie, largeur, hauteur].
export const PHOTOS = [
  { id: "bille", nom: "La Terre vue d’Apollo 17", iw: 3000, ih: 3002, avant: 6511067, standard: [246036, 1000, 1001], fullhd: [163152, 960, 961], maximum: [59916, 640, 640] },
  { id: "hubble", nom: "Champ ultra-profond de Hubble", iw: 3100, ih: 3100, avant: 3948961, standard: [214109, 1000, 1000], fullhd: [133677, 960, 960], maximum: [49159, 640, 640] },
  { id: "saturne", nom: "Saturne vue par Cassini", iw: 4613, ih: 2233, avant: 2305089, standard: [24369, 1000, 484], fullhd: [17420, 960, 465], maximum: [8011, 640, 310] },
  { id: "pas", nom: "Empreinte sur la Lune", iw: 2349, ih: 2369, avant: 1205528, standard: [324110, 1000, 1009], fullhd: [226049, 960, 968], maximum: [93460, 640, 645] },
  { id: "isabel", nom: "Ouragan Isabel", iw: 3032, ih: 2007, avant: 712725, standard: [94287, 1000, 662], fullhd: [58765, 960, 635], maximum: [22036, 640, 424] },
  { id: "terre", nom: "Lever de Terre", iw: 2400, ih: 2400, avant: 311263, standard: [60381, 1000, 1000], fullhd: [41077, 960, 960], maximum: [15994, 640, 640] },
];
// Les six ensemble, une par diapositive : poids du fichier .pptx entier, avant puis après.
export const ENSEMBLE = { avant: 15008755, standard: 975589, fullhd: 652437, maximum: 260873 };
