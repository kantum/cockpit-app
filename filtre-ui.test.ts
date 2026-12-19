import { expect, open, test } from "nsh/test";

const fiche = (slug: string, nom: string) => ({
  slug,
  nom,
  statut: "démo",
  ville: "Cormeilles",
  metier: "Boulangerie",
});
const ETAT = {
  date: "2026-12-19",
  parStatut: {},
  aFaire: { appels: [], emailsAValider: [], reponses: [], demandes: [], actionsDues: [] },
  emailsEnAttente: [],
  fiches: [fiche("ble-dor", "Blé d'or"), fiche("garage-martin", "Garage Martin")],
  workflows: {},
};

test("mod+f surligne les occurrences sans masquer le reste", async () => {
  const app = await open("./App.tsx", {
    platform: "ios",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: ETAT },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.press("role:tab[Prospects]");
  await app.waitFor("text:Garage Martin");
  await app.keyboard.press("mod+f");
  await app.waitFor("label:Rechercher dans la page");
  await app.type("label:Rechercher dans la page", "ble");
  await app.waitUntil(() => app.texts().includes("1/1"));
  expect(app.texts().some((t) => t.includes("Garage Martin"))).toBe(true);
  await app.keyboard.press("escape");
  await app.waitFor("label:Rechercher dans la page", { state: "gone" });
});

const ETAT_DEUX = {
  ...ETAT,
  fiches: [fiche("ble-dor", "Blé d'or"), fiche("garage-martin", "Garage Martin"), fiche("ble-noir", "Blé noir")],
};

async function ouvrirProspects() {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: ETAT_DEUX },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.press("role:tab[Prospects]");
  await app.waitFor("text:Garage Martin");
  await app.keyboard.press("mod+f");
  await app.waitFor("label:Rechercher dans la page");
  return app;
}

test("taper lettre par lettre garde toutes les lettres", async () => {
  const app = await ouvrirProspects();
  for (const lettre of "ble") await app.keyboard.press(lettre);
  await app.waitUntil(() => app.value("label:Rechercher dans la page") === "ble");
  await app.waitUntil(() => app.texts().includes("1/2"));
});

test("Ctrl+Entrée et Ctrl+Maj+Entrée passent à l'occurrence suivante et précédente", async () => {
  const app = await ouvrirProspects();
  await app.type("label:Rechercher dans la page", "ble");
  await app.waitUntil(() => app.texts().includes("1/2"));
  await app.keyboard.press("ctrl+enter");
  await app.waitUntil(() => app.texts().includes("2/2"));
  await app.keyboard.press("ctrl+shift+enter");
  await app.waitUntil(() => app.texts().includes("1/2"));
});

test("Cmd+F redonne le focus au champ", async () => {
  const app = await ouvrirProspects();
  await app.type("label:Rechercher dans la page", "ble");
  await app.press("text:Voir aussi les perdus");
  await app.keyboard.press("mod+f");
  for (const lettre of "garage") await app.keyboard.press(lettre);
  // La sélection du texte existant n'est pas reproduite par le moteur de test : on vérifie le focus.
  await app.waitUntil(() => app.value("label:Rechercher dans la page")?.endsWith("garage") === true);
});

test("Suivant avance d'une occurrence à la fois, même dans un seul bloc", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": {
        body: { ...ETAT, fiches: [fiche("ble-ble", "Blé et blé"), fiche("ble-noir", "Blé noir")] },
      },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.press("role:tab[Prospects]");
  await app.keyboard.press("mod+f");
  await app.type("label:Rechercher dans la page", "ble");
  await app.waitUntil(() => app.texts().includes("1/3"));
  await app.keyboard.press("ctrl+enter");
  await app.waitUntil(() => app.texts().includes("2/3"));
  await app.keyboard.press("ctrl+enter");
  await app.waitUntil(() => app.texts().includes("3/3"));
  await app.keyboard.press("ctrl+enter");
  await app.waitUntil(() => app.texts().includes("1/3"));
  await app.keyboard.press("ctrl+shift+enter");
  await app.waitUntil(() => app.texts().includes("3/3"));
});
