// SlideSlim — moteur web. Portage dans le navigateur du moteur Windows (src/Engine.cs,
// src/ImageGeometry.cs, src/LayoutCleaner.cs) : mêmes profils, mêmes règles, même contrôle
// final. Tout se passe en mémoire, dans l'onglet : le fichier ne quitte jamais l'appareil.
/* global JSZip */

export const PROFILES = {
  standard: { label: "Standard", limit: 2560, quality: 0.9, summary: "150 ppp selon la taille affichée" },
  fullhd: { label: "Intermédiaire Full HD", limit: 1920, quality: 0.82, box: [1920, 1080], summary: "diapositive dans 1920 × 1080" },
  maximum: { label: "Maximum HD", limit: 1280, quality: 0.72, box: [1280, 720], summary: "diapositive dans 1280 × 720" },
};

const EMU_PER_INCH = 914400;
const P_NS = "http://schemas.openxmlformats.org/presentationml/2006/main";
const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

// ---------------------------------------------------------------- XML et chemins du paquet

function parseXml(text, name) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error(`XML illisible : ${name}`);
  return doc;
}
const serialize = (doc) => {
  const xml = new XMLSerializer().serializeToString(doc);
  return xml.startsWith("<?xml") ? xml : XML_DECL + xml;
};
const children = (el, local) => [...el.children].filter((c) => c.localName === local);
const child = (el, local) => (el ? children(el, local)[0] || null : null);
const descendants = (doc, local) => [...doc.getElementsByTagNameNS("*", local)];
// r:embed, r:id… quel que soit l'espace de noms (Transitional ou Strict)
const relAttr = (el, local) => [...el.attributes].find((a) => a.localName === local && a.namespaceURI)?.value || null;

function num(el, attr, fallback) {
  if (!el || !el.hasAttribute(attr)) return fallback;
  const n = Number(el.getAttribute(attr));
  return Number.isFinite(n) ? n : fallback;
}
// Recadrage : millièmes de pourcent (« 25000 ») ou pourcentage explicite (« 25% »)
function percent(el, attr) {
  if (!el || !el.hasAttribute(attr)) return 0;
  const text = el.getAttribute(attr);
  const n = parseFloat(text);
  if (!Number.isFinite(n)) return 0;
  return text.endsWith("%") ? n / 100 : n / 100000;
}

// "ppt/slides/_rels/slide1.xml.rels" -> "ppt/slides/slide1.xml" ; "_rels/.rels" -> ""
function owner(rels) {
  if (rels === "_rels/.rels") return "";
  const i = rels.lastIndexOf("/_rels/");
  return i < 0 ? "" : rels.slice(0, i + 1) + rels.slice(i + 7, -5);
}
function resolve(base, target) {
  const url = new URL(target, "http://package/" + base);
  if (url.host !== "package") throw new Error("Relation externe inattendue.");
  return decodeURIComponent(url.pathname.replace(/^\/+/, ""));
}
function relative(from, to) {
  const a = from.split("/").slice(0, -1);
  const b = to.split("/");
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return "../".repeat(a.length - i) + b.slice(i).join("/");
}
const relsOf = (part) => {
  const i = part.lastIndexOf("/");
  return part.slice(0, i + 1) + "_rels/" + part.slice(i + 1) + ".rels";
};

// ---------------------------------------------------------------- Géométrie : place réelle des images

