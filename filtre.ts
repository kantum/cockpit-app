import { signal } from "nsh";
import { normalize } from "./search";

export const filtreOuvert = signal(false);
export const filtre = signal("");

export function ouvrirFiltre() {
  filtreOuvert.set(true);
}

export function fermerFiltre() {
  filtreOuvert.set(false);
  filtre.set("");
}

export function filtreActif(): boolean {
  return filtre().trim().length > 0;
}

export function correspond(...textes: (string | number | null | undefined)[]): boolean {
  const mots = normalize(filtre()).trim().split(/\s+/).filter(Boolean);
  if (!mots.length) return true;
  const botte = normalize(textes.filter((t) => t != null && t !== "").join(" "));
  return mots.every((m) => botte.includes(m));
}
