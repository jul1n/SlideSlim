// Fabrique en mémoire une vraie présentation .pptx (une photo par diapositive), pour la
// donner au moteur de l'application (../engine.js, inchangé) et relire ce qu'il en a fait.
/* global JSZip */
import { optimize } from "../engine.js";

const SL = 12192000, SH = 6858000; // diapositive 16:9 de PowerPoint, en EMU
const TETE = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const relations = (l) => `${TETE}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([type, cible], i) => `<Relationship Id="rId${i + 1}" Type="${REL}${type}" Target="${cible}"/>`).join("")}</Relationships>`;
const GROUPE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const propre = (t) => t.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
const zone = (id, nom, type, y, h, taille, textes) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${nom}"/><p:cNvSpPr/><p:nvPr><p:ph type="${type}"${type === "body" ? ' idx="1"' : ""}/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="457200" y="${y}"/><a:ext cx="5181600" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${textes.map((t) => `<a:p><a:r><a:rPr lang="fr-FR" sz="${taille}"/><a:t>${propre(t)}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sp>`;
const DISPOSITIONS = [["Titre et image", "obj"], ["Deux contenus", "twoObj"], ["Vide", "blank"]];

function theme() {
  const c = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`, police = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const plein = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', trait = `<a:ln w="9525">${plein}</a:ln>`, effet = "<a:effectStyle><a:effectLst/></a:effectStyle>";
  return `${TETE}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="SlideSlim"><a:themeElements><a:clrScheme name="SlideSlim">${c("dk1", "151918")}${c("lt1", "FFFFFF")}${c("dk2", "1C5B43")}${c("lt2", "F4F3EC")}${c("accent1", "247958")}${c("accent2", "C5F277")}${c("accent3", "E2452F")}${c("accent4", "FFBE3C")}${c("accent5", "3A88AC")}${c("accent6", "737B70")}${c("hlink", "C5F277")}${c("folHlink", "D5D7CC")}</a:clrScheme><a:fontScheme name="SlideSlim"><a:majorFont>${police}</a:majorFont><a:minorFont>${police}</a:minorFont></a:fontScheme><a:fmtScheme name="SlideSlim"><a:fillStyleLst>${plein.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${trait.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${effet.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${plein.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

/** Taille d'une photo sur la diapositive, en parts de la largeur et de la hauteur. */
export function place(iw, ih, part) {
  const l = part, h = (part * (16 / 9) * ih) / iw;
  const k = Math.min(1, 1 / h);
  return { l: l * k, h: h * k };
}

/** @param {{octets:Uint8Array,ext:"jpg"|"png",iw:number,ih:number,part:number,titre:string,texte:string}[]} photos */
export async function fabriquer(photos) {
  const zip = new JSZip(), n = photos.length;
  const vraie = (nom, type) => `<Override PartName="/${nom}" ContentType="application/vnd.openxmlformats-officedocument.${type}+xml"/>`;
  zip.file("[Content_Types].xml", `${TETE}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/>${vraie("ppt/presentation.xml", "presentationml.presentation.main")}${vraie("ppt/slideMasters/slideMaster1.xml", "presentationml.slideMaster")}${DISPOSITIONS.map((_, i) => vraie(`ppt/slideLayouts/slideLayout${i + 1}.xml`, "presentationml.slideLayout")).join("")}${photos.map((_, i) => vraie(`ppt/slides/slide${i + 1}.xml`, "presentationml.slide")).join("")}${vraie("ppt/theme/theme1.xml", "theme")}</Types>`);
  zip.file("_rels/.rels", relations([["officeDocument", "ppt/presentation.xml"]]));
  zip.file("ppt/presentation.xml", `${TETE}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${photos.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="${SL}" cy="${SH}"/><p:notesSz cx="${SH}" cy="9144000"/></p:presentation>`);
  zip.file("ppt/_rels/presentation.xml.rels", relations([["slideMaster", "slideMasters/slideMaster1.xml"], ...photos.map((_, i) => ["slide", `slides/slide${i + 1}.xml`]), ["theme", "theme/theme1.xml"]]));
  zip.file("ppt/theme/theme1.xml", theme());
  const vide = zone(2, "Titre", "title", 1100000, 1500000, 4400, ["Titre"]) + zone(3, "Texte", "body", 2800000, 2200000, 2000, ["Texte"]);
  zip.file("ppt/slideMasters/slideMaster1.xml", `${TETE}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="tx2"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${GROUPE}${vide}</p:spTree></p:cSld><p:clrMap bg1="dk1" tx1="lt1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${DISPOSITIONS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join("")}</p:sldLayoutIdLst></p:sldMaster>`);
  zip.file("ppt/slideMasters/_rels/slideMaster1.xml.rels", relations([...DISPOSITIONS.map((_, i) => ["slideLayout", `../slideLayouts/slideLayout${i + 1}.xml`]), ["theme", "../theme/theme1.xml"]]));
  DISPOSITIONS.forEach(([nom, type], i) => {
    zip.file(`ppt/slideLayouts/slideLayout${i + 1}.xml`, `${TETE}<p:sldLayout ${NS} type="${type}"><p:cSld name="${nom}"><p:spTree>${GROUPE}${type === "blank" ? "" : vide}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
    zip.file(`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, relations([["slideMaster", "../slideMasters/slideMaster1.xml"]]));
  });
  photos.forEach((f, i) => {
    const t = place(f.iw, f.ih, f.part), cx = Math.round(t.l * SL), cy = Math.round(t.h * SH);
    const x = SL - cx, y = 0;
    zip.file(`ppt/slides/slide${i + 1}.xml`, `${TETE}<p:sld ${NS}><p:cSld><p:spTree>${GROUPE}${zone(2, "Titre", "title", 1100000, 1500000, 4400, [f.titre])}${zone(3, "Texte", "body", 2800000, 2200000, 2000, [f.texte])}<p:pic><p:nvPicPr><p:cNvPr id="4" name="Photo"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    zip.file(`ppt/slides/_rels/slide${i + 1}.xml.rels`, relations([["slideLayout", "../slideLayouts/slideLayout1.xml"], ["image", `../media/image${i + 1}.${f.ext}`]]));
    zip.file(`ppt/media/image${i + 1}.${f.ext}`, f.octets, { compression: "STORE" });
  });
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return new File([blob], "essai.pptx");
}

/** Passe la présentation dans le vrai moteur, puis relit la première photo de la copie. */
export async function alleger(photos, profil) {
  const fichier = await fabriquer(photos), r = await optimize(fichier, profil);
  let image = null;
  if (r.blob && r.images) {
    const zip = await JSZip.loadAsync(r.blob);
    const rels = await zip.file("ppt/slides/_rels/slide1.xml.rels").async("string");
    image = await zip.file("ppt/media/" + rels.match(/media\/([^"]+)"/)[1]).async("blob");
  }
  return { avant: r.before, apres: r.after, dispositions: r.layouts, alertes: r.warnings, blob: r.blob, image };
}

/** Poids réel, une fois compressées, des parties du fichier montrées dans la scène. */
export async function peser(photos) {
  const zip = await JSZip.loadAsync(await fabriquer(photos));
  const poids = (nom) => zip.file(nom)._data.compressedSize;
  return {
    theme: poids("ppt/theme/theme1.xml"), masque: poids("ppt/slideMasters/slideMaster1.xml"),
    vide: poids("ppt/slideLayouts/slideLayout3.xml"), deux: poids("ppt/slideLayouts/slideLayout2.xml"),
    disposition: poids("ppt/slideLayouts/slideLayout1.xml"), texte: poids("ppt/slides/slide1.xml"),
    photo: poids(`ppt/media/image1.${photos[0].ext}`),
  };
}
