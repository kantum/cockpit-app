import { expect, open, test } from "nsh/test";

const carte = (slug: string, nom: string, mode: "email" | "message" = "message") => ({
  slug,
  nom,
  statut: "démo",
  ville: "Cormeilles-en-Parisis",
  metier: "Plombier",
  demo_url: "https://demo-test.durotweb.fr",
  fichier: `2026-12-19-${slug}-premier-contact.md`,
  mode,
  destinataire: mode === "email" ? "contact@test.fr" : "06 12 34 56 78",
  objet: null,
  message: `Bonjour ${nom}, voici votre site.`,
  expire: mode === "message" ? "2026-12-26" : null,
  mobile: "+33612345678",
  version: "v1",
  controle: { date: "2026-12-19", remarques: ["Tarifs à confirmer."] },
  consigne: null,
});
const aFaire = {
  aValider: [carte("plomberie-test", "Plomberie Test")],
  enPreparation: [{ slug: "fixe", nom: "Fixe", statut: "démo", raison: "mis de côté : ni mobile ni email" }],
  enAttente: [],
  appels: [],
  emailsAValider: [],
  reponses: [],
  demandes: [],
  actionsDues: [],
  consignes: [],
};
const ETAT = {
  date: "2026-12-19",
  parStatut: { démo: 1 },
  aFaire,
  emailsEnAttente: [],
  fiches: [],
  workflows: {},
};

const ouvrir = (etat: unknown, platform: "ios" | "macos" = "ios") =>
  open("./App.tsx", {
    platform,
    width: platform === "ios" ? 390 : 900,
    height: 844,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: etat },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
      "POST https://cockpit.durot.co/api/consignes": { body: { ok: true } },
      "POST https://cockpit.durot.co/api/messages/2026-12-19-plomberie-test-premier-contact.md": {
        body: { ok: true },
      },
    },
  });

test("la carte montre la démo, le message, et envoie la correction demandée", async () => {
  const app = await ouvrir(ETAT);
  await app.waitFor("text:Plomberie Test");
  await app.waitFor("text:Bonjour Plomberie Test, voici votre site.");
  expect(app.shows("text:WhatsApp ou SMS au 06 12 34 56 78")).toBe(true);
  expect(app.shows("text:Fixe : mis de côté : ni mobile ni email")).toBe(true);
  expect(app.shows("text:Site testé et relu le 2026-12-19")).toBe(true);
  expect(app.shows("text:À vérifier : Tarifs à confirmer.")).toBe(true);
  expect(app.count("role:button[Ouvrir la démo]")).toBe(1);
  expect(app.count("role:button[Envoyer par WhatsApp]")).toBe(1);
  expect(app.count("role:button[Envoyer par SMS]")).toBe(1);

  await app.type("label:Réponse en texte libre", "Plus court.");
  await app.press("role:button[Demander la correction]");
  await app.waitUntil(() => app.requests().some((r) => r.url.endsWith("/api/consignes")));
  const post = app.requests().find((r) => r.url.endsWith("/api/consignes"));
  expect(JSON.parse(post?.body ?? "{}")).toEqual({
    cible: "email:2026-12-19-plomberie-test-premier-contact.md",
    texte: "Plus court.",
  });
});

test("un email n'offre qu'un bouton d'envoi", async () => {
  const app = await ouvrir({ ...ETAT, aFaire: { ...aFaire, aValider: [carte("mail", "Mail", "email")] } });
  await app.waitFor("role:button[Valider et envoyer]");
  expect(app.count("role:button[Envoyer par WhatsApp]")).toBe(0);
});

test("j et k passent d'une carte à l'autre", async () => {
  const app = await ouvrir(
    { ...ETAT, aFaire: { ...aFaire, aValider: [carte("un", "Un"), carte("deux", "Deux")] } },
    "macos",
  );
  await app.waitFor("text:Deux");
  await app.keyboard.press("j");
  await app.keyboard.press("j");
  await app.keyboard.press("k");
  expect(app.texts()).toContain("Un");
});

test("une carte à corriger passe après les autres et ne peut plus être envoyée", async () => {
  const corriger = {
    ...carte("deja", "Déjà commenté"),
    consigne: { fichier: "consignes/x.md", cible: "email:x", statut: "à-traiter", texte: "Plus court." },
  };
  const app = await ouvrir({ ...ETAT, aFaire: { ...aFaire, aValider: [corriger, carte("neuf", "Neuf")] } });
  await app.waitFor("text:Neuf");
  await app.waitFor("text:Envoyée à l'agent");
  expect(app.count("role:button[Envoyer par WhatsApp]")).toBe(1);
  expect((app.layout("text:Neuf")?.y ?? 0) < (app.layout("text:Déjà commenté")?.y ?? 0)).toBe(true);
});