async function analyze(files, profile) {
  const bounds = new Map();
  const presentation = parseXml(await files.get("ppt/presentation.xml").async("string"), "presentation.xml");
  const size = descendants(presentation, "sldSz")[0];
  const sw = num(size, "cx", 12192000), sh = num(size, "cy", 6858000);
  const scale = profile.box ? Math.min(profile.box[0] / sw, profile.box[1] / sh) : 150 / EMU_PER_INCH;

  for (const [name, entry] of files) {
    if (!name.endsWith(".rels")) continue;
    const part = owner(name);
    if (!part.startsWith("ppt/") || !part.endsWith(".xml") || !files.has(part)) continue;
    const rels = parseXml(await entry.async("string"), name);
    const images = new Map();
    for (const rel of rels.documentElement.children) {
      if (rel.getAttribute("Type")?.endsWith("/image") && rel.getAttribute("TargetMode") !== "External")
        images.set(rel.getAttribute("Id"), resolve(part, rel.getAttribute("Target")));
    }
    if (!images.size) continue;
    const doc = parseXml(await files.get(part).async("string"), part);
    for (const blip of descendants(doc, "blip")) {
      const embed = relAttr(blip, "embed");
      const image = images.get(embed);
      if (!image) continue;
      let shape = null;
      for (let n = blip.parentElement; n; n = n.parentElement) if (n.localName === "pic" || n.localName === "sp") { shape = n; break; }
      const ext = child(child(child(shape, "spPr"), "xfrm"), "ext");
      let width = num(ext, "cx", sw), height = num(ext, "cy", sh);
      if (shape) for (let n = shape.parentElement; n; n = n.parentElement) {
        if (n.localName !== "grpSp") continue;
        const g = child(child(n, "grpSpPr"), "xfrm");
        if (!g) continue;
        const ge = child(g, "ext"), ce = child(g, "chExt");
        width *= num(ge, "cx", 1) / Math.max(1, num(ce, "cx", 1));
        height *= num(ge, "cy", 1) / Math.max(1, num(ce, "cy", 1));
      }
      const crop = child(blip.parentElement, "srcRect");
      width = (width * scale) / Math.max(0.001, 1 - percent(crop, "l") - percent(crop, "r"));
      height = (height * scale) / Math.max(0.001, 1 - percent(crop, "t") - percent(crop, "b"));
      // Une image utilisée à plusieurs endroits garde la résolution de sa plus grande utilisation
      const b = bounds.get(image) || { width: 0, height: 0 };
      bounds.set(image, { width: Math.max(b.width, width), height: Math.max(b.height, height) });
    }
  }
  return bounds;
}

// ---------------------------------------------------------------- Images

// Orientation EXIF d'un JPEG (1 = normale). Les photos tournées par EXIF restent intactes.
function jpegOrientation(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint16(0) !== 0xffd8) return 1;
  let o = 2;
  while (o + 4 < v.byteLength) {
    const marker = v.getUint16(o);
    const len = v.getUint16(o + 2);
    if (marker === 0xffe1 && v.getUint32(o + 4) === 0x45786966) {
      const t = o + 10, little = v.getUint16(t) === 0x4949;
      const ifd = t + v.getUint32(t + 4, little);
      const count = v.getUint16(ifd, little);
      for (let i = 0; i < count; i++) {
        const e = ifd + 2 + i * 12;
        if (v.getUint16(e, little) === 0x0112) return v.getUint16(e + 8, little);
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break;
    o += 2 + len;
  }
  return 1;
}
// PNG animé (APNG) : présence d'un bloc acTL avant les données
function isAnimatedPng(bytes) {
  let o = 8;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (o + 8 <= v.byteLength) {
    const len = v.getUint32(o);
    const type = String.fromCharCode(bytes[o + 4], bytes[o + 5], bytes[o + 6], bytes[o + 7]);
    if (type === "acTL") return true;
    if (type === "IDAT") return false;
    o += 12 + len;
  }
  return false;
}

function canvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
function toBlob(c, type, quality) {
  if (c.convertToBlob) return c.convertToBlob({ type, quality });
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("encodage impossible"))), type, quality));
}

async function compress(bytes, suffix, profile, bounds) {
  const png = suffix === ".png";
  if (png ? isAnimatedPng(bytes) : jpegOrientation(bytes) !== 1) return null;
  const source = await createImageBitmap(new Blob([bytes], { type: png ? "image/png" : "image/jpeg" }));
  try {
    const { width: iw, height: ih } = source;
    const ratio = Math.min(1, bounds ? Math.max(bounds.width / iw, bounds.height / ih) : profile.limit / Math.max(iw, ih));
    const convert = profile !== PROFILES.standard && png && bytes.length > 65536;
    if (png && ratio === 1 && !convert) return null;
    const w = Math.max(1, Math.round(iw * ratio)), h = Math.max(1, Math.round(ih * ratio));

    // Réduction par paliers de moitié : un seul grand saut donne une image granuleuse
    let current = source, cw = iw, ch = ih;
    while (cw / 2 >= w && ch / 2 >= h) {
      const half = canvas(Math.round(cw / 2), Math.round(ch / 2));
      const hx = half.getContext("2d");
      hx.imageSmoothingQuality = "high";
      hx.drawImage(current, 0, 0, half.width, half.height);
      current = half; cw = half.width; ch = half.height;
    }
    const out = canvas(w, h);
    const ctx = out.getContext("2d", { willReadFrequently: convert });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(current, 0, 0, w, h);

    let jpeg = !png;
    if (convert) {
      // Un PNG ne devient JPEG que s'il n'a aucune transparence réelle
      const data = ctx.getImageData(0, 0, w, h).data;
      jpeg = true;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { jpeg = false; break; }
    }
    const blob = await toBlob(out, jpeg ? "image/jpeg" : "image/png", jpeg ? profile.quality : undefined);
    return { bytes: new Uint8Array(await blob.arrayBuffer()), jpeg };
  } finally {
    source.close?.();
  }
}

