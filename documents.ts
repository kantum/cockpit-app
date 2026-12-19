import fs from "fs/promises";
import { platform, signal } from "nsh";
import os from "os";
import { join } from "path";
import { appel } from "./api";

export type EntreeDoc = { chemin: string; titre: string; section: string };
export type Doc = { chemin: string; titre: string; markdown: string };
export type GroupeDocs = { id: string; label: string; docs: EntreeDoc[] };
export type ArbreNoeud = { id: string; label: string; children?: ArbreNoeud[] };
export type LienResolu = { type: "doc"; chemin: string } | { type: "externe"; url: string };

const SECTIONS = [
  { id: "presentation", label: "Présentation" },
  { id: "docs", label: "Docs", prefixe: "docs/" },
  { id: "crm", label: "CRM", prefixe: "crm/" },
  { id: "decisions", label: "Décisions", prefixe: "decisions/" },
  { id: "journal", label: "Journal", prefixe: "journal/" },
  { id: "finance", label: "Finance", prefixe: "finance/" },
  { id: "skills", label: "Skills", prefixe: "docs/skills/" },
];
const PRESENTATION = [
  { chemin: "AGENTS.md", titre: "Accueil" },
  { chemin: "README.md", titre: "README" },
];
const PREFIXES = ["docs/", "crm/", "decisions/", "journal/", "finance/"];
const SEGMENT = /^[A-Za-z0-9._-]+$/;

