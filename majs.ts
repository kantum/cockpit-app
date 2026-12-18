import { platform, signal } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart, installOnQuit } from "nsh/updater";

export const majPrete = signal<string | null>(null);
let enCours = false;

export async function verifierMaj() {
  if (platform.os !== "macos" || enCours || majPrete()) return;
  enCours = true;
  try {
    const maj = await checkForUpdate();
    if (!maj?.canInstall) return;
    await downloadUpdate();
    await installOnQuit();
    majPrete.set(maj.version);
  } catch {
    // Réseau ou manifeste indisponible : nouvel essai au prochain contrôle.
  } finally {
    enCours = false;
  }
}

export function demarrerMajs() {
  verifierMaj();
  setInterval(verifierMaj, 6 * 60 * 60 * 1000);
}

export const redemarrer = () => installAndRestart().catch(() => {});
