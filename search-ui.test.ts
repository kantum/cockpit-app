import { type App, expect, open, test } from "nsh/test";

const ETAT = {
  date: "2026-12-18",
  parStatut: {},
  aFaire: { appels: [], emailsAValider: [], reponses: [], demandes: [], actionsDues: [] },
  emailsEnAttente: [],
  fiches: [
    {
      slug: "boulangerie-test",
      nom: "Boulangerie Test",
      statut: "démo",
      ville: "Cormeilles-en-Parisis",
      metier: "Boulangerie",
      motif: "Site absent",
    },
  ],
  workflows: {},
};

const DOCS = {
  docs: [
    { chemin: "AGENTS.md", markdown: "# Accueil\n\nLe harness de l'agence.\n" },
    { chemin: "docs/cockpit.md", markdown: "# Cockpit\n\nLe tableau de bord.\n\nLa recherche globale est en haut.\n" },
    { chemin: "docs/finance/tarifs.md", markdown: "# Tarifs\n\nLes prix des sites.\n" },
  ],
};

function optionLabels(app: App): string[] {
  const list = app.accessibility("role:listbox[Résultats de recherche]");
  return list?.children.filter((node) => node.role === "option").map((node) => node.label ?? "") ?? [];
}

test("mod+k ouvre la recherche, filtre par type et ouvre un document", async () => {
  const app = await open("./App.tsx", {
    platform: "android",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: ETAT },
      "GET https://cockpit.durot.co/api/notifications": {
        body: { serveur: "https://ntfy.sh", sujet: null },
      },
      "GET https://cockpit.durot.co/api/docs/contenus": { body: DOCS },
    },
  });
  await app.waitFor("role:tab[À faire]");

  await app.keyboard.press("mod+k");
  await app.waitFor("role:dialog[Recherche]");
  await app.type("label:Rechercher partout", "recherche globale");
  await app.waitUntil(() => optionLabels(app).includes("Cockpit"));

  await app.press("label:Filtrer : Prospects");
  await app.clear("label:Rechercher partout");
  await app.type("label:Rechercher partout", "boulangerie");
  await app.waitUntil(() => optionLabels(app).includes("Boulangerie Test"));
  expect(optionLabels(app)).toEqual(["Boulangerie Test"]);

  await app.press("label:Filtrer : Docs");
  await app.clear("label:Rechercher partout");
  await app.type("label:Rechercher partout", "recherche globale");
  await app.waitUntil(() => optionLabels(app).includes("Cockpit"));
  expect(optionLabels(app)).toEqual(["Cockpit"]);
  await app.keyboard.press("enter");
  await app.waitFor("role:dialog[Recherche]", { state: "gone" });
  await app.waitFor("text:La recherche globale est en haut.");
});