function segmentsSurs(chemin: string): string[] | null {
  if (typeof chemin !== "string" || !chemin || chemin.length > 400) return null;
  if (chemin.startsWith("/") || chemin.includes("\\") || chemin.includes("//")) return null;
  if (/[?%#]/.test(chemin) || [...chemin].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)) return null;
  const segments = chemin.split("/");
  if (segments.some((s) => !s || s === "." || s === ".." || !SEGMENT.test(s))) return null;
  if (segments.some((s) => s.startsWith("."))) return null;
  const base = segments[segments.length - 1];
  if (!base.endsWith(".md") || base.length <= 3) return null;
  return segments;
}

export function estCheminDoc(chemin: string): boolean {
  if (!segmentsSurs(chemin)) return false;
  if (PRESENTATION.some((p) => p.chemin === chemin)) return true;
  return PREFIXES.some((p) => chemin.startsWith(p) && chemin.length > p.length + 3);
}

// Le dépôt local contient des Markdown que le service ne sert pas (NOTES.md,
// consignes/, workflows/…) : sur le poste, on les montre aussi.
const PREFIXES_LOCAUX = [...PREFIXES, "consignes/", "workflows/"];

export function estCheminLocal(chemin: string): boolean {
  const segments = segmentsSurs(chemin);
  if (!segments) return false;
  if (segments.length === 1) return true;
  return PREFIXES_LOCAUX.some((p) => chemin.startsWith(p) && chemin.length > p.length + 3);
}

export const sourceDocs = signal<"local" | "service" | null>(null);

export function nomDoc(chemin: string): string {
  const racine = PRESENTATION.find((p) => p.chemin === chemin);
  if (racine) return racine.titre;
  return (chemin.split("/").pop() ?? chemin).replace(/\.md$/, "");
}

export function sectionDe(chemin: string): string {
  if (PRESENTATION.some((p) => p.chemin === chemin)) return "presentation";
  return (
    SECTIONS.filter((s) => s.prefixe && chemin.startsWith(s.prefixe)).sort(
      (a, b) => (b.prefixe?.length ?? 0) - (a.prefixe?.length ?? 0),
    )[0]?.id ?? "autre"
  );
}

const rangRacine = (chemin: string) => {
  const i = PRESENTATION.findIndex((p) => p.chemin === chemin);
  return i === -1 ? PRESENTATION.length : i;
};
const comparerDocs = (a: string, b: string) => rangRacine(a) - rangRacine(b) || a.localeCompare(b, "fr");

export function grouperParSection(entrees: EntreeDoc[]): GroupeDocs[] {
  const parSection = new Map<string, EntreeDoc[]>();
  for (const e of entrees) {
    const liste = parSection.get(e.section) ?? [];
    liste.push(e);
    parSection.set(e.section, liste);
  }
  const groupes = SECTIONS.map((s) => ({ id: s.id, label: s.label, docs: parSection.get(s.id) ?? [] })).filter(
    (g) => g.docs.length,
  );
  const autres = parSection.get("autre") ?? [];
  if (autres.length) groupes.push({ id: "autre", label: "Autres", docs: autres });
  return groupes;
}

export function sansFrontmatter(texte: string): string {
  const md = String(texte ?? "");
  return md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
}

const ORDRE_RACINE = ["AGENTS.md", "README.md", "docs", "crm", "decisions", "journal", "finance"];

type ArbreBrut = { dossiers: Map<string, ArbreBrut>; fichiers: Map<string, EntreeDoc> };

export function construireArbre(entrees: EntreeDoc[]): ArbreNoeud[] {
  const racine: ArbreBrut = { dossiers: new Map(), fichiers: new Map() };
  for (const entree of entrees) {
    const segments = entree.chemin.split("/");
    let noeud = racine;
    for (const dossier of segments.slice(0, -1)) {
      let enfant = noeud.dossiers.get(dossier);
      if (!enfant) {
        enfant = { dossiers: new Map(), fichiers: new Map() };
        noeud.dossiers.set(dossier, enfant);
      }
      noeud = enfant;
    }
    noeud.fichiers.set(segments[segments.length - 1], entree);
  }

  const trier = (noeuds: ArbreNoeud[], profondeur: number): ArbreNoeud[] => {
    noeuds.sort((a, b) => {
      if (profondeur === 0) {
        const rangA = ORDRE_RACINE.indexOf(a.id);
        const rangB = ORDRE_RACINE.indexOf(b.id);
        if (rangA !== -1 || rangB !== -1) {
          return (rangA === -1 ? ORDRE_RACINE.length : rangA) - (rangB === -1 ? ORDRE_RACINE.length : rangB);
        }
      }
      const dossierA = a.children ? 0 : 1;
      const dossierB = b.children ? 0 : 1;
      return dossierA - dossierB || a.label.localeCompare(b.label, "fr");
    });
    return noeuds;
  };

  const construire = (brut: ArbreBrut, prefixe: string, profondeur: number): ArbreNoeud[] => {
    const noeuds: ArbreNoeud[] = [];
    for (const [nom, enfant] of brut.dossiers) {
      const id = prefixe ? `${prefixe}/${nom}` : nom;
      noeuds.push({ id, label: nom, children: construire(enfant, id, profondeur + 1) });
    }
    for (const entree of brut.fichiers.values()) {
      noeuds.push({ id: entree.chemin, label: entree.titre || nomDoc(entree.chemin) });
    }
    return trier(noeuds, profondeur);
  };

  return construire(racine, "", 0);
}

export function dossiersParents(chemin: string): string[] {
  const segments = chemin.split("/").slice(0, -1);
  const dossiers: string[] = [];
  for (let i = 0; i < segments.length; i++) dossiers.push(segments.slice(0, i + 1).join("/"));
  return dossiers;
}

function premierTitreH1(markdown: string): string | null {
  let cloture: string | null = null;
  for (const ligne of markdown.split(/\r?\n/)) {
    const marque = ligne.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (marque) {
      if (!cloture) cloture = marque[1];
      else if (marque[1][0] === cloture[0] && marque[1].length >= cloture.length) cloture = null;
      continue;
    }
    if (cloture) continue;
    const heading = ligne.match(/^\s{0,3}#\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const titre = heading[1].replace(/[*_`~]/g, "").trim();
      if (titre) return titre;
    }
  }
  return null;
}

export function titreDoc(chemin: string, texte: string): string {
  const md = sansFrontmatter(texte);
  const titre = premierTitreH1(md);
  if (titre) return titre;
  const fm = String(texte ?? "").match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/);
  if (fm) {
    for (const cle of ["title", "titre", "nom"]) {
      const m = fm[1].match(new RegExp(`^${cle}:[ \\t]*(.+?)[ \\t]*$`, "m"));
      const titre = m?.[1].replace(/^["']|["']$/g, "").trim();
      if (titre) return titre;
    }
  }
  return nomDoc(chemin);
}

const estPosteLocal = () => platform.os === "macos" || platform.os === "linux" || platform.os === "windows";

async function racineLocale(): Promise<string | null> {
  if (!estPosteLocal()) return null;
  try {
    const racine = join(os.homedir(), "git", "agence");
    const s = await fs.stat(racine);
    return s.isDirectory() ? racine : null;
  } catch {
    return null;
  }
}

async function entreesLocales(racine: string): Promise<EntreeDoc[] | null> {
  const chemins: string[] = [];
  try {
    for (const e of await fs.readdir(racine, { withFileTypes: true })) {
      if (!e.isDirectory() && estCheminLocal(e.name)) chemins.push(e.name);
    }
  } catch {}
  const parcourir = async (rel: string) => {
    let liste: Array<{ name: string; isDirectory(): boolean }>;
    try {
      liste = await fs.readdir(join(racine, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of liste) {
      const chemin = `${rel}/${e.name}`;
      if (e.isDirectory()) {
        if (e.name === "node_modules" || e.name.startsWith(".")) continue;
        await parcourir(chemin);
      } else if (estCheminLocal(chemin)) {
        chemins.push(chemin);
      }
    }
  };
  for (const prefixe of PREFIXES_LOCAUX) await parcourir(prefixe.replace(/\/$/, ""));
  const uniques = [...new Set(chemins)].sort(comparerDocs);
  if (!uniques.length) return null;
  return uniques.map((chemin) => ({ chemin, titre: nomDoc(chemin), section: sectionDe(chemin) }));
}

let cacheEntrees: EntreeDoc[] | null = null;
let cacheTousDocs: Doc[] | null = null;
const cacheDocs = new Map<string, Doc>();

export function viderCacheDocs() {
  cacheEntrees = null;
  cacheTousDocs = null;
  cacheDocs.clear();
}

export async function chargerEntrees(force = false): Promise<EntreeDoc[]> {
  if (cacheEntrees && !force) return cacheEntrees;
  const racine = await racineLocale();
  if (racine) {
    try {
      const locales = await entreesLocales(racine);
      if (locales) {
        cacheEntrees = locales;
        sourceDocs.set("local");
        return locales;
      }
    } catch {
      // Lecture locale impossible : on passe par le service.
    }
  }
  const r = await appel<{ entrees?: unknown }>("/api/docs");
  type EntreeBrute = { chemin: string; titre?: unknown; section?: unknown };
  const estEntreeBrute = (e: unknown): e is EntreeBrute => {
    if (typeof e !== "object" || e === null) return false;
    const candidat = e as { chemin?: unknown };
    return typeof candidat.chemin === "string" && estCheminDoc(candidat.chemin);
  };
  const liste: EntreeDoc[] = (Array.isArray(r?.entrees) ? r.entrees : []).filter(estEntreeBrute).map(
    (e): EntreeDoc => ({
      chemin: e.chemin,
      titre: typeof e.titre === "string" && e.titre ? e.titre : nomDoc(e.chemin),
      section: typeof e.section === "string" ? e.section : sectionDe(e.chemin),
    }),
  );
  liste.sort((a, b) => comparerDocs(a.chemin, b.chemin));
  sourceDocs.set("service");
  cacheEntrees = liste;
  return liste;
}

export async function lireDoc(chemin: string, force = false): Promise<Doc> {
  if (!estCheminLocal(chemin)) throw new Error("chemin invalide");
  if (!force) {
    const cache = cacheDocs.get(chemin);
    if (cache) return cache;
  }
  const racine = await racineLocale();
  if (racine) {
    try {
      const brut = await fs.readFile(join(racine, chemin), "utf8");
      const doc = { chemin, titre: titreDoc(chemin, brut), markdown: sansFrontmatter(brut) };
      cacheDocs.set(chemin, doc);
      return doc;
    } catch {
      // Fichier absent ou illisible localement : le service répondra (ou 404).
    }
  }
  const r = await appel<{ markdown?: unknown; titre?: unknown }>(
    `/api/docs/fichier?chemin=${encodeURIComponent(chemin)}`,
  );
  const brut = typeof r?.markdown === "string" ? r.markdown : "";
  const doc = {
    chemin,
    titre: typeof r?.titre === "string" && r.titre ? r.titre : titreDoc(chemin, brut),
    markdown: sansFrontmatter(brut),
  };
  cacheDocs.set(chemin, doc);
  return doc;
}

export async function chargerTousDocs(force = false): Promise<Doc[]> {
  if (cacheTousDocs && !force) return cacheTousDocs;
  const racine = await racineLocale();
  if (racine) {
    try {
      const locales = await entreesLocales(racine);
      if (locales) {
        const lus = await Promise.allSettled(
          locales.map(async (e) => {
            const brut = await fs.readFile(join(racine, e.chemin), "utf8");
            const doc = { chemin: e.chemin, titre: titreDoc(e.chemin, brut), markdown: sansFrontmatter(brut) };
            cacheDocs.set(e.chemin, doc);
            return doc;
          }),
        );
        const docs = lus.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
        if (docs.length) {
          cacheTousDocs = docs;
          return docs;
        }
      }
    } catch {
      // Lecture locale impossible : on passe par le service.
    }
  }

  const r = await appel<{ docs?: unknown }>("/api/docs/contenus");
  if (!Array.isArray(r?.docs)) throw new Error("réponse du service invalide");
  const parChemin = new Map<string, Doc>();
  for (const e of r.docs) {
    if (typeof e !== "object" || e === null) continue;
    const { chemin, markdown } = e as { chemin?: unknown; markdown?: unknown };
    if (typeof chemin !== "string" || !estCheminDoc(chemin) || typeof markdown !== "string") continue;
    const doc = { chemin, titre: titreDoc(chemin, markdown), markdown: sansFrontmatter(markdown) };
    cacheDocs.set(chemin, doc);
    parChemin.set(chemin, doc);
  }
  const docs = [...parChemin.values()].sort((a, b) => comparerDocs(a.chemin, b.chemin));
  cacheTousDocs = docs;
  return docs;
}

export function resoudreLien(cheminCourant: string, brut: string, connus?: ReadonlySet<string>): LienResolu | null {
  const url = String(brut ?? "").trim();
  if (!url) return null;
  if (/^(https?:|mailto:|tel:)/i.test(url)) return { type: "externe", url };
  if (url.startsWith("#")) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return { type: "externe", url };

  let cible = url.split(/[?#]/)[0];
  try {
    cible = decodeURIComponent(cible);
  } catch {}
  if (!cible) return null;
  let segments: string[];
  if (cible.startsWith("/")) {
    segments = cible.slice(1).split("/");
  } else {
    const base = cheminCourant.split("/").slice(0, -1);
    segments = [...base, ...cible.split("/")];
  }
  const sortie: string[] = [];
  for (const s of segments) {
    if (!s || s === ".") continue;
    if (s === "..") {
      if (!sortie.length) return null;
      sortie.pop();
    } else {
      sortie.push(s);
    }
  }
  const chemin = sortie.join("/");
  if (!chemin) return null;
  const candidats = chemin.endsWith(".md") ? [chemin] : [`${chemin}.md`, `${chemin}/README.md`, `${chemin}/AGENTS.md`];
  const choisi = connus ? candidats.find((c) => connus.has(c)) : candidats.find(estCheminDoc);
  return choisi ? { type: "doc", chemin: choisi } : null;
}
