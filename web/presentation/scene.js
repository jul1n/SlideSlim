// Scène 3D : une diapositive debout, dont les photos sont faites de petits cubes.
import * as THREE from "../vendor/three.module.min.js";

const VUE = { lacet: 0.36, tangage: 0.2 };
const borner = (n, a, b) => Math.min(b, Math.max(a, n));

export function creerScene({ canvas, modele, reduit, sombre, surPerte, surRetour }) {
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  rendu.shadowMap.enabled = true;
  rendu.shadowMap.type = THREE.PCFShadowMap;
  rendu.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 120);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xdfe6d2, 1.7));
  const soleil = new THREE.DirectionalLight(0xffffff, 2);
  soleil.position.set(-7, 12, 16);
  soleil.castShadow = true;
  soleil.shadow.mapSize.set(2048, 2048);
  soleil.shadow.normalBias = 0.03;
  Object.assign(soleil.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 45 });
  scene.add(soleil);

  // La diapositive : une plaque aux coins arrondis, face avant en z = 0
  const forme = new THREE.Shape(), R = 0.35;
  forme.moveTo(-8 + R, -4.5);
  forme.lineTo(8 - R, -4.5); forme.quadraticCurveTo(8, -4.5, 8, -4.5 + R);
  forme.lineTo(8, 4.5 - R); forme.quadraticCurveTo(8, 4.5, 8 - R, 4.5);
  forme.lineTo(-8 + R, 4.5); forme.quadraticCurveTo(-8, 4.5, -8, 4.5 - R);
  forme.lineTo(-8, -4.5 + R); forme.quadraticCurveTo(-8, -4.5, -8 + R, -4.5);
  const plaque = new THREE.Mesh(new THREE.ExtrudeGeometry(forme, { depth: 0.4, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  plaque.position.z = -0.4;
  plaque.castShadow = plaque.receiveShadow = true;
  scene.add(plaque);

  // Le texte, net à tous les niveaux
  const toile = document.createElement("canvas");
  toile.width = 2048; toile.height = 1152;
  modele.dessinerTexte(toile.getContext("2d"), 128);
  const texture = new THREE.CanvasTexture(toile);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = rendu.capabilities.getMaxAnisotropy();
  const texte = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  texte.position.z = 0.012;
  scene.add(texte);

  const sol = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.ShadowMaterial({ color: 0x151918, opacity: 0.2 }));
  sol.rotation.x = -Math.PI / 2;
  sol.position.y = modele.SOL;
  sol.receiveShadow = true;
  scene.add(sol);

  // Les cubes
  const cubes = modele.creerCubes();
  const maille = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), modele.TOTAL);
  maille.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  maille.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(modele.TOTAL * 3), 3).setUsage(THREE.DynamicDrawUsage);
  maille.castShadow = true;
  maille.frustumCulled = false;
  scene.add(maille);

  const objet = new THREE.Object3D(), couleur = new THREE.Color(), etat = new Float32Array(8);
  function placer() {
    for (let i = 0; i < modele.TOTAL; i++) {
      cubes.lire(i, etat);
      objet.position.set(etat[0], etat[1], etat[2]);
      objet.scale.set(etat[3], etat[4], etat[5]);
      objet.rotation.set(etat[6], etat[7], 0);
      objet.updateMatrix();
      objet.matrix.toArray(maille.instanceMatrix.array, i * 16);
      couleur.setRGB(cubes.r[i] / 255, cubes.v[i] / 255, cubes.b[i] / 255, THREE.SRGBColorSpace).toArray(maille.instanceColor.array, i * 3);
    }
    maille.instanceMatrix.needsUpdate = maille.instanceColor.needsUpdate = true;
    rendu.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- Vue
  const vise = { ...VUE }, vue = { ...VUE }, survol = { x: 0, y: 0 };
  function cadrer(immediat, dt) {
    const k = immediat ? 1 : 1 - Math.exp(-dt * 9);
    const a = borner(vise.lacet + survol.x, -0.9, 0.9), b = borner(vise.tangage + survol.y, 0.04, 0.6);
    vue.lacet += (a - vue.lacet) * k;
    vue.tangage += (b - vue.tangage) * k;
    const bouge = Math.abs(a - vue.lacet) + Math.abs(b - vue.tangage) > 0.0008;
    const t = Math.tan((camera.fov * Math.PI) / 360);
    const d = Math.max(9 / (t * camera.aspect), 5.7 / t) + 2.5;
    camera.position.set(Math.sin(vue.lacet) * Math.cos(vue.tangage) * d, -0.95 + Math.sin(vue.tangage) * d, 0.6 + Math.cos(vue.lacet) * Math.cos(vue.tangage) * d);
    camera.lookAt(0, -0.95, 0.6);
    return bouge;
  }

  // ---------------------------------------------------------------- Boucle : elle s'arrête dès que rien ne bouge
  let demande = 0, avant = 0, visible = true, cubesBougent = true, perdu = false;
  function image(maintenant) {
    demande = 0;
    if (!visible || document.hidden || perdu) { avant = 0; return; }
    const dt = avant ? Math.min(0.05, (maintenant - avant) / 1000) : 0.016;
    avant = maintenant;
    if (cubesBougent) { cubesBougent = cubes.avancer(dt, reduit); placer(); }
    const vueBouge = cadrer(reduit, dt);
    rendu.render(scene, camera);
    if (cubesBougent || vueBouge) reveiller(); else avant = 0;
  }
  function reveiller() { if (!demande && !perdu) demande = requestAnimationFrame(image); }

  function taille() {
    const l = canvas.clientWidth, h = canvas.clientHeight;
    if (!l || !h) return;
    rendu.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    rendu.setSize(l, h, false);
    camera.aspect = l / h;
    camera.updateProjectionMatrix();
    reveiller();
  }
  new ResizeObserver(taille).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) reveiller(); }).observe(canvas);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) reveiller(); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); perdu = true; surPerte(); });
  canvas.addEventListener("webglcontextrestored", () => { perdu = false; cubesBougent = true; surRetour(); reveiller(); });

  // Souris : glisser tourne la diapositive. Doigt : glisser de côté (le défilement vertical reste libre).
  let prise = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    prise = { id: e.pointerId, x: e.clientX, y: e.clientY, lacet: vise.lacet, tangage: vise.tangage };
    survol.x = survol.y = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (prise && prise.id === e.pointerId) {
      vise.lacet = borner(prise.lacet - (e.clientX - prise.x) * 0.006, -0.9, 0.9);
      if (e.pointerType !== "touch") vise.tangage = borner(prise.tangage + (e.clientY - prise.y) * 0.004, 0.04, 0.6);
      reveiller();
    } else if (!prise && e.pointerType === "mouse" && !reduit) {
      const c = canvas.getBoundingClientRect();
      survol.x = ((e.clientX - c.left) / c.width - 0.5) * -0.12;
      survol.y = ((e.clientY - c.top) / c.height - 0.5) * 0.08;
      reveiller();
    }
  });
  const lacher = (e) => { if (prise && prise.id === e.pointerId) prise = null; };
  canvas.addEventListener("pointerup", lacher);
  canvas.addEventListener("pointercancel", lacher);
  canvas.addEventListener("pointerleave", () => { if (!prise) { survol.x = survol.y = 0; reveiller(); } });

  const api = {
    niveau(n) { cubes.viser(n); cubesBougent = true; reveiller(); },
    tourner(d) { vise.lacet = borner(vise.lacet + d, -0.9, 0.9); reveiller(); },
    recentrer() { Object.assign(vise, VUE); reveiller(); },
    reduit(oui) { reduit = oui; if (oui) survol.x = survol.y = 0; reveiller(); },
    theme(noir) { sol.material.opacity = noir ? 0.45 : 0.2; plaque.material.color.set(noir ? 0xf1f0e8 : 0xffffff); reveiller(); },
  };
  api.theme(sombre);
  taille();
  return api;
}
