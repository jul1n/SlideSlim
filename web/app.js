import { optimize } from "./engine.js";

const $ = (s) => document.querySelector(s);
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const mb = (bytes) => (bytes >= 1048576 ? `${nf.format(bytes / 1048576)} Mo` : `${nf.format(bytes / 1024)} ko`);

const input = $("#file"), drop = $("#drop"), run = $("#run"), status = $("#status");
const progress = $("#progress"), bar = $("#bar"), result = $("#result"), download = $("#download");
let current = null;
let url = null;

function choose(file) {
  if (!file) return;
  if (!/\.(pptx|pptm)$/i.test(file.name)) {
    status.textContent = "Ce n’est pas une présentation .pptx ou .pptm.";
    return;
  }
  current = file;
  drop.classList.add("ready");
  $("#drop-title").textContent = file.name;
  $("#drop-hint").textContent = `${mb(file.size)} · cliquez pour en choisir une autre`;
  run.disabled = false;
  status.textContent = "Prêt.";
  result.hidden = true;
}

input.addEventListener("change", () => choose(input.files[0]));
for (const type of ["dragenter", "dragover"]) drop.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add("over"); });
for (const type of ["dragleave", "drop"]) drop.addEventListener(type, () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); choose(e.dataTransfer.files[0]); });
// Un fichier lâché à côté de la zone ne doit pas remplacer la page
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

run.addEventListener("click", async () => {
  if (!current || typeof JSZip === "undefined") return;
  const profile = document.querySelector('input[name="profile"]:checked').value;
  run.disabled = true;
  result.hidden = true;
  result.className = "result";
  progress.hidden = false;
  bar.style.width = "0";
  status.textContent = "Lecture de la présentation…";
  const started = performance.now();
  try {
    const r = await optimize(current, profile, (done, total) => {
      bar.style.width = `${total ? Math.round((done / total) * 100) : 100}%`;
      status.textContent = done < total ? `Image ${done + 1} sur ${total}…` : "Assemblage et vérification de la copie…";
    });
    show(r, (performance.now() - started) / 1000);
  } catch (e) {
    result.className = "result failed";
    $("#result-eyebrow").textContent = "AUCUNE COPIE CRÉÉE";
    $("#gain").textContent = e.message || "La présentation n’a pas pu être traitée.";
    $("#warnings").hidden = true;
    result.hidden = false;
    status.textContent = "";
  } finally {
    progress.hidden = true;
    run.disabled = false;
    result.focus({ preventScroll: true });
    result.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

function show(r, seconds) {
  const gain = r.before ? (100 * (r.before - r.after)) / r.before : 0;
  $("#before").textContent = mb(r.before);
  $("#after").textContent = mb(r.after);
  $("#images").textContent = r.images;
  $("#duplicates").textContent = r.duplicates;
  $("#layouts").textContent = r.layouts;
  const warnings = $("#warnings");
  warnings.replaceChildren(...r.warnings.map((w) => Object.assign(document.createElement("li"), { textContent: w })));
  warnings.hidden = !r.warnings.length;
  if (url) URL.revokeObjectURL(url);
  if (r.blob) {
    url = URL.createObjectURL(r.blob);
    const dot = current.name.lastIndexOf(".");
    download.href = url;
    download.download = `${current.name.slice(0, dot)}_optimise${current.name.slice(dot)}`;
    download.textContent = `Télécharger ${download.download}`;
    $("#result-eyebrow").textContent = `TRAITEMENT TERMINÉ · ${r.profile.toUpperCase()}`;
    $("#gain").textContent = `−${nf.format(gain)} %`;
  } else {
    result.classList.add("no-gain");
    $("#result-eyebrow").textContent = `PROFIL ${r.profile.toUpperCase()}`;
    $("#gain").textContent = "Pas de gain : la présentation est déjà légère.";
  }
  status.textContent = `Terminé en ${nf.format(seconds)} s.`;
  result.hidden = false;
}

$("#again").addEventListener("click", () => {
  current = null;
  input.value = "";
  drop.classList.remove("ready");
  $("#drop-title").textContent = "Déposez une présentation ici";
  $("#drop-hint").textContent = "ou cliquez pour choisir un fichier .pptx ou .pptm";
  run.disabled = true;
  result.hidden = true;
  status.textContent = "Choisissez d’abord une présentation.";
  drop.scrollIntoView({ block: "center" });
});
