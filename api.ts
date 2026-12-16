// Accès au service du cockpit (cockpit.durot.co), protégé par Cloudflare Access.
// L'app garde le jeton Access obtenu à la connexion et l'envoie dans
// l'en-tête cf-access-token ; sans jeton valable, Access redirige vers sa page
// de connexion, et l'app redemande la connexion.

import { Storage, signal } from "nsh";

export const SERVICE = "https://cockpit.durot.co";
const CLE = "jeton-access";

export const jeton = signal<string | null>(null);
export const pret = signal(false);

export async function chargerJeton() {
  jeton.set(await Storage.getItem(CLE));
  pret.set(true);
}

export async function enregistrerJeton(j: string) {
  await Storage.setItem(CLE, j);
  jeton.set(j);
}

export async function oublierJeton() {
  await Storage.removeItem(CLE);
  jeton.set(null);
}

export class NonConnecte extends Error {}

export async function appel(chemin: string, corps?: unknown): Promise<any> {
  const j = jeton();
  if (!j) throw new NonConnecte("non connecté");
  const r = await fetch(`${SERVICE}${chemin}`, {
    method: corps === undefined ? "GET" : "POST",
    headers: { "cf-access-token": j, ...(corps === undefined ? {} : { "content-type": "application/json" }) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
    redirect: "manual",
  });
  const type = r.headers.get("content-type") ?? "";
  if (r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400) || !type.includes("json")) {
    await oublierJeton();
    throw new NonConnecte("session expirée");
  }
  const json = await r.json();
  if (!r.ok) throw new Error(json.erreur ?? `HTTP ${r.status}`);
  return json;
}
