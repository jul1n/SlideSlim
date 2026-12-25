// La page : thème, vrai moteur en direct, repères posés sur la scène, avancée du défilement.
import { alleger, peser } from "./paquet.js";
import { PHOTOS, ENSEMBLE } from "./mesures.js";

const $ = (s) => document.querySelector(s), racine = document.documentElement;
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }), entier = new Intl.NumberFormat("fr-FR");
const poids = (o) => (o >= 1048576 ? `${nf.format(o / 1048576)} Mo` : o < 10240 ? `${nf.format(o / 1024)} ko` : `${Math.round(o / 1024)} ko`);
const borner = (n, a, b) => Math.min(b, Math.max(a, n));
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const NOMS = { standard: "Standard", fullhd: "Full HD", maximum: "Maximum" };
let scene = null, p = 0, profil = "fullhd", choix = -1;

// ---------------------------------------------------------------- Thème : clair par défaut, choix retenu
const bouton = $("#theme"), sombre = () => racine.dataset.theme === "dark";
function montrerTheme() {
  bouton.textContent = sombre() ? "Thème clair" : "Thème sombre";
  $('meta[name="theme-color"]').content = sombre() ? "#202628" : "#f3f7f4";
  scene?.theme(sombre());
}
bouton.addEventListener("click", () => {
  if (sombre()) delete racine.dataset.theme; else racine.dataset.theme = "dark";
  try { localStorage.setItem("slideslim-theme", sombre() ? "dark" : "light"); } catch { /* le choix vaut pour cette visite */ }
  montrerTheme();
});
montrerTheme();

// ---------------------------------------------------------------- La photo posée sur la diapositive
const coin = $("#coin"), loupe = $("#loupe"), repli = $("#repli"), rPhoto = $("#r-photo");
let photo = null, part = 0.3, resultat = null, occupe = false, aRefaire = false, parties = null, touche = false;
const maxPart = () => Math.min(0.92, (9 / 16) * (photo ? photo.iw / photo.ih : 1));

async function ouvrir(blob, ext, titre, texte) {
  const b = await createImageBitmap(blob), k = Math.min(1, 4096 / Math.max(b.width, b.height));
  const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  photo = { octets: new Uint8Array(await blob.arrayBuffer()), ext, iw: b.width, ih: b.height, titre, texte, toile: c };
  b.close(); resultat = null; parties = null;
  scene?.photo(c, photo.iw, photo.ih, titre, texte);
  $("#r-titre").textContent = titre; $("#r-sous").textContent = texte;
  document.querySelectorAll('[data-v="poids"]').forEach((e) => { e.textContent = poids(photo.octets.length); });
  document.querySelectorAll('[data-v="large"]').forEach((e) => { e.textContent = entier.format(photo.iw); });
  coin.setAttribute("aria-valuemax", Math.round(maxPart() * 100));
  const moi = photo;
  peser([{ ...photo, part: 0.3 }]).then((v) => { if (moi === photo) { parties = v; etiqueter(); } });
}
function tailler(n) {
  part = borner(n, 0.1, maxPart());
  const pc = Math.round(part * 100);
  coin.setAttribute("aria-valuenow", pc);
  coin.setAttribute("aria-valuetext", `${pc} % de la largeur de la diapositive`);
  $("#part").textContent = `${pc} %`;
  $("#moins").setAttribute("aria-disabled", part <= 0.1); $("#plus").setAttribute("aria-disabled", part >= maxPart() - 0.001);
  rPhoto.style.width = `${part * 100}%`;
  scene?.regler({ part }); poserReperes(); calculer();
}
// Le moteur tourne en continu pendant le geste : un seul calcul à la fois, toujours le dernier demandé
async function calculer() {
  if (!photo) return;
  if (occupe) { aRefaire = true; return; }
  occupe = true; $("#film").classList.add("calcule");
  do {
    aRefaire = false; const moi = photo;
    try {
      const r = await alleger([{ ...moi, part }], profil);
      if (moi !== photo) { aRefaire = true; continue; }
      if (r.image) {
        const b = await createImageBitmap(r.image), c = document.createElement("canvas");
        c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); r.l = b.width; r.h = b.height; b.close();
        scene?.copie(c);
      } else scene?.copie(null);
      resultat = r;
    } catch (x) { resultat = { erreur: x.message || "photo illisible" }; scene?.copie(null); }
    peindre();
  } while (aRefaire);
  occupe = false; $("#film").classList.remove("calcule");
}

