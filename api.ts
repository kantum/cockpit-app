import { platform, Storage, signal, UrlScheme } from "nsh";

export const SERVICE = "https://cockpit.durot.co";
export const estWeb = platform.os === "web";
const CLE = "jeton-access";
const SERVICE_LOCAL = "http://localhost:8787";

export const jeton = signal<string | null>(null);
export const pret = signal(false);

// Le service local sans Access n'écoute que sur la machine de développement.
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

export async function appel<T = unknown>(chemin: string, corps?: unknown): Promise<T> {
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
  const json: unknown = await r.json();
  if (!r.ok) {
    const erreur =
      typeof json === "object" && json !== null && "erreur" in json && typeof json.erreur === "string"
        ? json.erreur
        : `HTTP ${r.status}`;
    throw new Error(erreur);
  }
  return json as T;
}
