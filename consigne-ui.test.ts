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
        motif: "Site absent",
        liens: [
          { type: "telephone", label: "Appeler", url: "tel:+33612345678" },
          { type: "demo", label: "Démo", url: "https://demo-test.durotweb.fr" },
        ],
        parcours: {
          etapes: [{ id: "demo", label: "Démo en ligne", etat: "en-cours", detail: null }],
          suivante: "relue",
        },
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
      "POST https://cockpit.durot.co/api/appels/plomberie-test": { body: { ok: true } },
    },
  });
  await app.waitFor("role:tab[À faire]");
  await app.waitFor("text:Plomberie Test");
  await app.waitFor("label:Réponse en texte libre");
  expect(app.shows("text:Écris ce qui s'est passé, l'email obtenu, ou quand rappeler…")).toBe(true);
  expect(app.shows("text:Note, ou email obtenu")).toBe(false);

  // Hiérarchie : contexte et pipeline au-dessus, puis les boutons de contexte,
  // l'input de texte, et enfin les boutons de classement.
  const y = (selecteur: string) => app.layout(selecteur)?.y ?? 0;
  expect(y("text:Plomberie Test")).toBeLessThan(y("text:Site absent"));
  expect(y("text:Site absent")).toBeLessThan(y("text:Étape 1/1 : Démo en ligne"));
  expect(y("text:Étape 1/1 : Démo en ligne")).toBeLessThan(y("role:button[Appeler]"));
  expect(y("role:button[Appeler]")).toBeLessThan(y("label:Réponse en texte libre"));
  expect(y("label:Réponse en texte libre")).toBeLessThan(y("role:button[Email obtenu]"));

  await app.type("label:Réponse en texte libre", "J'attends son retour, rappeler lundi.");
  await app.press("role:button[Envoyer à l'agent]");
  await app.waitUntil(() => app.requests().some((r) => r.url.endsWith("/api/consignes")));
  const post = app.requests().find((r) => r.url.endsWith("/api/consignes"));
  expect(post?.url).toBe("https://cockpit.durot.co/api/consignes");
  expect(JSON.parse(post?.body ?? "{}")).toEqual({
    cible: "appel:plomberie-test",
    texte: "J'attends son retour, rappeler lundi.",
  });
  await app.waitUntil(() => app.value("label:Réponse en texte libre") === "");

  await app.type("label:Réponse en texte libre", "contact@plomberie.fr");
  await app.press("role:button[Email obtenu]");
  await app.waitUntil(() => app.requests().some((r) => r.url.endsWith("/api/appels/plomberie-test")));
  const appel = app.requests().find((r) => r.url.endsWith("/api/appels/plomberie-test"));
  expect(JSON.parse(appel?.body ?? "{}")).toEqual({ resultat: "email", email: "contact@plomberie.fr" });
});

test("j et k passent d'une carte à l'autre", async () => {
  const etat = {
    ...ETAT,
    aFaire: {
      ...ETAT.aFaire,
      appels: [
        { ...ETAT.aFaire.appels[0], slug: "un", nom: "Un" },
        { ...ETAT.aFaire.appels[0], slug: "deux", nom: "Deux" },
      ],
    },
  };
  const app = await open("./App.tsx", {
    platform: "macos",
    width: 900,
    height: 700,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: etat },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
    },
  });
  await app.waitFor("text:Deux");
  await app.keyboard.press("j");
  await app.keyboard.press("j");
  await app.keyboard.press("k");
  expect(app.texts()).toContain("Un");
});

test("une tâche déjà répondue passe après les autres et masque son champ", async () => {
  const etat = {
    ...ETAT,
    aFaire: {
      ...ETAT.aFaire,
      appels: [
        {
          ...ETAT.aFaire.appels[0],
          slug: "deja-repondu",
          nom: "Déjà répondu",
          consigne: {
            fichier: "consignes/x.md",
            cible: "appel:deja-repondu",
            statut: "à-traiter",
            texte: "J'attends son retour.",
          },
        },
        { ...ETAT.aFaire.appels[0], slug: "a-traiter", nom: "À traiter" },
      ],
    },
  };
  const app = await open("./App.tsx", {
    platform: "ios",
    width: 390,
    height: 844,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: etat },
      "GET https://cockpit.durot.co/api/notifications": {
        body: { serveur: "https://ntfy.sh", sujet: null },
      },
    },
  });
  await app.waitFor("text:À traiter");
  await app.waitFor("text:Envoyée à l'agent");
  expect(app.count("label:Réponse en texte libre")).toBe(1);
  const premier = app.layout("text:À traiter");
  const second = app.layout("text:Déjà répondu");
  expect((premier?.y ?? 0) < (second?.y ?? 0)).toBe(true);
  expect(app.shows("text:J'attends son retour.")).toBe(true);
});
