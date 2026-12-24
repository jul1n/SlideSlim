// Modèle de la démonstration, sans affichage : photos en petits cubes, allègement, chute,
// et calcul de taille repris de web/engine.js. Partagé par la vue 2D, la scène 3D et le calculateur.
(function (racine) {
  "use strict";

  // ---------------------------------------------------------------- Diapositive (16 × 9 unités)
  const NX = 56, NY = 36, NIVEAU_MAX = 10;
  const SOL = -4.5;
  // Les deux photos ont le même nombre de cubes, mais pas la même place sur la diapositive.
  const PHOTOS = [
    { nom: "grande", x: -3.2, y: -0.95, l: 8, h: (8 * NY) / NX, couleur: montagne },
    { nom: "petite", x: 3.8, y: -2.235, l: 4, h: (4 * NY) / NX, couleur: bateau },
  ];
  const TOTAL = PHOTOS.length * NX * NY;

  function hasard(graine) {
    let a = graine >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const melange = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  function montagne(u, v) {
    const pic = (c, h, l) => h * Math.max(0, 1 - Math.abs(u - c) / l);
    const pres = 0.8 - Math.max(pic(0.3, 0.52, 0.36), pic(0.62, 0.34, 0.26), pic(0.98, 0.44, 0.3));
    const loin = 0.56 + 0.05 * Math.sin(u * 8 + 1) + 0.03 * Math.sin(u * 19);
    if (v > 0.8) return melange([74, 158, 190], [38, 104, 142], (v - 0.8) / 0.2);
    if (v > pres) {
      if (v < 0.44 + 0.03 * Math.sin(u * 48)) return [250, 250, 246];
      return melange([62, 148, 108], [30, 98, 72], (v - pres) / 0.5);
    }
    if (Math.hypot((u - 0.8) * 1.55, v - 0.2) < 0.115) return [255, 190, 60];
    if (v > loin) return [146, 196, 178];
    return melange([158, 212, 236], [238, 240, 220], v / 0.6);
  }

  function bateau(u, v) {
    if (v > 0.6 && v < 0.78 && u > 0.2 + (v - 0.6) * 0.6 && u < 0.82 - (v - 0.6) * 0.6) return [206, 86, 46];
    if (v > 0.1 && v < 0.55 && u > 0.5 && u < 0.5 + (v - 0.1) * 0.62) return [255, 252, 240];
    if (v > 0.2 && v < 0.55 && u < 0.46 && u > 0.46 - (v - 0.2) * 0.62) return [255, 190, 60];
    if (v > 0.08 && v < 0.62 && u >= 0.46 && u <= 0.5) return [92, 58, 40];
    if (v > 0.7) return melange([52, 140, 176], [28, 92, 130], (v - 0.7) / 0.3);
    return melange([150, 210, 234], [222, 240, 240], v / 0.7);
  }

  // Couleurs d'origine, avec un léger grain : c'est ce détail que l'allègement retire.
  const SOURCES = PHOTOS.map((photo, k) => {
    const alea = hasard(11 + k), c = new Float32Array(NX * NY * 3);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const rvb = photo.couleur((i + 0.5) / NX, (j + 0.5) / NY), grain = (alea() - 0.5) * 22;
      for (let q = 0; q < 3; q++) c[(j * NX + i) * 3 + q] = Math.min(255, Math.max(0, rvb[q] + grain));
    }
    return c;
  });

  // Une seule densité visée pour toute la diapositive : la petite photo perd donc plus de cubes.
  // Math.min : comme dans l'outil, une image n'est jamais agrandie.
  function grille(photo, niveau) {
    const densite = 14 * Math.pow(0.25, niveau / NIVEAU_MAX);
    const nx = Math.min(NX, Math.round(densite * photo.l));
    return { nx, ny: Math.max(1, Math.round((nx * NY) / NX)) };
  }
  const compter = (niveau) => PHOTOS.reduce((n, p) => { const g = grille(p, niveau); return n + g.nx * g.ny; }, 0);

  // Moyenne des cubes d'origine couverts par chaque cube restant
  function reduire(k, nx, ny) {
    const src = SOURCES[k], out = new Float32Array(nx * ny * 3);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x0 = (i * NX) / nx, x1 = ((i + 1) * NX) / nx, y0 = (j * NY) / ny, y1 = ((j + 1) * NY) / ny;
      let r = 0, v = 0, b = 0, poids = 0;
      for (let y = Math.floor(y0); y < Math.min(NY, Math.ceil(y1)); y++) for (let x = Math.floor(x0); x < Math.min(NX, Math.ceil(x1)); x++) {
        const w = Math.max(0, Math.min(x + 1, x1) - Math.max(x, x0)) * Math.max(0, Math.min(y + 1, y1) - Math.max(y, y0));
        const o = (y * NX + x) * 3;
        r += src[o] * w; v += src[o + 1] * w; b += src[o + 2] * w; poids += w;
      }
      const d = (j * nx + i) * 3;
      out[d] = r / poids; out[d + 1] = v / poids; out[d + 2] = b / poids;
    }
    return out;
  }

  // Ordre de retrait réparti : les cubes gardés à un niveau le sont aussi aux niveaux plus légers.
  function rangs(n) {
    const bits = Math.ceil(Math.log2(n));
    const inverse = (i) => { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); return r; };
    const rang = new Uint8Array(n);
    [...Array(n).keys()].sort((a, b) => inverse(a) - inverse(b)).forEach((cellule, r) => { rang[cellule] = r; });
    return rang;
  }
  const RX = rangs(NX), RY = rangs(NY);
  function places(rang, n) { // cellule -> place parmi les cubes gardés, ou -1
    let k = 0;
    return Array.from(rang, (r) => (r < n ? k++ : -1));
  }

  // ---------------------------------------------------------------- Cubes en mouvement
  function creerCubes() {
    const f = () => new Float32Array(TOTAL);
    const x = f(), y = f(), l = f(), h = f(), r = f(), v = f(), b = f();       // état courant
    const bx = f(), by = f(), bl = f(), bh = f(), br = f(), bv = f(), bb = f(); // but
    const p = f(), but = f(), attente = f();                                   // 0 = en place, 1 = au sol
    const sx = f(), sy = f(), sz = f(), angle = f(), tours = f(), cote = f();  // repos au sol
    const alea = hasard(2026);
    const gauss = () => (alea() + alea() + alea() + alea() - 2) * 1.6;

    // Le tas : les premiers cubes tombés sont dessous
    const chute = new Uint8Array(TOTAL).fill(255);
    for (let n = NIVEAU_MAX; n >= 0; n--) PHOTOS.forEach((photo, k) => {
      const g = grille(photo, n);
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) if (RX[i] >= g.nx || RY[j] >= g.ny) chute[k * NX * NY + j * NX + i] = n;
    });
    const PAS = 0.17, tas = new Map();
    const haut = (a, c) => tas.get(a * 1000 + c) || 0;
    [...Array(TOTAL).keys()].map((i) => [i, chute[i] + alea()]).sort((a, c) => a[1] - c[1]).forEach(([i]) => {
      const photo = PHOTOS[Math.floor(i / (NX * NY))];
      cote[i] = photo.l > 5 ? 0.15 : 0.12;
      const X = Math.max(-8, Math.min(8, photo.x + gauss() * photo.l * 0.27));
      const Z = Math.max(1, Math.min(4.4, 2.4 + gauss() * 0.8));
      let a = Math.round(X / PAS), c = Math.round(Z / PAS), ma = a, mc = c;
      for (let da = -1; da <= 1; da++) for (let dc = -1; dc <= 1; dc++) if (haut(a + da, c + dc) < haut(ma, mc)) { ma = a + da; mc = c + dc; }
      sx[i] = ma * PAS + (alea() - 0.5) * 0.05; sz[i] = mc * PAS + (alea() - 0.5) * 0.05;
      sy[i] = SOL + haut(ma, mc) + cote[i] / 2;
      if (chute[i] !== 255) tas.set(ma * 1000 + mc, haut(ma, mc) + cote[i]);
      angle[i] = (alea() - 0.5) * 1.4; tours[i] = alea() < 0.5 ? -1 : 1;
    });

    function viser(niveau) {
      PHOTOS.forEach((photo, k) => {
        const g = grille(photo, niveau), px = places(RX, g.nx), py = places(RY, g.ny), moy = reduire(k, g.nx, g.ny);
        const cl = photo.l / g.nx, ch = photo.h / g.ny;
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
          const n = k * NX * NY + j * NX + i, garde = px[i] >= 0 && py[j] >= 0, cible = garde ? 0 : 1;
          if (but[n] !== cible) { but[n] = cible; attente[n] = alea() * 0.55; }
          const o = garde ? (py[j] * g.nx + px[i]) * 3 : (j * NX + i) * 3, c = garde ? moy : SOURCES[k];
          br[n] = c[o]; bv[n] = c[o + 1]; bb[n] = c[o + 2];
          if (!garde) continue;
          bx[n] = photo.x - photo.l / 2 + (px[i] + 0.5) * cl; by[n] = photo.y + photo.h / 2 - (py[j] + 0.5) * ch;
          bl[n] = cl; bh[n] = ch;
        }
      });
    }

    const couples = [[x, bx], [y, by], [l, bl], [h, bh]], teintes = [[r, br], [v, bv], [b, bb]];
    // Avance de dt secondes. Renvoie vrai tant qu'un cube bouge.
    function avancer(dt, immediat) {
      const k = immediat ? 1 : 1 - Math.exp(-dt * 8);
      let bouge = false;
      for (const [groupe, seuil] of [[couples, 0.0005], [teintes, 0.5]]) for (const [a, c] of groupe) for (let i = 0; i < TOTAL; i++) {
        const d = c[i] - a[i];
        if (d === 0) continue;
        if (immediat || Math.abs(d) < seuil) a[i] = c[i]; else { a[i] += d * k; bouge = true; }
      }
      for (let i = 0; i < TOTAL; i++) {
        if (p[i] === but[i]) continue;
        if (immediat) { p[i] = but[i]; attente[i] = 0; continue; }
        bouge = true;
        if (attente[i] > 0) attente[i] -= dt;
        else p[i] = but[i] ? Math.min(1, p[i] + dt / 0.95) : Math.max(0, p[i] - dt / 0.95);
      }
      return bouge;
    }

    // Position, taille et rotation du cube i : [x, y, z, largeur, hauteur, profondeur, rotX, rotY]
    function lire(i, o) {
      const q = p[i], t = Math.min(1, q * 3), relief = 0.2 + (0.22 * (r[i] + v[i] + b[i])) / 765;
      const prof = relief + (cote[i] - relief) * t;
      o[0] = x[i] + (sx[i] - x[i]) * q;
      o[1] = y[i] + (sy[i] - y[i]) * q * q;
      o[2] = relief / 2 + (sz[i] - relief / 2) * (1 - (1 - q) * (1 - q));
      o[3] = l[i] * 0.95 + (cote[i] - l[i] * 0.95) * t;
      o[4] = h[i] * 0.95 + (cote[i] - h[i] * 0.95) * t;
      o[5] = prof;
      o[6] = q === 1 ? 0 : tours[i] * Math.PI * 2 * q;
      o[7] = angle[i] * q;
      return o;
    }
    viser(0);
    avancer(0, true);
    return { viser, avancer, lire, r, v, b };
  }

  // ---------------------------------------------------------------- Texte de la diapositive d'exemple
  // Toujours dessiné de la même façon : l'allègement n'y touche pas.
  function dessinerTexte(ctx, echelle) {
    const police = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.save();
    ctx.scale(echelle, echelle);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#151918";
    ctx.font = "800 1.3px " + police;
    ctx.fillText("Sortie au lac", 0.75, 1.95, 14);
    ctx.font = "600 0.56px " + police;
    ["Départ à 8 h", "Pique-nique à midi", "Retour à 17 h"].forEach((ligne, i) => {
      ctx.fillStyle = "#247958";
      ctx.fillRect(9.8, 3.05 + i * 0.85, 0.2, 0.2);
      ctx.fillStyle = "#151918";
      ctx.fillText(ligne, 10.25, 3.36 + i * 0.85, 4.95);
    });
    ctx.restore();
  }

  // ---------------------------------------------------------------- Calcul repris de web/engine.js
  // Lignes 6-10 (profils), 76-77 (échelle), 174 et 177 (rapport et arrondi). Diapositive 16:9 standard.
  const EMU_PAR_POUCE = 914400, LARGEUR = 12192000, HAUTEUR = 6858000;
  const PROFILS = {
    standard: { cadre: null, qualite: 90 },
    fullhd: { cadre: [1920, 1080], qualite: 82 },
    maximum: { cadre: [1280, 720], qualite: 72 },
  };
  function calculer(iw, ih, part, profil) {
    const { cadre } = PROFILS[profil];
    const echelle = cadre ? Math.min(cadre[0] / LARGEUR, cadre[1] / HAUTEUR) : 150 / EMU_PAR_POUCE;
    const l = LARGEUR * part * echelle, h = ((LARGEUR * part * ih) / iw) * echelle;
    const rapport = Math.min(1, Math.max(l / iw, h / ih));
    const w = Math.max(1, Math.round(iw * rapport)), k = Math.max(1, Math.round(ih * rapport));
    return { l: w, h: k, rapport, retire: 1 - (w * k) / (iw * ih) };
  }

  racine.SlideSlimModele = { NX, NY, SOL, TOTAL, NIVEAU_MAX, PHOTOS, grille, compter, reduire, creerCubes, dessinerTexte, PROFILS, calculer };
})(globalThis);
