// Accès au service du cockpit (cockpit.durot.co), protégé par Cloudflare Access.
//
// Sur le web, la page et l'API ont la même origine : Cloudflare Access protège
// la page elle-même et son cookie de session authentifie les appels à /api/…
// (aucun jeton n'est manipulé par l'app). En développement local (`nsh run
// App.tsx --target web`), l'app appelle le service local (wrangler dev) sur
// localhost:8787.
//
// Sur Android et Mac, l'app garde le jeton Access obtenu à la connexion et
// l'envoie dans l'en-tête cf-access-token ; sans jeton valable, Access
// redirige vers sa page de connexion, et l'app redemande la connexion.

import { Storage, UrlScheme, platform, signal } from "nsh";

export const SERVICE = "https://cockpit.durot.co";
export const estWeb = platform.os === "web";
const CLE = "jeton-access";
const SERVICE_LOCAL = "http://localhost:8787";

export const jeton = signal<string | null>(null);
export const pret = signal(false);

// Le serveur de développement web de nsh sert la page sur 127.0.0.1/localhost.
// Là seulement, le service local sans Access écoute sur localhost:8787.
export function estWebLocal(): boolean {
  if (!estWeb) return false;
  try {
    const url = UrlScheme.url();
    if (!url) return false;
    const hote = new URL(url).hostname;
    return hote === "localhost" || hote === "127.0.0.1" || hote === "::1" || hote === "[::1]";
  } catch {
    return false;
  }
}

function base(): string {
  if (!estWeb) return SERVICE;
  return estWebLocal() ? SERVICE_LOCAL : "";
}

type Navigateur = { location?: { assign(url: string): void; reload(): void } };

function navigateur(): Navigateur["location"] {
  return (globalThis as unknown as Navigateur).location;
}

function rechargerPage() {
  try {
    navigateur()?.reload();
  } catch {}
}

function quitterAccess() {
  if (estWebLocal()) {
    rechargerPage();
    return;
  }
  try {
    navigateur()?.assign("/cdn-cgi/access/logout");
  } catch {
    rechargerPage();
  }
}

export async function chargerJeton() {
  if (estWeb) {
    pret.set(true);
    return;
  }
  jeton.set(await Storage.getItem(CLE));
  pret.set(true);
}

export async function enregistrerJeton(j: string) {
  await Storage.setItem(CLE, j);
  jeton.set(j);
}

export async function oublierJeton() {
  if (estWeb) {
    quitterAccess();
    return;
  }
  await Storage.removeItem(CLE);
  jeton.set(null);
}

export class NonConnecte extends Error {}

export async function appel(chemin: string, corps?: unknown): Promise<any> {
  const j = jeton();
  if (!estWeb && !j) throw new NonConnecte("non connecté");
  const entetes: Record<string, string> = {};
  if (!estWeb && j) entetes["cf-access-token"] = j;
  if (corps !== undefined) entetes["content-type"] = "application/json";

  let r: Response;
  try {
    r = await fetch(`${base()}${chemin}`, {
      method: corps === undefined ? "GET" : "POST",
      headers: entetes,
      body: corps === undefined ? undefined : JSON.stringify(corps),
      ...(estWeb ? {} : { redirect: "manual" as const }),
    });
  } catch (e) {
    // Sur le web en production, une session Access expirée fait rediriger la
    // requête vers la page de connexion, que le navigateur refuse en CORS :
    // on recharge la page pour que la navigation (de premier niveau) passe par
    // Access. En local, l'erreur réseau est affichée telle quelle.
    if (estWeb && !estWebLocal()) {
      rechargerPage();
      throw new NonConnecte("session expirée");
    }
    throw e;
  }

  const type = r.headers.get("content-type") ?? "";
  if (r.status === 401 || r.status === 403 || (r.status >= 300 && r.status < 400) || !type.includes("json")) {
    if (estWeb) {
      if (!estWebLocal()) {
        rechargerPage();
        throw new NonConnecte("session expirée");
      }
      throw new Error(`service local indisponible (${r.status || "réponse invalide"})`);
    }
    await oublierJeton();
    throw new NonConnecte("session expirée");
  }
  const json = await r.json();
  if (!r.ok) throw new Error(json.erreur ?? `HTTP ${r.status}`);
  return json;
}
