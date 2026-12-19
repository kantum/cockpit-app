import { type App, expect, open, test } from "nsh/test";

const ETAT = {
  date: "2026-12-18",
  parStatut: {},
  aFaire: { appels: [], emailsAValider: [], reponses: [], demandes: [], actionsDues: [] },
  emailsEnAttente: [],
  fiches: [],
  workflows: {},
};

function highlighted(app: App): string | null {
  const list = app.accessibility("role:listbox[Raccourcis clavier]");
  if (!list) return null;
  for (const node of list.children) {
    if (node.role !== "option" || !node.label) continue;
    if (app.viewStyle(`role:option[${node.label}]`)?.backgroundColor) return node.label;
  }
  return null;
}

test("Ctrl+N et Ctrl+P naviguent dans la palette des raccourcis", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: ETAT },
      "GET https://cockpit.durot.co/api/notifications": {
        body: { serveur: "https://ntfy.sh", sujet: null },
      },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.keyboard.press("shift+/");
  await app.waitFor("role:dialog[Raccourcis clavier]");
  await app.waitUntil(() => highlighted(app) === "À faire");

  await app.keyboard.press("ctrl+n");
  await app.waitUntil(() => highlighted(app) === "Prospects");

  await app.keyboard.press("ctrl+p");
  await app.waitUntil(() => highlighted(app) === "À faire");

  await app.keyboard.press("ctrl+p");
  await app.waitUntil(() => highlighted(app) === "Afficher les raccourcis");

  await app.type("label:Filtrer les raccourcis", "pros");
  await app.waitUntil(() => highlighted(app) === "Prospects");

  await app.keyboard.press("ctrl+p");
  await app.waitUntil(() => highlighted(app) === "Prospects");
  expect(app.texts()).toContain("Prospects");
});

test("Cmd+} et Cmd+{ passent à l'onglet suivant et précédent", async () => {
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": {
        body: {
          date: "2026-12-19",
          parStatut: {},
          aFaire: { appels: [], emailsAValider: [], reponses: [], demandes: [], actionsDues: [] },
          emailsEnAttente: [],
          fiches: [],
          workflows: {},
        },
      },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.keyboard.press("mod+shift+]");
  await app.waitUntil(() => app.accessibility("role:tab[Prospects]")?.selected === true);
  await app.keyboard.press("mod+shift+[");
  await app.waitUntil(() => app.accessibility("role:tab[À faire]")?.selected === true);
  await app.keyboard.press("mod+shift+[");
  await app.waitUntil(() => app.accessibility("role:tab[Docs]")?.selected === true);
});
