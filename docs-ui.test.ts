import { expect, open, test } from "nsh/test";

const ETAT = {
  date: "2026-12-18",
  parStatut: {},
  aFaire: { appels: [], emailsAValider: [], reponses: [], demandes: [], actionsDues: [] },
  emailsEnAttente: [],
  fiches: [],
  workflows: {},
};

const ENTREES = [
  { chemin: "AGENTS.md", titre: "Accueil", section: "presentation" },
  { chemin: "README.md", titre: "README", section: "presentation" },
  { chemin: "docs/guide.md", titre: "guide", section: "docs" },
  { chemin: "docs/skills/devops/SKILL.md", titre: "SKILL", section: "skills" },
];

const DOC_ACCUEIL = `# Accueil

Intro du document.

## Règles

${Array.from({ length: 40 }, (_, i) => `Paragraphe ${i + 1} avec du texte pour allonger la page.`).join("\n\n")}

## Conclusion

Fin du document.
`;

function reseau(largeur: number) {
  return {
    platform: "ios" as const,
    width: largeur,
    height: 800,
    storage: { "jeton-access": "jeton-test" },
    network: {
      "GET https://cockpit.durot.co/api/etat": { body: ETAT },
      "GET https://cockpit.durot.co/api/notifications": { body: { serveur: "https://ntfy.sh", sujet: null } },
      "GET https://cockpit.durot.co/api/docs": { body: { entrees: ENTREES } },
      "GET https://cockpit.durot.co/api/docs/fichier?chemin=AGENTS.md": {
        body: { chemin: "AGENTS.md", titre: "Accueil", markdown: DOC_ACCUEIL },
      },
      "GET https://cockpit.durot.co/api/docs/fichier?chemin=docs%2Fguide.md": {
        body: { chemin: "docs/guide.md", titre: "Guide", markdown: "# Guide\n\n## Partie A\n\nTexte A.\n" },
      },
    },
  };
}

test("Docs en large : arbre de fichiers à gauche, sommaire cliquable à droite", async () => {
  const app = await open("./App.tsx", reseau(1200));
  await app.waitFor("role:tab[À faire]");
  await app.press("role:tab[Docs]");

  await app.waitFor("text:Intro du document.");
  const arbre = app.accessibility("role:tree[Fichiers]");
  expect(arbre?.children.map((n) => n.label)).toContain("docs");
  expect(arbre?.children.find((n) => n.label === "Accueil")?.selected).toBe(true);

  await app.waitFor("role:button[Conclusion]");
  const avant = app.layout("text:Fin du document.");
  expect(avant?.clipped).toBe(true);
  await app.press("role:button[Conclusion]");
  await app.waitUntil(() => {
    const layout = app.layout("text:Fin du document.");
    return !!layout && !layout.clipped && layout.y < 750;
  });

  await app.press("role:treeitem[guide]");
  await app.waitFor("text:Texte A.");
  await app.waitFor("role:button[Partie A]");
});

test("Docs en compact : liste puis document avec retour", async () => {
  const app = await open("./App.tsx", reseau(900));
  await app.waitFor("role:tab[À faire]");
  await app.press("role:tab[Docs]");
  await app.waitFor("text:4 documents");
  expect(app.accessibility("role:tree[Fichiers]")).toBeNull();

  await app.press("text:Accueil");
  await app.waitFor("text:Intro du document.");
  await app.press("role:button[‹ Documents]");
  await app.waitFor("text:4 documents");
});