// ---------------------------------------------------------------- Le compteur, sur la bande de film
const surPiles = () => p > 5.4;
function peindre() {
  const objet = $("#objet"), gain = $("#gain"), avant = $("#avant"), apres = $("#apres");
  const dire = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  if (surPiles()) {
    const q = borner((p - 6.12) / 0.8, 0, 1), o = ENSEMBLE.avant + (ENSEMBLE[profil] - ENSEMBLE.avant) * q;
    dire(objet, "Présentation de six photos"); dire(avant, poids(ENSEMBLE.avant)); dire(apres, poids(o));
    dire(gain, q < 1 ? "Mesuré d’avance sur les fichiers d’origine" : `${nf.format(100 * (1 - ENSEMBLE[profil] / ENSEMBLE.avant))} % de moins, mesuré d’avance`);
    return;
  }
  dire(objet, photo?.perso ? "Présentation avec votre photo" : "Présentation d’essai");
  if (!resultat) return;
  if (resultat.erreur) { dire(apres, "—"); dire(gain, `Pas de copie : ${resultat.erreur}`); return; }
  dire(avant, poids(resultat.avant)); dire(apres, poids(resultat.apres));
  dire(gain, resultat.image ? `${Math.floor(100 * (1 - resultat.apres / resultat.avant))} % de moins, photo de ${entier.format(resultat.l)} × ${entier.format(resultat.h)} px`
    : "Photo gardée telle quelle : déjà assez petite, ou tournée par l’appareil");
}
document.querySelectorAll('input[name="profil"]').forEach((r) => r.addEventListener("change", () => {
  profil = r.value; scene?.regler({ profil }); calculer(); peindre(); decrirePile();
  document.querySelectorAll('[data-v="ensemble"]').forEach((e) => { e.textContent = poids(ENSEMBLE[profil]); });
}));

// ---------------------------------------------------------------- Gestes : coin, loupe, boutons, clavier
const saisir = (e) => { touche = true; coin.classList.add("vu"); e.currentTarget.setPointerCapture(e.pointerId); };
coin.addEventListener("pointerdown", (e) => { saisir(e); e.preventDefault(); coin.focus({ preventScroll: true }); });
coin.addEventListener("pointermove", (e) => {
  if (!coin.hasPointerCapture(e.pointerId)) return;
  if (scene) { const q = scene.table(e.clientX, e.clientY); if (q) tailler(Math.max((8 - q.x) / 16, ((q.z + 4.5) / 16) * (photo.iw / photo.ih))); }
  else { const c = repli.getBoundingClientRect(); tailler((c.right - e.clientX) / c.width); }
});
const pas = (d) => { touche = true; tailler(part + d); };
coin.addEventListener("keydown", (e) => {
  const d = { ArrowLeft: 0.02, ArrowUp: 0.02, ArrowRight: -0.02, ArrowDown: -0.02, PageUp: 0.1, PageDown: -0.1, Home: -1, End: 1 }[e.key];
  // Flèche droite ou haut : plus grand, comme tout curseur
  if (d) { e.preventDefault(); pas(e.key === "ArrowRight" ? 0.02 : e.key === "ArrowLeft" ? -0.02 : d); }
});
$("#moins").addEventListener("click", () => pas(-0.05));
$("#plus").addEventListener("click", () => pas(0.05));

const bouger = (x, z) => { scene.regler({ lx: borner(x, -7.6, 7.6), lz: borner(z, -4.1, 4.1) }); };
let ecart = null;
loupe.addEventListener("pointerdown", (e) => { saisir(e); const q = scene.table(e.clientX, e.clientY), s = scene.lire(); ecart = { x: s.lx - q.x, z: s.lz - q.z }; });
loupe.addEventListener("pointermove", (e) => { if (loupe.hasPointerCapture(e.pointerId)) { const q = scene.table(e.clientX, e.clientY); if (q) bouger(q.x + ecart.x, q.z + ecart.z); } });
loupe.addEventListener("keydown", (e) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (d) { e.preventDefault(); const s = scene.lire(); bouger(s.lx + d[0] * 0.25, s.lz + d[1] * 0.25); }
});

