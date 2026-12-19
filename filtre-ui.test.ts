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

test("mod+f filtre l'onglet courant avec un champ par-dessus", async () => {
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
  await app.waitFor("label:Filtrer cet onglet");
  await app.type("label:Filtrer cet onglet", "ble");
  await app.waitFor("text:Garage Martin", { state: "gone" });
  expect(app.texts()).toContain("Blé d'or");
  await app.keyboard.press("escape");
  await app.waitFor("label:Filtrer cet onglet", { state: "gone" });
  await app.waitFor("text:Garage Martin");
});
