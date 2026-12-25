// La table lumineuse : une diapositive, sa photo, une loupe, un film et six piles de tirages.
// `p` est l'avancée du récit (0 = ouverture, puis un cran par étape), pilotée par le défilement.
import * as THREE from "../vendor/three.module.min.js";
import { place } from "./paquet.js";
import { PHOTOS } from "./mesures.js";

const borner = (n, a, b) => Math.min(b, Math.max(a, n));
const rampe = (p, a, b) => { const t = borner((p - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixe = (a, b, t) => a + (b - a) * t;
const FEUILLE = 51200, EPAIS = 0.034; // une feuille = 50 ko
const PILES_X = 62, RAYON = 1.7;
const POLICE = 'Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif';

// Prises de vue : largeur et hauteur à cadrer, cible, hauteur et azimut de la caméra, décalage latéral
const VUES = [
  { l: 18.6, h: 9.9, x: 0, y: 0, z: 0, e: 80, a: 0, d: 0 },
  { l: 27, h: 17.5, x: 0, y: 4.8, z: 0, e: 27, a: -34, d: 0.17 },
  { l: 27, h: 15.5, x: 0, y: 4.8, z: 0, e: 14, a: -58, d: -0.17 },
  { l: 27, h: 21, x: 0, y: 6, z: 0, e: 54, a: -14, d: 0.17 },
  { l: 27, h: 17, x: 0, y: 4.8, z: 0, e: 26, a: 34, d: -0.17 },
  { l: 21, h: 11.5, x: 0, y: 0, z: 0, e: 58, a: 8, d: 0.15 },
  { l: 21, h: 11.5, x: PILES_X, y: 1.7, z: 0, e: 27, a: -24, d: 0.17 },
  { l: 20.5, h: 11, x: PILES_X, y: 0.4, z: 0, e: 44, a: 14, d: -0.17 },
  { l: 19, h: 11.6, x: PILES_X, y: 0, z: 0.3, e: 62, a: 0, d: 0 },
];
const COUCHES = ["theme", "masque", "vide", "deux", "disposition", "texte", "photo"];

export async function creerScene({ canvas, sombre, surImage, surPerte, surRetour }) {
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true });
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
  const finesse = rendu.capabilities.getMaxAnisotropy();
  const texturer = (source) => {
    const t = new THREE.CanvasTexture(source);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = finesse;
    return t;
  };
  const toile = (l, h, dessin) => { const c = document.createElement("canvas"); c.width = l; c.height = h; dessin(c.getContext("2d"), l, h); return c; };
  const plan = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const poser = (materiau, l, h, parent = scene) => { const m = new THREE.Mesh(plan, materiau); m.scale.set(l, 1, h); parent.add(m); return m; };

  // ---------------------------------------------------------------- Lumière et table
  scene.add(new THREE.HemisphereLight(0xffffff, 0xf2f6ee, 2.1));
  const lampe = new THREE.DirectionalLight(0xffffff, 1.7);
  lampe.castShadow = true;
  lampe.shadow.mapSize.set(2048, 2048);
  lampe.shadow.radius = 6;
  lampe.shadow.normalBias = 0.04;
  Object.assign(lampe.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 80 });
  scene.add(lampe, lampe.target);

  const halo = texturer(toile(512, 256, (c, l, h) => {
    c.fillStyle = "#dfe7e2"; c.fillRect(0, 0, l, h);
    for (const x of [l * 0.28, l * 0.72]) {
      const g = c.createRadialGradient(x, h / 2, 0, x, h / 2, h * 0.75);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.fillRect(0, 0, l, h);
    }
  }));
  const table = poser(new THREE.MeshBasicMaterial({ map: halo }), 150, 60);
  table.position.set(PILES_X / 2, -0.02, 0);
  const fond = poser(new THREE.MeshBasicMaterial(), 900, 900);
  fond.position.y = -0.05;
  const ombre = poser(new THREE.ShadowMaterial({ opacity: 0.2 }), 170, 80);
  ombre.position.set(PILES_X / 2, 0, 0);
  ombre.receiveShadow = true;

  // ---------------------------------------------------------------- Les vraies photos
  const images = new Map();
  await Promise.all(PHOTOS.map(async (f) => {
    const i = new Image(); i.src = new URL(`photos/${f.id}.webp`, import.meta.url).href;
    await i.decode(); images.set(f.id, i);
  }));
  const remplir = (c, i, x, y, l, h) => { const k = Math.max(l / i.width, h / i.height); c.drawImage(i, (i.width - l / k) / 2, (i.height - h / k) / 2, l / k, h / k, x, y, l, h); };

  // ---------------------------------------------------------------- Bandes de film
  function film(ordre) {
    const H = 300, pas = 330;
    const t = texturer(toile(pas * ordre.length, H, (c, l) => {
      c.fillStyle = "#17191a"; c.fillRect(0, 0, l, H);
      c.fillStyle = "#f3f7f4";
      for (let x = 8; x < l; x += 27.5) for (const y of [13, H - 31]) { c.beginPath(); c.roundRect(x, y, 14, 18, 3); c.fill(); }
      ordre.forEach((id, i) => {
        remplir(c, images.get(id), i * pas + 12, 48, pas - 24, H - 96);
        c.fillStyle = "#f0a63c"; c.font = `600 13px ${POLICE}`;
        c.fillText(`${i + 1}`, i * pas + 14, 45); c.fillText(`▸ ${i + 1}A`, i * pas + pas / 2, 45);
      });
    }));
    const m = poser(new THREE.MeshLambertMaterial({ map: t }), 4 * (pas * ordre.length) / H, 4);
    m.castShadow = true;
    return m;
  }
  const ids = ["pas", "saturne", "bille", "isabel", "hubble", "terre"];
  const bandes = [
    [film(ids), -15, 0.05, 11, 80], [film([...ids].reverse()), 15.2, 0.05, 12, 98], [film([...ids, ...ids.slice(0, 3)]), 31, 0.02, 1.5, 4],
  ];
  for (const [m, x, y, z, angle] of bandes) { m.position.set(x, y, z); m.rotation.y = THREE.MathUtils.degToRad(angle); }

  // ---------------------------------------------------------------- Les couches de la diapositive
  const VERT = "#1c5b43", L = 2048, H = 1152;
  const feuille = (dessin) => toile(L, H, dessin);
  const cadre = (c, titre, zones) => {
    c.fillStyle = "rgba(240,250,243,.8)"; c.fillRect(0, 0, L, H);
    c.strokeStyle = "#247958"; c.lineWidth = 8; c.strokeRect(4, 4, L - 8, H - 8);
    c.lineWidth = 5; c.setLineDash([26, 18]);
    for (const z of zones) c.strokeRect(...z);
    c.fillStyle = VERT; c.font = `600 60px ${POLICE}`; c.fillText(titre, 80, H - 70);
  };
  const TITRE = [77, 185, 870, 252], CORPS = [77, 470, 870, 370], DROITE = [1050, 470, 870, 370];
  const dessins = {
    theme: feuille((c) => {
      c.fillStyle = "#fff"; c.fillRect(0, 0, L, H);
      ["#151918", "#1c5b43", "#247958", "#c5f277", "#e2452f", "#ffbe3c", "#3a88ac", "#737b70"].forEach((v, i) => { c.fillStyle = v; c.fillRect(80 + i * 236, 80, 216, 760); });
      c.fillStyle = "#151918"; c.font = `600 60px ${POLICE}`; c.fillText("Thème : couleurs et polices", 80, H - 70);
    }),
    masque: feuille((c) => { c.fillStyle = VERT; c.fillRect(0, 0, L, H); }),
    vide: feuille((c) => cadre(c, "Vide", [])),
    deux: feuille((c) => cadre(c, "Deux contenus", [TITRE, CORPS, DROITE])),
    disposition: feuille((c) => cadre(c, "Titre et image", [TITRE, CORPS])),
    texte: feuille(() => {}),
  };
  const couches = COUCHES.map((nom, i) => {
    const plein = nom === "theme" || nom === "masque" || nom === "photo";
    const m = poser(new THREE.MeshBasicMaterial({ map: dessins[nom] ? texturer(dessins[nom]) : null, transparent: true, depthWrite: plein, side: THREE.DoubleSide }), 16, 9);
    m.renderOrder = i; m.castShadow = plein; m.userData = { nom, sortie: 0 };
    return m;
  });
  const [, , vide, deux, , texte, photo] = couches;
  // Support vert du calque de texte : le blanc reste lisible une fois la diapositive ouverte
  const support = poser(new THREE.MeshBasicMaterial({ color: VERT, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 1, 1, texte);
  support.position.y = -0.01; support.renderOrder = 4.5;
  // Liseré de la photo : on voit ses bords même sur un ciel noir
  const lisere = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: 0xc5f277 }));
  lisere.position.y = 0.01; lisere.renderOrder = 8; photo.add(lisere);
  // L'écran Full HD, repère de taille quand la photo se déplie
  const ecran = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(16, 9).rotateX(-Math.PI / 2)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true }));
  ecran.renderOrder = 9; scene.add(ecran);

  // Diapositive complète à plat, pour ce que la loupe voit autour de la photo
  const plat = toile(L, H, () => {}), platTexture = texturer(plat);
  function ecrire(titre, sous) {
    const c = dessins.texte.getContext("2d");
    c.clearRect(0, 0, L, H); c.fillStyle = "#fff"; c.textBaseline = "top";
    let taille = 118; const mots = titre.split(" ");
    const couper = () => { c.font = `700 ${taille}px ${POLICE}`; const lignes = [""]; for (const m of mots) { const essai = (lignes.at(-1) + " " + m).trim(); if (c.measureText(essai).width > 860 && lignes.at(-1)) lignes.push(m); else lignes[lignes.length - 1] = essai; } return lignes; };
    let lignes = couper(); while (lignes.length > 2 && taille > 50) { taille -= 8; lignes = couper(); }
    lignes.forEach((l, i) => c.fillText(l, 96, 185 + i * taille * 1.05));
    c.font = `400 52px ${POLICE}`; sous.split("\n").forEach((l, i) => c.fillText(l, 96, 490 + i * 72));
    texte.material.map.needsUpdate = true;
    const q = plat.getContext("2d"); q.fillStyle = VERT; q.fillRect(0, 0, L, H); q.drawImage(dessins.texte, 0, 0); platTexture.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Loupe
  const loupe = new THREE.Group(); scene.add(loupe);
  const bague = new THREE.Mesh(new THREE.LatheGeometry([[RAYON, 0.62], [RAYON + 0.1, 0.7], [RAYON + 0.24, 0.66], [RAYON + 0.28, 0.3], [RAYON + 0.16, 0.02], [RAYON, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 72), new THREE.MeshStandardMaterial({ color: 0x1b1e1f, roughness: 0.38, metalness: 0.35, side: THREE.DoubleSide }));
  bague.castShadow = true;
  const verre = new THREE.ShaderMaterial({
    uniforms: { a: { value: null }, b: { value: null }, s: { value: platTexture }, c: { value: new THREE.Vector2() }, o: { value: new THREE.Vector2() }, t: { value: new THREE.Vector2(1, 1) }, g: { value: 5 }, r: { value: RAYON }, bord: { value: new THREE.Color() } },
    vertexShader: "varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    // Moitié gauche : la photo d'origine. Moitié droite : celle de la copie, sortie du moteur.
    fragmentShader: `varying vec2 v;uniform sampler2D a,b,s;uniform vec2 c,o,t;uniform float g,r;uniform vec3 bord;
      void main(){float d=length(v);if(d>1.)discard;vec2 m=c+vec2(v.x,-v.y)*(.86+.14*d*d)*r/g;vec2 q=(m-o)/t+.5;vec2 w=m/vec2(16.,9.)+.5;vec3 k=bord;
      vec4 ca=texture2D(a,vec2(q.x,1.-q.y)),cb=texture2D(b,vec2(q.x,1.-q.y)),cs=texture2D(s,vec2(w.x,1.-w.y));
      if(all(greaterThan(w,vec2(0.)))&&all(lessThan(w,vec2(1.))))k=cs.rgb;
      if(all(greaterThan(q,vec2(0.)))&&all(lessThan(q,vec2(1.))))k=v.x<0.?ca.rgb:cb.rgb;
      k=mix(k,vec3(.56,.89,.18),step(abs(v.x),.008));k*=1.-.45*smoothstep(.86,1.,d);k+=.16*smoothstep(.5,0.,length(v-vec2(-.45,.6)));
      gl_FragColor=vec4(k,1.);
      #include <colorspace_fragment>
      }`,
  });
  const lentille = new THREE.Mesh(new THREE.CircleGeometry(RAYON, 72).rotateX(-Math.PI / 2), verre);
  lentille.position.y = 0.6; loupe.add(bague, lentille);

  // ---------------------------------------------------------------- Six piles : une feuille = 50 ko
  const piles = PHOTOS.map((f, i) => {
    const k = 4.3 / Math.max(f.iw, f.ih), l = f.iw * k, h = f.ih * k;
    const x = PILES_X + ((i % 3) - 1) * 6.1, z = (i < 3 ? -1 : 1) * 2.9;
    const nb = Math.ceil(f.avant / FEUILLE);
    const tirage = new THREE.Mesh(new THREE.BoxGeometry(l, 0.03, h), [1, 1, 0, 1, 1, 1].map((blanc) => new THREE.MeshLambertMaterial(blanc ? { color: 0xffffff } : { map: texturer(images.get(f.id)) })));
    tirage.castShadow = tirage.receiveShadow = true; scene.add(tirage);
    return { f, x, z, l, h, nb, na: Math.ceil(f.fullhd[0] / FEUILLE), tirage, leve: 0, haut: 0 };
  });
  const total = piles.reduce((s, q) => s + q.nb, 0);
  const papier = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), total);
  papier.castShadow = papier.receiveShadow = true; papier.frustumCulled = false; scene.add(papier);
  const alea = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) - 0.5; };
  const objet = new THREE.Object3D(), teinte = new THREE.Color();
  for (let i = 0; i < total; i++) papier.setColorAt(i, teinte.setHSL(0.24, 0.12, 0.86 + alea(i) * 0.16));
  let pilesCle = "";
  function empiler(q) {
    const cle = q.toFixed(4) + piles.map((s) => s.na.toFixed(3) + s.leve.toFixed(3)).join();
    if (cle === pilesCle) return; pilesCle = cle;
    let n = 0;
    piles.forEach((s, j) => {
      const chute = borner(q / 0.72, 0, 1), sens = j % 3 === 0 ? -1 : j % 3 === 2 ? 1 : j < 3 ? -0.4 : 0.4;
      for (let i = 0; i < s.nb; i++, n++) {
        const depart = i < s.na ? 2 : ((s.nb - 1 - i) / Math.max(1, s.nb - s.na)) * 0.72;
        const o = borner((q - depart) / 0.28, 0, 1), r = alea(n + 7);
        objet.position.set(s.x + r * 0.09 + sens * o * o * 15, (i + 0.5) * EPAIS + Math.sin(o * Math.PI * 0.8) * (3 + r * 2), s.z + alea(n + 31) * 0.09 + (j < 3 ? -1 : 1) * o * o * (4 + r * 8));
        objet.rotation.set(o * r * 5, alea(n + 3) * 0.05 + o * r * 6, o * alea(n + 11) * 5);
        const e = o >= 1 ? 0 : 1 - o * 0.55;
        objet.scale.set(s.l * e, EPAIS * 0.9 * e, s.h * e); objet.updateMatrix(); papier.setMatrixAt(n, objet.matrix);
      }
      s.haut = mixe(s.nb, s.na, chute) * EPAIS;
      s.tirage.position.set(s.x, s.haut + 0.02 + s.leve * 1.5, s.z + s.leve * 0.5);
      s.tirage.rotation.x = s.leve * 0.5;
    });
    papier.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- État
  const e = { p: 0, part: 0.3, iw: 1, ih: 1, choix: -1, sortie: null, tourne: 0, tourneVise: 0, sx: 0, sy: 0, ex: 0, ey: 0, lx: 0, lz: 0, entree: 0, mobile: false, haut: 170, bas: 110, note: 260 };
  const place3 = () => { const t = place(e.iw, e.ih, e.part), l = t.l * 16, h = t.h * 9; return { l, h, x: 8 - l / 2, z: -4.5 + h / 2 }; };
  const jeter = (m) => m?.dispose();
  let origine = null, copie = null, faux = true;
  function appliquerPhoto() {
    const t = e.p > 3.55 || !origine ? copie || origine : origine;
    if (photo.material.map !== t) { photo.material.map = t; photo.material.needsUpdate = true; }
    verre.uniforms.a.value = origine; verre.uniforms.b.value = copie || origine;
  }

  // Ce qui dépend de l'avancée
  function disposer(dt) {
    const p = e.p, k = 1 - Math.exp(-dt * 9);
    const ouvre = rampe(p, 0.2, 1) * (1 - rampe(p, 4.2, 4.85)), grand = rampe(p, 2.15, 2.85) * (1 - rampe(p, 3.2, 3.75)), depart = rampe(p, 3.35, 3.95);
    let bouge = false;
    couches.forEach((m, i) => {
      const vise = e.sortie === m.userData.nom && ouvre > 0.5 ? 1 : 0;
      m.userData.sortie += (vise - m.userData.sortie) * k; if (Math.abs(vise - m.userData.sortie) > 0.002) bouge = true;
      m.position.set(m.userData.sortie * 4.5, 0.03 + i * (0.012 + ouvre * 1.62), 0);
    });
    couches[0].material.opacity = couches[4].material.opacity = Math.min(1, ouvre * 2.5);
    for (const [m, s] of [[vide, -1], [deux, 1]]) {
      m.material.opacity = Math.min(1, ouvre * 2.5) * (1 - rampe(depart, 0.6, 1));
      m.position.x += s * depart * 26; m.rotation.y = s * depart * -0.3; m.visible = m.material.opacity > 0.01;
    }
    couches[0].visible = couches[4].visible = support.visible = ouvre > 0.01;
    support.material.opacity = ouvre * 0.82;
    const s = place3(), G = (e.iw / 1920) * 16, J = (e.ih / 1920) * 16;
    photo.scale.set(mixe(s.l, G, grand), 1, mixe(s.h, J, grand));
    photo.position.x += mixe(s.x, 0, grand); photo.position.z += mixe(s.z, 0, grand); photo.position.y += grand * 0.8;
    ecran.position.copy(photo.position); ecran.position.y += 0.05; ecran.position.x = 0; ecran.position.z = 0;
    ecran.material.opacity = grand; ecran.visible = grand > 0.01;

    const part = rampe(p, 0.02, 0.4);
    const gros = e.mobile ? 0.86 : 1; loupe.scale.setScalar(gros); verre.uniforms.r.value = RAYON * gros;
    loupe.visible = part < 1;
    loupe.position.set(e.lx + part * 20, 0.05 + part * 9, e.lz - part * 4);
    verre.uniforms.c.value.set(e.lx, e.lz); verre.uniforms.o.value.set(s.x, s.z); verre.uniforms.t.value.set(s.l, s.h);
    appliquerPhoto();

    piles.forEach((q, i) => {
      const but = Math.ceil(q.f[e.profil || "fullhd"][0] / FEUILLE), haut = e.choix === i && p > 5.6 ? 1 : 0;
      q.na += (but - q.na) * k; q.leve += (haut - q.leve) * k;
      if (Math.abs(but - q.na) > 0.01 || Math.abs(haut - q.leve) > 0.002) bouge = true; else { q.na = but; q.leve = haut; }
    });
    const loin = p > 4.6;
    papier.visible = loin; for (const q of piles) q.tirage.visible = loin;
    if (loin) empiler(rampe(p, 6.12, 6.95) * 0.999 + (p >= 6.95 ? 0.001 : 0));
    lampe.target.position.set(p > 5.2 ? PILES_X : 0, 0, 0); lampe.position.set(lampe.target.position.x - 9, 26, 7);
    return bouge;
  }

  function cadrer(dt) {
    const i = Math.min(VUES.length - 2, Math.floor(e.p)), t = rampe(e.p - i, 0.08, 0.92), a = VUES[i], b = VUES[i + 1];
    const v = Object.fromEntries(Object.keys(a).map((n) => [n, mixe(a[n], b[n], t)]));
    const k = 1 - Math.exp(-dt * 7);
    e.tourne += (e.tourneVise - e.tourne) * k; e.sx += (e.ex - e.sx) * k; e.sy += (e.ey - e.sy) * k;
    const tan = Math.tan((camera.fov * Math.PI) / 360), aspect = camera.aspect, l = canvas.clientWidth, h = canvas.clientHeight;
    // On cadre dans la place laissée entre le titre (ou la note, sur mobile) et les commandes
    const o = rampe(e.p, 0.15, 0.9), haut = mixe(mixe(e.haut, e.mobile ? e.note : 70, o), e.mobile ? e.note - 30 : 200, rampe(e.p, 7.1, 7.9)), libre = Math.max(120, h - e.bas - haut);
    const d = Math.max(v.h / 2 / tan * (h / libre), v.l / 2 / (tan * aspect) * (e.mobile ? 0.94 : 1)) + (1 - e.entree) * 26;
    const az = THREE.MathUtils.degToRad(v.a) + e.tourne + e.sx * 0.07, el = borner(THREE.MathUtils.degToRad(v.e) - e.sy * 0.05, 0.12, 1.45);
    camera.position.set(v.x + Math.sin(az) * Math.cos(el) * d, v.y + Math.sin(el) * d, v.z + Math.cos(az) * Math.cos(el) * d);
    camera.lookAt(v.x, v.y, v.z);
    camera.setViewOffset(l, h, e.mobile ? 0 : -v.d * l, -(haut + libre / 2 - h / 2), l, h);
    camera.updateMatrixWorld();
    return Math.abs(e.tourneVise - e.tourne) + Math.abs(e.ex - e.sx) + Math.abs(e.ey - e.sy) > 0.002;
  }

  // ---------------------------------------------------------------- Boucle, à l'arrêt quand rien ne bouge
  let demande = 0, avant = 0, vu = true, perdu = false;
  const V = new THREE.Vector3();
  const ecranDe = (x, y, z) => { V.set(x, y, z).project(camera); return [(V.x + 1) / 2 * canvas.clientWidth, (1 - V.y) / 2 * canvas.clientHeight]; };
  function image(t) {
    demande = 0; if (!vu || document.hidden || perdu) { avant = 0; return; }
    const dt = avant ? Math.min(0.05, (t - avant) / 1000) : 0.016; avant = t;
    let bouge = disposer(dt);
    if (faux && e.entree < 1) { e.entree = Math.min(1, e.entree + (1.02 - e.entree) * (1 - Math.exp(-dt * 4))); if (e.entree > 0.999) e.entree = 1; bouge = true; }
    bouge = cadrer(dt) || bouge;
    rendu.render(scene, camera);
    surImage();
    if (bouge) reveiller(); else avant = 0;
  }
  function reveiller() { if (!demande && !perdu) demande = requestAnimationFrame(image); }
  function taille() {
    const l = canvas.clientWidth, h = canvas.clientHeight; if (!l || !h) return;
    e.mobile = l < 820; rendu.setPixelRatio(Math.min(2, devicePixelRatio || 1)); rendu.setSize(l, h, false);
    camera.aspect = l / h; reveiller();
  }
  new ResizeObserver(taille).observe(canvas);
  new IntersectionObserver(([x]) => { vu = x.isIntersecting; if (vu) reveiller(); }).observe(canvas);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reveiller(); });
  canvas.addEventListener("webglcontextlost", (x) => { x.preventDefault(); perdu = true; surPerte(); });
  canvas.addEventListener("webglcontextrestored", () => { perdu = false; surRetour(); reveiller(); });

  const rayon = new THREE.Raycaster(), souris = new THREE.Vector2();
  const viser = (x, y) => { const c = canvas.getBoundingClientRect(); rayon.setFromCamera(souris.set((x - c.left) / c.width * 2 - 1, 1 - (y - c.top) / c.height * 2), camera); };
  const sol = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const api = {
    /** Remplace la photo : canevas de l'original, dimensions, textes de la diapositive. */
    photo(source, iw, ih, titre, sous) { jeter(origine); jeter(copie); copie = null; origine = texturer(source); e.iw = iw; e.ih = ih; ecrire(titre, sous); reveiller(); },
    copie(source) { const vieille = copie; copie = source ? texturer(source) : null; appliquerPhoto(); jeter(vieille); reveiller(); },
    regler(o) { Object.assign(e, o); reveiller(); },
    lire: () => e,
    tourner(d) { e.tourneVise = borner(e.tourneVise + d, -0.9, 0.9); reveiller(); },
    theme(noir) {
      scene.background = new THREE.Color(noir ? 0x202628 : 0xdfe7e2);
      table.material.color.set(noir ? 0x2c3335 : 0xffffff); fond.material.color.set(noir ? 0x202628 : 0xdfe7e2);
      ombre.material.opacity = noir ? 0.5 : 0.2; verre.uniforms.bord.value.set(noir ? 0x2c3335 : 0xf4f8f5); reveiller();
    },
    /** Point de la table sous le pointeur. */
    table(x, y) { viser(x, y); const q = rayon.ray.intersectPlane(sol, V); return q ? { x: q.x, z: q.z } : null; },
    /** Pile touchée, ou -1. */
    pile(x, y) { viser(x, y); const t = rayon.intersectObjects([papier, ...piles.map((q) => q.tirage)], false)[0]; if (!t) return -1; return piles.reduce((m, q, i) => (Math.hypot(q.x - t.point.x, q.z - t.point.z) < Math.hypot(piles[m].x - t.point.x, piles[m].z - t.point.z) ? i : m), 0); },
    couche(x, y) { viser(x, y); const t = rayon.intersectObjects(couches.filter((m) => m.visible), false)[0]; return t ? t.object.userData.nom : null; },
    /** Positions à l'écran des repères HTML. */
    coin() { const s = place3(); return ecranDe(s.x - s.l / 2, 0.1, s.z + s.h / 2); },
    loupe() { const c = ecranDe(e.lx, 0.6, e.lz), b = ecranDe(e.lx + RAYON * (e.mobile ? 0.86 : 1), 0.6, e.lz); return [c[0], c[1], Math.hypot(b[0] - c[0], b[1] - c[1])]; },
    reperesCouches(gauche) {
      return couches.map((m) => [[8, 4.5], [-8, 4.5], [8, -4.5], [-8, -4.5]].map(([x, z]) => (m === photo ? ecranDe(m.position.x + x / 16 * m.scale.x, m.position.y, m.position.z + z / 9 * m.scale.z) : ecranDe(m.position.x + x, m.position.y, z)))
        .reduce((a, b) => ((gauche ? b[0] < a[0] : b[0] > a[0]) ? b : a)));
    },
    reperesPiles: () => piles.map((q) => ecranDe(q.x, 0, q.z + q.h / 2 + 0.25)),
    reveiller,
  };
  api.theme(sombre); taille();
  return api;
}