// ---------------------------------------------------------------- Votre photo, traitée sur place
async function deposer(f) {
  if (!f) return;
  touche = true;
  if (!/^image\/(jpeg|png)$/.test(f.type)) { $("#gain").textContent = "Le moteur réduit les photos JPEG et PNG. Choisissez-en une autre."; return; }
  if (f.size > 62914560) { $("#gain").textContent = "Photo de plus de 60 Mo : trop lourde pour cet essai."; return; }
  try { await ouvrir(f, f.type === "image/png" ? "png" : "jpg", "Votre photo", "Elle reste dans cet onglet."); } catch { $("#gain").textContent = "Cette photo n’a pas pu être lue."; return; }
  photo.perso = true; rPhoto.src = photo.toile.toDataURL("image/jpeg", 0.8); rPhoto.alt = "Votre photo";
  resultat = null; $("#apres").textContent = "…"; tailler(Math.min(0.3, maxPart())); centrerLoupe();
}
const champ = $("#fichier");
champ.addEventListener("change", () => { deposer(champ.files[0]); champ.value = ""; });
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => { e.preventDefault(); scrollTo({ top: 0 }); deposer(e.dataTransfer.files[0]); });
$("#retour").addEventListener("click", () => { scrollTo({ top: 0, behavior: calme.matches ? "auto" : "smooth" }); champ.focus({ preventScroll: true }); champ.click(); });
function centrerLoupe() {
  if (!scene) return;
  const h = Math.min(9, part * 16 * photo.ih / photo.iw), l = h * photo.iw / photo.ih;
  bouger(8 - l * (photo.perso ? 0.5 : 0.44), -4.5 + h * (photo.perso ? 0.5 : 0.52));
}

