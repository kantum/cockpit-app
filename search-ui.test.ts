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

function highlighted(app: App): string | null {
  const list = app.accessibility("role:listbox[Résultats de recherche]");
  if (!list) return null;
  for (const node of list.children) {
    if (node.role !== "option" || !node.label) continue;
    if (app.viewStyle(`role:option[${node.label}]`)?.backgroundColor) return node.label;
  }
  return null;
}

test("mod+k ouvre la recherche, filtre par type et ouvre un document", async () => {
  const app = await open("./App.tsx", {
    platform: "ios",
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
  const inputTop = app.layout("label:Rechercher partout")?.y ?? 0;
  const filterTop = app.layout("label:Filtrer : Tout")?.y ?? 0;
  const listTop = app.layout("role:listbox[Résultats de recherche]")?.y ?? 0;
  expect(inputTop).toBeLessThan(filterTop);
  expect(filterTop).toBeLessThan(listTop);
  const dialogTop = app.layout("id:recherche")?.y;

  await app.type("label:Rechercher partout", "recherche globale");
  await app.waitUntil(() => optionLabels(app).includes("Cockpit"));
  await app.waitUntil(() => highlighted(app) === "Cockpit");

  await app.press("label:Filtrer : Prospects");
  await app.clear("label:Rechercher partout");
  await app.type("label:Rechercher partout", "boulangerie");
  await app.waitUntil(() => optionLabels(app).includes("Boulangerie Test"));
  expect(optionLabels(app)).toEqual(["Boulangerie Test"]);
  await app.waitUntil(() => highlighted(app) === "Boulangerie Test");
  expect(app.layout("id:recherche")?.y).toBe(dialogTop);

  await app.press("label:Filtrer : Docs");
  await app.clear("label:Rechercher partout");
  await app.type("label:Rechercher partout", "recherche globale");
  await app.waitUntil(() => optionLabels(app).includes("Cockpit"));
  expect(optionLabels(app)).toEqual(["Cockpit"]);
  await app.waitUntil(() => highlighted(app) === "Cockpit");
  await app.keyboard.press("enter");
  await app.waitFor("role:dialog[Recherche]", { state: "gone" });
  await app.waitFor("text:La recherche globale est en haut.");
});

test("les raccourcis Emacs éditent la ligne de recherche", async () => {
  const app = await open("./App.tsx", {
    platform: "ios",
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
  const champ = "label:Rechercher partout";

  await app.type(champ, "bonjour le monde");
  await app.keyboard.press("ctrl+w");
  await app.waitUntil(() => app.value(champ) === "bonjour le ");
  await app.keyboard.press("ctrl+y");
  await app.waitUntil(() => app.value(champ) === "bonjour le monde");
  await app.keyboard.press("ctrl+u");
  await app.waitUntil(() => app.value(champ) === "");
  await app.keyboard.press("ctrl+/");
  await app.waitUntil(() => app.value(champ) === "bonjour le monde");

  await app.keyboard.press("ctrl+a");
  await app.keyboard.press("ctrl+k");
  await app.waitUntil(() => app.value(champ) === "");
  await app.keyboard.press("ctrl+/");
  await app.waitUntil(() => app.value(champ) === "bonjour le monde");
});

test("Ctrl+C ferme la recherche et l'aide", async () => {
  const app = await open("./App.tsx", {
    platform: "ios",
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
  await app.keyboard.press("ctrl+c");
  await app.waitFor("role:dialog[Recherche]", { state: "gone" });

  await app.keyboard.press("shift+/");
  await app.waitFor("role:dialog[Raccourcis clavier]");
  await app.keyboard.press("ctrl+c");
  await app.waitFor("role:dialog[Raccourcis clavier]", { state: "gone" });
});

test("deux espaces séparent la requête du tag de filtre", async () => {
  const app = await open("./App.tsx", {
    platform: "ios",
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

  await app.type("label:Rechercher partout", "site  docs");
  await app.waitUntil(() => optionLabels(app).includes("Tarifs"));
  expect(optionLabels(app)).toEqual(["Tarifs"]);

  await app.clear("label:Rechercher partout");
  await app.type("label:Rechercher partout", "site  prospects");
  await app.waitUntil(() => optionLabels(app).includes("Boulangerie Test"));
  expect(optionLabels(app)).toEqual(["Boulangerie Test"]);

  await app.clear("label:Rechercher partout");
  await app.type("label:Rechercher partout", "site  inconnu");
  await app.waitUntil(() => app.texts().some((text) => text.includes("Tag inconnu")));
  expect(optionLabels(app)).toEqual([]);
});
