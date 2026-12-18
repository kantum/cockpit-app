import { appInfo, platform, signal } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart, installOnQuit } from "nsh/updater";

export const majPrete = signal<string | null>(null);
let enCours = false;

// Les builds locaux gardent la version brute de nsh.json (0.1.0, build 1) ;
// la CI publie les releases en 0.4.N, build 300+N. Sans ce garde, un build
// local, plus récent que la dernière release, serait remplacé par celle-ci.
function isLocalBuild(): boolean {
  const info = appInfo();
  return info.development || (info.version === "0.1.0" && info.build === 1);
}

export async function verifierMaj() {
  if (platform.os !== "macos" || isLocalBuild() || enCours || majPrete()) return;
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
