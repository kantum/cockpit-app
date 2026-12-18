import { expect, open, test } from "nsh/test";

const ETAT = {
  date: "2026-12-19",
  parStatut: { démo: 1 },
  aFaire: {
    appels: [
      {
        slug: "plomberie-test",
        nom: "Plomberie Test",
        statut: "démo",
        ville: "Cormeilles-en-Parisis",
        telephone: "06 12 34 56 78",
        metier: "Plombier",
        consigne: null,
      },
    ],
    emailsAValider: [],
    reponses: [],
    demandes: [],
    actionsDues: [],
    consignes: [],
  },
  emailsEnAttente: [],
  fiches: [],
  workflows: {},
};

test("on peut répondre en texte libre sur un appel, la consigne part vers l'API", async () => {
  const app = await open("./App.tsx", {
    platform: "ios",
    width: 390,
    height: 844,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: ETAT },
      "GET https://cockpit.durot.co/api/notifications": {
        body: { serveur: "https://ntfy.sh", sujet: null },
      },
      "POST https://cockpit.durot.co/api/consignes": { body: { ok: true } },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.waitFor("text:Plomberie Test");
  await app.waitFor("label:Réponse en texte libre");
  await app.type("label:Réponse en texte libre", "J'attends son retour, rappeler lundi.");
  await app.press("role:button[Envoyer la consigne]");
  await app.waitUntil(() => app.requests().some((r) => r.method === "POST"));
  const post = app.requests().find((r) => r.method === "POST");
  expect(post?.url).toBe("https://cockpit.durot.co/api/consignes");
  expect(JSON.parse(post?.body ?? "{}")).toEqual({
    cible: "appel:plomberie-test",
    texte: "J'attends son retour, rappeler lundi.",
  });
  await app.waitUntil(() => app.value("label:Réponse en texte libre") === "");
});
