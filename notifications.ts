import { Notifications } from "nsh";
import { appel } from "./api";
import type { Etat } from "./types";

let demarre = false;

export async function demarrerNotifications(quandMessage: () => void) {
  if (demarre) return;
  let cfg: { serveur: string; sujet: string | null };
  try {
    cfg = await appel("/api/notifications");
  } catch {
    return;
  }
  if (!cfg?.sujet) return;
  demarre = true;

  try {
    if ((await Notifications.permission()) === "default") await Notifications.requestPermission();
  } catch {}
  Notifications.on("press", () => quandMessage());

  const url = `${cfg.serveur.replace(/^http/, "ws")}/${encodeURIComponent(cfg.sujet)}/ws`;
  let attente = 1000;
  const ouvrir = () => {
    const ws = new WebSocket(url);
    ws.onopen = () => {
      attente = 1000;
    };
    ws.onmessage = (e) => {
      let brut: unknown;
      try {
        brut = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (typeof brut !== "object" || brut === null) return;
      const m = brut as { event?: unknown; id?: unknown; title?: unknown; message?: unknown };
      if (m.event !== "message") return;
      const titre = typeof m.title === "string" && m.title ? m.title : "Cockpit durot";
      const corps = typeof m.message === "string" ? m.message : "";
      Notifications.show({ id: String(m.id), title: titre, body: corps }).catch(() => {});
      quandMessage();
    };
    ws.onclose = () => {
      setTimeout(ouvrir, attente);
      attente = Math.min(attente * 2, 60_000);
    };
  };
  ouvrir();
}

export function badge(etat: Etat | null) {
  const f = etat?.aFaire;
  const enCarte = new Set((f?.aValider ?? []).map((c) => c.fichier));
  const emails = (f?.emailsAValider ?? []).filter((e) => !enCarte.has(e.fichier));
  const listes = [f?.aValider, emails, f?.reponses, f?.demandes];
  const nonRepondu = (item: { consigne?: { statut?: string | null } | null }) => item.consigne?.statut !== "à-traiter";
  const n = listes.reduce((s, liste) => s + (liste ?? []).filter(nonRepondu).length, 0);
  Notifications.setBadge(n).catch(() => {});
}
