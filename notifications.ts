// Notifications : l'app écoute le sujet ntfy privé (donné par le service,
// /api/notifications) tant qu'elle tourne, et montre chaque message en
// notification système. Les messages viennent des workflows (scripts/notifier.mjs).
// App fermée, c'est l'app ntfy Android, abonnée au même sujet, qui prévient ;
// un appui ouvre l'app par le lien cockpit-durot:// du message (champ click).

import { Notifications } from "nsh";
import { appel } from "./api";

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
      let m: any;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m?.event !== "message") return;
      Notifications.show({ id: String(m.id), title: m.title || "Cockpit durot", body: m.message ?? "" }).catch(() => {});
      quandMessage();
    };
    ws.onclose = () => {
      setTimeout(ouvrir, attente);
      attente = Math.min(attente * 2, 60_000);
    };
  };
  ouvrir();
}

// Le nombre de choses à faire, sur l'icône (Dock sur Mac).
export function badge(etat: any) {
  const f = etat?.aFaire ?? {};
  const n = ["appels", "emailsAValider", "reponses", "demandes"].reduce((s, k) => s + (f[k]?.length ?? 0), 0);
  Notifications.setBadge(n).catch(() => {});
}