async function sha256(format, bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return format + Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

// ---------------------------------------------------------------- Réécriture du paquet

function rewriteRelationships(text, name, renames) {
  const doc = parseXml(text, name);
  const part = owner(name);
  let changed = false;
  for (const rel of doc.documentElement.children) {
    if (rel.getAttribute("TargetMode") === "External") continue;
    const next = renames.get(resolve(part, rel.getAttribute("Target")));
    if (next) { rel.setAttribute("Target", relative(part, next)); changed = true; }
  }
  return changed ? serialize(doc) : null;
}

function rewriteContentTypes(text, renames) {
  const doc = parseXml(text, "[Content_Types].xml");
  const root = doc.documentElement;
  let hasJpeg = false;
  for (const item of [...root.children]) {
    if (item.localName === "Default" && item.getAttribute("Extension")?.toLowerCase() === "jpg") {
      item.setAttribute("ContentType", "image/jpeg"); hasJpeg = true;
    }
    const next = item.localName === "Override" && renames.get(decodeURIComponent(item.getAttribute("PartName").replace(/^\//, "")));
    if (next) {
      item.setAttribute("PartName", "/" + next);
      item.setAttribute("ContentType", next.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    }
  }
  if (!hasJpeg) {
    const item = doc.createElementNS(root.namespaceURI, "Default");
    item.setAttribute("Extension", "jpg");
    item.setAttribute("ContentType", "image/jpeg");
    root.insertBefore(item, root.firstElementChild);
  }
  const seen = new Set();
  for (const item of [...root.children]) {
    if (item.localName !== "Override") continue;
    if (seen.has(item.getAttribute("PartName"))) item.remove();
    else seen.add(item.getAttribute("PartName"));
  }
  return serialize(doc);
}

// Supprime une disposition seulement si seuls les masques y renvoient, en gardant au moins
// une disposition par masque. Aucun média, masque ou thème n'est supprimé.
async function cleanLayouts(parts) {
  const referenced = new Set();
  const masterRels = new Map();
  for (const [name, data] of parts) {
    if (!name.endsWith(".rels")) continue;
    const part = owner(name);
    const doc = parseXml(await text(data), name);
    const master = part.startsWith("ppt/slideMasters/") && part.endsWith(".xml");
    if (master) masterRels.set(name, doc);
    for (const rel of doc.documentElement.children) {
      if (rel.getAttribute("TargetMode") === "External") continue;
      if (!master || !rel.getAttribute("Type").endsWith("/slideLayout")) referenced.add(resolve(part, rel.getAttribute("Target")));
    }
  }
  const remove = new Set();
  const changed = new Map();
  for (const [relsName, rels] of masterRels) {
    const part = owner(relsName);
    if (!parts.has(part)) continue;
    const master = parseXml(await text(parts.get(part)), part);
    let dirty = false;
    const layouts = [...rels.documentElement.children].filter((r) => r.getAttribute("Type").endsWith("/slideLayout"));
    let remaining = layouts.length;
    for (const rel of layouts) {
      if (rel.getAttribute("TargetMode") === "External") continue;
      const target = resolve(part, rel.getAttribute("Target"));
      if (remaining <= 1 || referenced.has(target) || !parts.has(target)) continue;
      const id = rel.getAttribute("Id");
      for (const node of [...master.getElementsByTagNameNS(P_NS, "sldLayoutId")])
        if (relAttr(node, "id") === id) node.remove();
      rel.remove(); remove.add(target); dirty = true; remaining--;
    }
    if (dirty) { changed.set(relsName, rels); changed.set(part, master); }
  }
  if (!remove.size) return 0;
  const types = parseXml(await text(parts.get("[Content_Types].xml")), "[Content_Types].xml");
  for (const node of [...types.documentElement.children])
    if (remove.has(decodeURIComponent((node.getAttribute("PartName") || "").replace(/^\//, "")))) node.remove();
  changed.set("[Content_Types].xml", types);
  for (const name of remove) { parts.delete(name); parts.delete(relsOf(name)); }
  for (const [name, doc] of changed) if (parts.has(name)) parts.set(name, serialize(doc));
  return remove.size;
}

const decoder = new TextDecoder();
const text = async (data) => (typeof data === "string" ? data : data instanceof Uint8Array ? decoder.decode(data) : data.async("string"));

// ---------------------------------------------------------------- Point d'entrée

/**
 * @param {File} file présentation .pptx ou .pptm
 * @param {keyof PROFILES} profileKey
 * @param {(done:number,total:number)=>void} onProgress
 */
export async function optimize(file, profileKey, onProgress = () => {}) {
  const profile = PROFILES[profileKey];
  const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (ext !== ".pptx" && ext !== ".pptm") throw new Error("Formats pris en charge : .pptx et .pptm.");
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error("Ce fichier n’est pas une présentation PowerPoint lisible."); }
  const files = new Map(Object.values(zip.files).filter((f) => !f.dir).map((f) => [f.name, f]));
  if (!files.has("[Content_Types].xml") || !files.has("ppt/presentation.xml")) throw new Error("Présentation Open XML invalide.");
  if ([...files.keys()].some((n) => n.toLowerCase().startsWith("_xmlsignatures/")))
    throw new Error("Cette présentation possède une signature numérique : optimisation refusée pour la préserver.");

  const result = { before: file.size, after: file.size, images: 0, duplicates: 0, layouts: 0, warnings: [], blob: null, profile: profile.label };
  const bounds = await analyze(files, profile);
  const replacements = new Map(), renames = new Map(), identical = new Map();
  const media = [...files.keys()].filter((n) => n.startsWith("ppt/media/") && /\.(jpe?g|png)$/i.test(n));

  for (const [i, name] of media.entries()) {
    onProgress(i, media.length);
    const suffix = name.slice(name.lastIndexOf(".")).toLowerCase();
    try {
      const bytes = await files.get(name).async("uint8array");
      const smaller = await compress(bytes, suffix, profile, bounds.get(name));
      if (smaller && smaller.bytes.length < bytes.length) {
        replacements.set(name, smaller.bytes);
        result.images++;
        if (smaller.jpeg && suffix === ".png") renames.set(name, `ppt/media/slideslim-${uid()}.jpg`);
      }
      if (profile !== PROFILES.standard) {
        const final = replacements.get(name) || bytes;
        const format = renames.has(name) || suffix !== ".png" ? "jpeg" : "png";
        const hash = await sha256(format, final);
        const canonical = identical.get(hash);
        if (canonical) { renames.set(name, canonical); result.duplicates++; }
        else identical.set(hash, renames.get(name) || name);
      }
    } catch (e) {
      result.warnings.push(`${name.replace("ppt/media/", "")} conservée : ${e.message || "image illisible"}`);
    }
  }
  onProgress(media.length, media.length);

  // Nouveau paquet, dans l'ordre d'origine ([Content_Types].xml reste en tête)
  const parts = new Map();
  for (const [name, entry] of files) {
    const target = renames.get(name) || name;
    if (parts.has(target)) continue;
    let data = replacements.get(name);
    if (!data && renames.size && name.endsWith(".rels")) data = rewriteRelationships(await entry.async("string"), name, renames);
    else if (!data && renames.size && name === "[Content_Types].xml") data = rewriteContentTypes(await entry.async("string"), renames);
    parts.set(target, data || entry);
  }
  result.layouts = await cleanLayouts(parts);

  // Contrôle : chaque XML se relit, chaque relation interne mène à une partie existante
  for (const [name, data] of parts) {
    if (!/\.(xml|rels)$/i.test(name)) continue;
    const doc = parseXml(await text(data), name);
    if (!name.endsWith(".rels")) continue;
    const part = owner(name);
    for (const rel of doc.documentElement.children) {
      if (rel.getAttribute("TargetMode") === "External") continue;
      const target = resolve(part, rel.getAttribute("Target"));
      // Une relation déjà cassée dans l'original n'est pas de notre fait : on la laisse
      if (!parts.has(target) && files.has(target)) throw new Error(`Relation interne manquante : ${name} → ${target}. Aucune copie créée.`);
    }
  }

  const out = new JSZip();
  for (const [name, data] of parts) {
    const original = files.get(name);
    const content = typeof data === "string" || data instanceof Uint8Array ? data : await data.async("uint8array");
    const isMedia = /\.(jpe?g|png|gif|mp4|m4a|mp3|wav|wmv|avi|mov)$/i.test(name);
    out.file(name, content, { date: original?.date, compression: isMedia ? "STORE" : "DEFLATE" });
  }
  const blob = await out.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    mimeType: ext === ".pptm" ? "application/vnd.ms-powerpoint.presentation.macroEnabled.12" : "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
  if (blob.size < file.size) { result.after = blob.size; result.blob = blob; }
  else { result.images = 0; result.duplicates = 0; result.layouts = 0; }
  return result;
}
