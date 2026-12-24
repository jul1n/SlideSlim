// Interface : thème, curseur d'allègement, vue 2D de repli, calculateur, chargement différé de la 3D.
(function () {
  "use strict";
  const M = window.SlideSlimModele;
  const $ = (s) => document.querySelector(s);
  const nombre = new Intl.NumberFormat("fr-FR");
  const pourcent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });
  const racine = document.documentElement;
  const mouvementReduit = window.matchMedia("(prefers-reduced-motion: reduce)");
  document.querySelectorAll("[data-js]").forEach((e) => { e.hidden = false; });

  // ---------------------------------------------------------------- Thème : clair par défaut, choix retenu
  let scene = null;
  const boutonTheme = $("#theme");
  const estSombre = () => racine.dataset.theme === "dark";
  function montrerTheme() {
    boutonTheme.textContent = estSombre() ? "Thème clair" : "Thème sombre";
    $('meta[name="theme-color"]').content = estSombre() ? "#151918" : "#f4f3ec";
    if (scene) scene.theme(estSombre());
  }
  boutonTheme.addEventListener("click", () => {
    if (estSombre()) delete racine.dataset.theme; else racine.dataset.theme = "dark";
    try { localStorage.setItem("slideslim-theme", estSombre() ? "dark" : "light"); } catch { /* stockage refusé : le choix vaut pour cette visite */ }
    montrerTheme();
  });
  montrerTheme();

  // ---------------------------------------------------------------- Curseur d'allègement
  const curseur = $("#allegement"), moins = $("#moins"), plus = $("#plus");
  const plan = $("#plan"), volume = $("#volume"), commandesVue = $("#commandes-vue");
  let enVolume = false;

  function commentaire(n) {
    if (n === 0) return "Les deux photos ont autant de cubes, même la petite, qui n’en a pas besoin.";
    if (n <= 5) return "La petite photo s’allège d’abord : elle occupe moins de place.";
    if (n < M.NIVEAU_MAX) return "Les deux photos s’allègent. Le titre et le texte n’ont pas bougé.";
    return "Les photos perdent des détails. Le texte reste net.";
  }

  // Vue 2D : visible tout de suite, et gardée si la 3D n'est pas possible
  function dessinerPlan() {
    const l = plan.clientWidth, h = plan.clientHeight;
    if (!l || !h) return;
    const d = Math.min(2, window.devicePixelRatio || 1), ctx = plan.getContext("2d");
    plan.width = Math.round(l * d); plan.height = Math.round(h * d);
    const e = Math.min((plan.width * 0.9) / 16, (plan.height * 0.86) / 9);
    ctx.translate((plan.width - 16 * e) / 2, (plan.height - 9 * e) / 2);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 16 * e, 9 * e);
    M.PHOTOS.forEach((photo, k) => {
      const g = M.grille(photo, Number(curseur.value)), c = M.reduire(k, g.nx, g.ny);
      const pl = photo.l / g.nx, ph = photo.h / g.ny, x0 = photo.x - photo.l / 2 + 8, y0 = 4.5 - photo.y - photo.h / 2;
      for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
        const o = (j * g.nx + i) * 3;
        ctx.fillStyle = `rgb(${c[o] | 0},${c[o + 1] | 0},${c[o + 2] | 0})`;
        ctx.fillRect((x0 + i * pl) * e, (y0 + j * ph) * e, pl * e * 0.95, ph * e * 0.95);
      }
    });
    M.dessinerTexte(ctx, e);
  }

  function appliquer() {
    const n = Number(curseur.value);
    curseur.style.setProperty("--p", `${(n / M.NIVEAU_MAX) * 100}%`);
    curseur.setAttribute("aria-valuetext", n === 0 ? "aucun" : `${n} sur ${M.NIVEAU_MAX}`);
    $("#compte").textContent = `${nombre.format(M.compter(n))} cubes sur ${nombre.format(M.TOTAL)}`;
    $("#commentaire").textContent = commentaire(n);
    // aria-disabled et non disabled : le bouton garde le focus en bout de course
    moins.setAttribute("aria-disabled", String(n === 0));
    plus.setAttribute("aria-disabled", String(n === M.NIVEAU_MAX));
    if (scene) scene.niveau(n);
    if (!enVolume) dessinerPlan();
  }
  const pas = (d) => { curseur.value = String(Number(curseur.value) + d); appliquer(); };
  curseur.addEventListener("input", appliquer);
  moins.addEventListener("click", () => pas(-1));
  plus.addEventListener("click", () => pas(1));
  $("#gauche").addEventListener("click", () => scene && scene.tourner(-0.25));
  $("#droite").addEventListener("click", () => scene && scene.tourner(0.25));
  $("#recentrer").addEventListener("click", () => scene && scene.recentrer());

  $("#secours").setAttribute("hidden", "");
  plan.hidden = false;
  appliquer();
  new ResizeObserver(() => { if (!enVolume) dessinerPlan(); }).observe(plan);

  // ---------------------------------------------------------------- 3D : après le texte, si WebGL 2 existe
  function basculer(oui) {
    enVolume = oui;
    volume.classList.toggle("pret", oui);
    plan.classList.toggle("efface", oui);
    commandesVue.hidden = !oui;
    if (!oui) dessinerPlan();
  }
  function webgl2() {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      if (!gl) return false;
      const fin = gl.getExtension("WEBGL_lose_context");
      if (fin) fin.loseContext();
      return true;
    } catch { return false; }
  }
  async function chargerScene() {
    if (!webgl2()) return;
    try {
      const { creerScene } = await import("./scene.js");
      volume.hidden = false;
      scene = creerScene({
        canvas: volume, modele: M, reduit: mouvementReduit.matches, sombre: estSombre(),
        surPerte: () => basculer(false), surRetour: () => basculer(true),
      });
      basculer(true);
      // La diapositive apparaît entière, puis les cubes en trop tombent une fois
      if (mouvementReduit.matches) scene.niveau(Number(curseur.value));
      else setTimeout(() => scene.niveau(Number(curseur.value)), 700);
    } catch (erreur) {
      volume.hidden = true;
      scene = null;
      basculer(false);
      console.warn("Vue 3D indisponible, la vue à plat reste affichée.", erreur);
    }
  }
  mouvementReduit.addEventListener("change", () => scene && scene.reduit(mouvementReduit.matches));
  const plusTard = () => (window.requestIdleCallback ? requestIdleCallback(chargerScene, { timeout: 1500 }) : setTimeout(chargerScene, 200));
  if (document.readyState === "complete") plusTard(); else window.addEventListener("load", plusTard, { once: true });

  // ---------------------------------------------------------------- Calculateur de pixels
  // Pourcentage arrondi vers le bas : jamais « 100 % des pixels en moins »
  const formulaire = $("#calcul"), largeur = $("#largeur"), photo = $("#photo"), poignee = $("#poignee"), mini = $("#mini");
  function calculer() {
    const [iw, ih] = formulaire.elements.source.value.split("x").map(Number);
    const profil = formulaire.elements.profil.value, part = Number(largeur.value) / 100;
    const r = M.calculer(iw, ih, part, profil);
    const visee = `${nombre.format(r.l)} × ${nombre.format(r.h)}`;
    photo.style.width = `${part * 100}%`;
    photo.style.aspectRatio = `${iw} / ${ih}`;
    largeur.style.setProperty("--p", `${((part * 100 - 10) / 60) * 100}%`);
    largeur.setAttribute("aria-valuetext", `${largeur.value} % de la largeur de la diapositive`);
    $("#part").textContent = `${largeur.value} %`;
    $("#origine").textContent = `${nombre.format(iw)} × ${nombre.format(ih)}`;
    $("#utile").textContent = visee;
    $("#retire").textContent = r.rapport === 1
      ? "L’image est déjà assez petite : ses dimensions ne changent pas, elle n’est jamais agrandie."
      : `${pourcent.format(Math.floor(r.retire * 1000) / 1000)} des pixels en moins, à la même place sur la diapositive.`;
    $("#avant").style.aspectRatio = `${iw} / ${ih}`;
    $("#apres").style.width = $("#apres").style.height = `${r.rapport * 100}%`;
  }
  formulaire.addEventListener("input", calculer);
  formulaire.addEventListener("submit", (e) => e.preventDefault());

  // Tirer le coin de la photo : raccourci du curseur de largeur, qui sert aussi au clavier
  poignee.addEventListener("pointerdown", (e) => { e.preventDefault(); poignee.setPointerCapture(e.pointerId); });
  poignee.addEventListener("pointermove", (e) => {
    if (!poignee.hasPointerCapture(e.pointerId)) return;
    const c = mini.getBoundingClientRect(), g = photo.getBoundingClientRect().left;
    largeur.value = String(Math.round(((e.clientX - g) / c.width) * 100));
    calculer();
  });
  calculer();
})();