// ---------------------------------------------------------------- Repères HTML sur la scène
const COUCHES = {
  photo: ["Photo", "La photo : presque tout le poids du fichier. C’est elle que SlideSlim recalcule."],
  texte: ["Texte", "La diapositive elle-même : titre, texte et position de la photo. Toujours modifiable."],
  disposition: ["Disposition utilisée", "La disposition « Titre et image », utilisée par la diapositive. Elle reste."],
  deux: ["Disposition inutilisée", "La disposition « Deux contenus ». Aucune diapositive ne l’emploie : elle quitte la copie."],
  vide: ["Disposition inutilisée", "La disposition « Vide ». Aucune diapositive ne l’emploie : elle quitte la copie."],
  masque: ["Masque", "Le masque : le fond vert et la place des textes, communs à toute la présentation. Il reste."],
  theme: ["Thème", "Le thème : douze couleurs et une police. Il reste."],
};
const zoneC = $("#reperes-couches"), zoneP = $("#reperes-piles"), fiche = $("#fiche");
const bC = Object.entries(COUCHES).reverse().map(([nom, [titre]]) => {
  const b = document.createElement("button"); b.type = "button"; b.innerHTML = "<span></span> <b></b>"; b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", () => sortir(nom)); zoneC.append(b); return [nom, b];
});
const COURTS = { disposition: "Disposition", deux: "Inutilisée", vide: "Inutilisée" };
function etiqueter() {
  const etroit = racine.clientWidth < 820;
  for (const [nom, b] of bC) {
    b.firstChild.textContent = (etroit && COURTS[nom]) || COUCHES[nom][0];
    if (parties) b.lastChild.textContent = parties[nom] < 1024 ? `${parties[nom]} ${etroit ? "o" : "octets"}` : poids(parties[nom]);
  }
}
etiqueter();
function sortir(nom) {
  const s = scene.lire().sortie === nom ? null : nom;
  scene.regler({ sortie: s }); fiche.textContent = s ? COUCHES[s][1] : "";
  for (const [n, b] of bC) b.setAttribute("aria-pressed", String(n === s));
}
const bP = PHOTOS.map((f, i) => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-pressed", "false"); b.addEventListener("click", () => prendre(i)); zoneP.append(b); return b; });
function prendre(i) { choix = choix === i ? -1 : i; scene.regler({ choix }); bP.forEach((b, j) => b.setAttribute("aria-pressed", String(j === choix))); decrirePile(); }
function decrirePile() {
  const f = PHOTOS[choix];
  $("#detail-pile").textContent = f ? `${f.nom} : de ${entier.format(f.iw)} × ${entier.format(f.ih)} px à ${entier.format(f[profil][1])} × ${entier.format(f[profil][2])} px, de ${poids(f.avant)} à ${poids(f[profil][0])}.` : "Touchez une photo, puis changez de profil.";
}
const situer = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
function poserReperes() {
  const ouvert = p < 0.12;
  coin.hidden = !photo || !ouvert; loupe.hidden = !scene || !ouvert;
  if (!scene) { const c = $("#table").getBoundingClientRect(), r = rPhoto.getBoundingClientRect(); situer(coin, r.left - c.left, r.bottom - c.top); return; }
  if (ouvert) {
    situer(coin, ...scene.coin()); const [x, y, r] = scene.loupe(); loupe.style.width = loupe.style.height = `${r * 2}px`; situer(loupe, x - r, y - r);
  }
  const c = p > 0.85 && p < 2.2, q = p > 5.85 && p < 8.6;
  zoneC.hidden = !c; zoneP.hidden = !q; fiche.hidden = !c || !fiche.textContent;
  if (c) {
    const l = racine.clientWidth, gauche = l > 819 && Math.round(p) === 2;
    let dessus = Infinity;
    // Du bas vers le haut, sans jamais se chevaucher
    scene.reperesCouches(gauche).forEach(([x, y], i) => {
      const b = bC[i][1], w = b.offsetWidth; y = Math.min(y - 13, dessus - 27); dessus = y;
      situer(b, gauche ? Math.max(6, x - 8 - w) : Math.min(x + 8, l - w - 6), y);
    });
  }
  else if (scene.lire().sortie) { scene.regler({ sortie: null }); fiche.textContent = ""; for (const [, b] of bC) b.setAttribute("aria-pressed", "false"); }
  if (q) scene.reperesPiles().forEach(([x, y], i) => {
    const f = PHOTOS[i], t = poids(p > 6.6 ? f[profil][0] : f.avant); if (bP[i].textContent !== t) { bP[i].textContent = t; bP[i].setAttribute("aria-label", `${f.nom}, ${t}`); }
    situer(bP[i], x - bP[i].offsetWidth / 2, y);
  });
  else if (choix >= 0) prendre(choix);
}

// ---------------------------------------------------------------- Le défilement fait avancer la scène
const etapes = [...document.querySelectorAll(".etape")], film = $("#film");
let suite = false, vise = 0, demande = 0, dernier = 0;
const anime = () => racine.classList.contains("anime");
function mesurer() {
  if (!anime()) { vise = 0; return; }
  const h = innerHeight; let n = 0;
  etapes.forEach((e, i) => { const r = e.getBoundingClientRect(), haut = i ? etapes[i - 1].getBoundingClientRect() : null; const c = r.top + r.height / 2 - h / 2, a = haut ? haut.top + haut.height / 2 - h / 2 : -scrollY; if (c <= 0) n = i + 1; else if (a <= 0) n = i + a / (a - c); });
  vise = borner(n, 0, etapes.length);
}
function suivre(t) {
  demande = 0; const dt = dernier ? Math.min(0.05, (t - dernier) / 1000) : 0.016; dernier = t;
  p += (vise - p) * (1 - Math.exp(-dt * 11)); if (Math.abs(vise - p) < 0.0008) p = vise;
  appliquerP(); if (p !== vise) demande = requestAnimationFrame(suivre); else dernier = 0;
}
function appliquerP() {
  scene?.regler({ p });
  const o = borner(1 - p * 3.5, 0, 1), t = $("#titre"); t.style.opacity = o; t.style.visibility = o ? "" : "hidden"; t.style.transform = p ? `translateY(${-p * 60}px)` : "";
  if (film.classList.toggle("suite", p > 0.4) !== suite) { suite = !suite; placeLibre(); } peindre(); if (!scene) poserReperes();
}
// Place réellement libre pour la scène, entre le titre et les commandes
function placeLibre() {
  const t = $("#table").getBoundingClientRect(), n = etapes[2].firstElementChild.nextElementSibling || etapes[2].firstElementChild;
  scene?.regler({ haut: $("#titre").offsetTop + $("#titre").offsetHeight + 34, bas: anime() ? film.offsetHeight + 8 : 16, note: t.height * 0.06 + 74 + n.offsetHeight });
}
const defiler = () => { mesurer(); if (!demande && vise !== p) demande = requestAnimationFrame(suivre); };
addEventListener("scroll", defiler, { passive: true }); addEventListener("resize", () => { etiqueter(); placeLibre(); defiler(); poserReperes(); });

// ---------------------------------------------------------------- Pointeur sur la scène
const canvas = $("#scene"); let prise = null;
canvas.addEventListener("pointerdown", (e) => { if (!e.button) { prise = { x: e.clientX, x0: e.clientX, y0: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
canvas.addEventListener("pointermove", (e) => {
  if (!scene) return;
  if (prise) { if (p > 0.3) scene.tourner((prise.x - e.clientX) * 0.005); prise.x = e.clientX; }
  else if (e.pointerType === "mouse" && !calme.matches) { scene.regler({ ex: e.clientX / innerWidth * 2 - 1, ey: e.clientY / innerHeight * 2 - 1 }); canvas.style.cursor = p > 5.6 ? (scene.pile(e.clientX, e.clientY) >= 0 ? "pointer" : "grab") : p > 0.3 ? "grab" : ""; }
});
canvas.addEventListener("pointerup", (e) => {
  const q = prise; prise = null; if (!q || !scene || Math.hypot(e.clientX - q.x0, e.clientY - q.y0) > 6) return;
  if (p < 0.12) { const m = scene.table(e.clientX, e.clientY); if (m) { touche = true; bouger(m.x, m.z); } }
  else if (p > 0.85 && p < 2.2) { const n = scene.couche(e.clientX, e.clientY); if (n) sortir(n); }
  else if (p > 5.85) { const i = scene.pile(e.clientX, e.clientY); if (i >= 0) prendre(i); }
});
canvas.addEventListener("pointercancel", () => { prise = null; });

// ---------------------------------------------------------------- Comparaison de netteté
const limite = $("#limite"), compare = $("#compare");
const couper = () => { compare.style.setProperty("--x", `${limite.value}%`); limite.setAttribute("aria-valuetext", `${limite.value} % d’original`); };
limite.addEventListener("input", couper); couper();
const glisser = (e) => { if (e.type === "pointerdown" || e.buttons || e.pointerType === "mouse") { const c = $("#z-avant").getBoundingClientRect(); limite.value = borner(((e.clientX - c.left) / c.width) * 100, 0, 100); couper(); } };
compare.addEventListener("pointerdown", glisser); compare.addEventListener("pointermove", glisser);
const AVIS = { standard: "Un peu plus de pixels que l’écran n’en montre, et une compression légère.", fullhd: "Autant de pixels que l’écran peut en montrer. La compression JPEG retire un peu de grain.", maximum: "640 pixels étirés sur 960 : le grain s’adoucit nettement. À garder pour l’envoi par courriel." };
document.querySelectorAll('input[name="zone"]').forEach((r) => r.addEventListener("change", () => {
  $("#z-apres").src = `presentation/photos/zone-${r.value}.webp`; $("#z-nom").textContent = NOMS[r.value];
  $("#z-poids").textContent = poids(PHOTOS.find((f) => f.id === "pas")[r.value][0]); $("#z-avis").textContent = AVIS[r.value];
}));

// ---------------------------------------------------------------- Mise en route
function basculer(oui) {
  racine.classList.toggle("volume", oui);
  if (!oui) { scene = null; racine.classList.remove("anime"); vise = p = 0; appliquerP(); }
}
const webgl2 = () => { try { const g = document.createElement("canvas").getContext("webgl2"); g?.getExtension("WEBGL_lose_context")?.loseContext(); return Boolean(g); } catch { return false; } };
let ancienne = null;
const FIN = () => (racine.clientWidth < 820 ? 0.42 : 0.34);
async function demarrer() {
  if (!webgl2()) basculer(false);
  else try {
    const { creerScene } = await import("./scene.js");
    scene = await creerScene({ canvas, sombre: sombre(), surImage: poserReperes, surPerte: () => { ancienne = scene; basculer(false); }, surRetour: () => { scene = ancienne; racine.classList.add("volume"); if (!calme.matches) racine.classList.add("anime"); defiler(); } });
    if (calme.matches) scene.regler({ entree: 1 });
  } catch (x) { console.warn("Vue 3D indisponible, la vue à plat reste affichée.", x); basculer(false); }
  await ouvrir(await (await fetch(new URL("photos/terre-originale.jpg", import.meta.url))).blob(), "jpg", "Lever de Terre", "Apollo 8, 24 décembre 1968");
  if (scene) racine.classList.add("volume");
  mesurer(); p = vise; appliquerP(); placeLibre(); tailler(0.54); centrerLoupe();
  // Entrée : la photo rétrécit une fois toute seule, le compteur suit
  if (!scene || calme.matches || p > 0.1) { tailler(FIN()); centrerLoupe(); return; }
  const t0 = performance.now() + 900;
  (function jouer(t) {
    if (touche || p > 0.1) return;
    const k = borner((t - t0) / 1300, 0, 1);
    if (k > 0) { tailler(0.54 - (0.54 - FIN()) * (1 - (1 - k) ** 3)); centrerLoupe(); }
    if (k < 1) requestAnimationFrame(jouer); else coin.classList.add("invite");
  })(0);
}
calme.addEventListener("change", () => { racine.classList.toggle("anime", !calme.matches && Boolean(scene)); defiler(); });
if (document.readyState === "complete") demarrer(); else addEventListener("load", demarrer, { once: true });
