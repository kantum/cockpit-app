import { computed, signal } from "nsh";
import type { TextViewDocument, TextViewInline } from "nsh/base";
import { normalize } from "./search";

export const filtreOuvert = signal(false);
export const filtre = signal("");
// Les blocs de l'onglet visible qui contiennent la recherche, dans l'ordre d'affichage.
export const unites = signal<{ cle: string; n: number }[]>([]);
export const uniteCourante = signal<string | null>(null);
// Rang de l'occurrence courante dans son bloc : Suivant avance d'une occurrence, pas d'un bloc.
export const indexCourant = signal(0);
const revelateurs = new Map<string, () => void>();

export const COULEUR_MATCH = "#fde68a";
export const COULEUR_COURANT = "#fb923c";

// Incrémenté à chaque Cmd+F : le champ reprend le focus même s'il était déjà ouvert.
export const demandeFocus = signal(0);

export function ouvrirFiltre() {
  filtreOuvert.set(true);
  demandeFocus.set(demandeFocus() + 1);
}

export function fermerFiltre() {
  filtreOuvert.set(false);
  filtre.set("");
  uniteCourante.set(null);
  indexCourant.set(0);
}

export function filtreActif(): boolean {
  return filtre().trim().length > 0;
}

export function enregistrerRevelateur(cle: string, reveler: () => void) {
  revelateurs.set(cle, reveler);
}

export const totalMatches = computed(() => unites().reduce((s, u) => s + u.n, 0));

export function aller(delta: 1 | -1) {
  const liste = unites();
  if (!liste.length) return;
  const i = liste.findIndex((u) => u.cle === uniteCourante());
  if (i < 0) {
    const u = delta > 0 ? liste[0] : liste[liste.length - 1];
    choisir(u.cle, delta > 0 ? 0 : u.n - 1);
    return;
  }
  const k = indexCourant() + delta;
  if (k >= 0 && k < liste[i].n) {
    choisir(liste[i].cle, k);
    return;
  }
  const j = (i + delta + liste.length) % liste.length;
  choisir(liste[j].cle, delta > 0 ? 0 : liste[j].n - 1);
}

function choisir(cle: string, index: number) {
  const changeDeBloc = cle !== uniteCourante();
  uniteCourante.set(cle);
  indexCourant.set(index);
  if (changeDeBloc) revelateurs.get(cle)?.();
}

export function couleurOccurrence(cle: string | undefined, index: number): string {
  return cle && uniteCourante() === cle && indexCourant() === index ? COULEUR_COURANT : COULEUR_MATCH;
}

// Comme un navigateur : la première occurrence devient courante quand la recherche change.
export function suivreRecherche() {
  const liste = unites();
  const courant = uniteCourante();
  if (courant && liste.some((u) => u.cle === courant)) return;
  const premiere = liste[0]?.cle ?? null;
  uniteCourante.set(premiere);
  indexCourant.set(0);
  if (premiere) revelateurs.get(premiere)?.();
}

export function positionCourante(): number {
  let avant = 0;
  for (const u of unites()) {
    if (u.cle === uniteCourante()) return avant + Math.min(indexCourant(), u.n - 1) + 1;
    avant += u.n;
  }
  return 0;
}

// Positions des occurrences de la recherche (phrase entière) dans `texte`, sans tenir compte des accents ni de la casse.
export function occurrences(texte: string, requete = filtre()): [number, number][] {
  const q = normalize(requete.trim());
  if (!q || !texte) return [];
  // NFD peut changer la longueur : on normalise caractère par caractère pour garder les positions.
  const chars = [...texte];
  const norm = chars.map((c) => normalize(c));
  const plat = norm.join("");
  const debutDe: number[] = [];
  let pos = 0;
  for (let i = 0; i < chars.length; i++) {
    debutDe.push(pos);
    pos += norm[i].length;
  }
  debutDe.push(pos);
  const versChar = (p: number) => {
    let i = 0;
    while (i < chars.length && debutDe[i + 1] <= p) i++;
    return i;
  };
  const prefixe = (i: number) => chars.slice(0, i).join("").length;
  const res: [number, number][] = [];
  let k = plat.indexOf(q);
  while (k >= 0) {
    const a = versChar(k);
    const b = versChar(k + q.length - 1) + 1;
    res.push([prefixe(a), prefixe(b)]);
    k = plat.indexOf(q, k + q.length);
  }
  return res;
}

export function compter(...textes: (string | null | undefined)[]): number {
  return textes.reduce((s, t) => s + (t ? occurrences(t).length : 0), 0);
}

function surlignerInlines(inlines: TextViewInline[], couleur: Couleur): TextViewInline[] {
  const sortie: TextViewInline[] = [];
  for (const n of inlines) {
    if (n.type === "text") {
      const occ = occurrences(n.text);
      if (!occ.length) {
        sortie.push(n);
        continue;
      }
      let i = 0;
      for (const [a, b] of occ) {
        if (a > i) sortie.push({ type: "text", text: n.text.slice(i, a) });
        sortie.push({ type: "highlight", color: couleur(), content: [{ type: "text", text: n.text.slice(a, b) }] });
        i = b;
      }
      if (i < n.text.length) sortie.push({ type: "text", text: n.text.slice(i) });
    } else if ("content" in n && Array.isArray(n.content)) {
      sortie.push({ ...n, content: surlignerInlines(n.content as TextViewInline[], couleur) } as TextViewInline);
    } else {
      sortie.push(n);
    }
  }
  return sortie;
}

function surlignerNoeud(noeud: unknown, couleur: Couleur): unknown {
  if (Array.isArray(noeud)) {
    const inline = noeud.some((x) => typeof x === "object" && x !== null && (x as { type?: unknown }).type === "text");
    return inline ? surlignerInlines(noeud as TextViewInline[], couleur) : noeud.map((x) => surlignerNoeud(x, couleur));
  }
  if (typeof noeud !== "object" || noeud === null) return noeud;
  const o = noeud as Record<string, unknown>;
  if (o.type === "codeBlock") return o;
  const copie: Record<string, unknown> = { ...o };
  for (const [cle, v] of Object.entries(o)) {
    if (typeof v === "object" && v !== null) copie[cle] = surlignerNoeud(v, couleur);
  }
  return copie;
}

type Couleur = () => string;

export function surlignerDocument(doc: TextViewDocument, cle: string): TextViewDocument {
  if (!filtreActif()) return doc;
  let rang = 0;
  return surlignerNoeud(doc, () => couleurOccurrence(cle, rang++)) as TextViewDocument;
}

// Même parcours que surlignerNoeud, pour que le rang des occurrences corresponde.
export function compterDocument(noeud: unknown): number {
  if (Array.isArray(noeud)) return noeud.reduce((s: number, x) => s + compterDocument(x), 0);
  if (typeof noeud !== "object" || noeud === null) return 0;
  const o = noeud as Record<string, unknown>;
  if (o.type === "codeBlock") return 0;
  if (o.type === "text" && typeof o.text === "string") return occurrences(o.text).length;
  return Object.values(o).reduce((s: number, v) => s + compterDocument(v), 0);
}

export function texteDocument(noeud: unknown): string {
  if (Array.isArray(noeud)) return noeud.map(texteDocument).join(" ");
  if (typeof noeud !== "object" || noeud === null) return "";
  const o = noeud as Record<string, unknown>;
  if (o.type === "codeBlock") return "";
  if (o.type === "text" && typeof o.text === "string") return o.text;
  return Object.entries(o)
    .filter(([, v]) => typeof v === "object")
    .map(([, v]) => texteDocument(v))
    .join(" ");
}
