import { describe, expect, test } from "nsh/test";
import {
  construireArbre,
  dossiersParents,
  type EntreeDoc,
  estCheminDoc,
  estCheminLocal,
  grouperParSection,
  nomDoc,
  resoudreLien,
  sansFrontmatter,
  sectionDe,
  titreDoc,
} from "./documents";

describe("estCheminDoc", () => {
  test("accepte les chemins Markdown des dossiers autorisés", () => {
    expect(estCheminDoc("AGENTS.md")).toBe(true);
    expect(estCheminDoc("README.md")).toBe(true);
    expect(estCheminDoc("docs/guide.md")).toBe(true);
    expect(estCheminDoc("crm/2026/client.md")).toBe(true);
    expect(estCheminDoc("decisions/adr-001.md")).toBe(true);
    expect(estCheminDoc("journal/2026-01-01.md")).toBe(true);
    expect(estCheminDoc("finance/budget.md")).toBe(true);
    expect(estCheminDoc("docs/skills/revue/SKILL.md")).toBe(true);
  });

  test("refuse les traversées, chemins absolus et caractères douteux", () => {
    expect(estCheminDoc("")).toBe(false);
    expect(estCheminDoc("/docs/guide.md")).toBe(false);
    expect(estCheminDoc("docs/../AGENTS.md")).toBe(false);
    expect(estCheminDoc("../README.md")).toBe(false);
    expect(estCheminDoc("docs/./guide.md")).toBe(false);
    expect(estCheminDoc("docs//guide.md")).toBe(false);
    expect(estCheminDoc("docs\\guide.md")).toBe(false);
    expect(estCheminDoc("docs/guide.md?x=1")).toBe(false);
    expect(estCheminDoc("docs/guide.md#ancre")).toBe(false);
    expect(estCheminDoc("docs/guide%20x.md")).toBe(false);
    expect(estCheminDoc("docs/guide x.md")).toBe(false);
    expect(estCheminDoc("docs/guide\n.md")).toBe(false);
    expect(estCheminDoc("docs/\u0000guide.md")).toBe(false);
    expect(estCheminDoc("docs/.cache/guide.md")).toBe(false);
    expect(estCheminDoc(".git/config.md")).toBe(false);
    expect(estCheminDoc(".claude/autre.md")).toBe(false);
    expect(estCheminDoc(".claude/skills/revue/SKILL.md")).toBe(false);
    expect(estCheminDoc(".opencode/skills/revue/SKILL.md")).toBe(false);
  });

  test("refuse les extensions, dossiers et longueurs invalides", () => {
    expect(estCheminDoc("docs/guide.txt")).toBe(false);
    expect(estCheminDoc("docs/guide.MD")).toBe(false);
    expect(estCheminDoc("docs/.md")).toBe(false);
    expect(estCheminDoc("docs/")).toBe(false);
    expect(estCheminDoc("guide.md")).toBe(false);
    expect(estCheminDoc("autre/guide.md")).toBe(false);
    expect(estCheminDoc(`docs/${"a".repeat(400)}.md`)).toBe(false);
    expect(estCheminDoc(null as unknown as string)).toBe(false);
    expect(estCheminDoc(undefined as unknown as string)).toBe(false);
  });
});

describe("sectionDe", () => {
  test("range les skills de docs/skills dans leur section", () => {
    expect(sectionDe("docs/skills/devops/SKILL.md")).toBe("skills");
    expect(sectionDe("docs/cockpit.md")).toBe("docs");
    expect(sectionDe("AGENTS.md")).toBe("presentation");
    expect(sectionDe("inconnu/x.md")).toBe("autre");
  });
});

describe("nomDoc", () => {
  test("utilise le titre des documents de présentation", () => {
    expect(nomDoc("AGENTS.md")).toBe("Accueil");
    expect(nomDoc("README.md")).toBe("README");
  });

  test("prend sinon le nom du fichier sans .md", () => {
    expect(nomDoc("docs/guide.md")).toBe("guide");
    expect(nomDoc("crm/2026/client.md")).toBe("client");
    expect(nomDoc("journal/2026/01/note.v2.md")).toBe("note.v2");
  });
});

describe("sansFrontmatter", () => {
  test("retire un frontmatter en LF ou CRLF, avec ou sans BOM", () => {
    expect(sansFrontmatter("---\ntitle: Guide\n---\n# Guide\n")).toBe("# Guide\n");
    expect(sansFrontmatter("\uFEFF---\r\ntitle: Guide\r\n---\r\nCorps\r\n")).toBe("Corps\r\n");
    expect(sansFrontmatter("---\ntitle: Guide\n---")).toBe("");
  });

  test("laisse intact un texte sans frontmatter", () => {
    expect(sansFrontmatter("# Guide\n\n---\n\nfin\n")).toBe("# Guide\n\n---\n\nfin\n");
    expect(sansFrontmatter("---\njuste un séparateur\n")).toBe("---\njuste un séparateur\n");
    expect(sansFrontmatter("")).toBe("");
  });
});

describe("titreDoc", () => {
  test("préfère le premier titre Markdown, en retirant le formatage", () => {
    expect(titreDoc("docs/guide.md", "---\ntitle: Guide FM\n---\n# **Guide** `Markdown`\n")).toBe("Guide Markdown");
    expect(titreDoc("docs/guide.md", "Intro\n\n# Titre principal ##\n\nTexte\n")).toBe("Titre principal");
    expect(titreDoc("docs/guide.md", "---\n# commentaire\n---\n# Vrai titre\n")).toBe("Vrai titre");
  });

  test("se replie sur le frontmatter (title, titre, nom)", () => {
    expect(titreDoc("docs/guide.md", '---\ntitle: "Mon guide"\n---\nCorps\n')).toBe("Mon guide");
    expect(titreDoc("docs/guide.md", "---\ntitre: 'Guide en français'\n---\nCorps\n")).toBe("Guide en français");
    expect(titreDoc("docs/guide.md", "---\nnom: Guide du nom\n---\nCorps\n")).toBe("Guide du nom");
    expect(titreDoc("docs/guide.md", "---\ntitle: Guide FM\ntitre: Autre\n---\nCorps\n")).toBe("Guide FM");
  });

  test("se replie sur le nom du fichier", () => {
    expect(titreDoc("crm/2026/client.md", "Juste du texte\n")).toBe("client");
    expect(titreDoc("AGENTS.md", "")).toBe("Accueil");
    expect(titreDoc("docs/guide.md", "#   \n")).toBe("guide");
    expect(titreDoc("docs/guide.md", "---\ntitle:   \n---\nCorps\n")).toBe("guide");
  });

  test("ignore les titres dans les blocs de code", () => {
    expect(titreDoc("docs/guide.md", "```sh\n# pas un titre\n```\n\n# Vrai titre\n")).toBe("Vrai titre");
    expect(titreDoc("docs/guide.md", "~~~md\n# pas un titre\n~~~\n")).toBe("guide");
    expect(titreDoc("docs/guide.md", "---\ntitle: Guide FM\n---\n```\n# code\n```\n")).toBe("Guide FM");
  });
});

describe("construireArbre", () => {
  const entree = (chemin: string, titre = nomDoc(chemin)): EntreeDoc => ({
    chemin,
    titre,
    section: sectionDe(chemin),
  });

  test("construit une hiérarchie de dossiers et de fichiers ordonnée", () => {
    const arbre = construireArbre([
      entree("docs/skills/devops/SKILL.md", "SKILL"),
      entree("crm/prospects/boulangerie.md", "boulangerie"),
      entree("README.md"),
      entree("docs/cockpit.md", "cockpit"),
      entree("AGENTS.md", "Accueil"),
      entree("finance/budget.md", "budget"),
      entree("docs/skills/creation/SKILL.md", "SKILL"),
    ]);
    expect(arbre.map((n) => n.id)).toEqual(["AGENTS.md", "README.md", "docs", "crm", "finance"]);
    expect(arbre[0]).toEqual({ id: "AGENTS.md", label: "Accueil" });
    const docs = arbre[2];
    expect(docs.children?.map((n) => n.id)).toEqual(["docs/skills", "docs/cockpit.md"]);
    const skills = docs.children?.[0];
    expect(skills?.children?.map((n) => n.id)).toEqual(["docs/skills/creation", "docs/skills/devops"]);
    expect(skills?.children?.[0].children?.[0]).toEqual({
      id: "docs/skills/creation/SKILL.md",
      label: "SKILL",
    });
    const crm = arbre[3];
    expect(crm.children?.[0].children?.[0].id).toBe("crm/prospects/boulangerie.md");
  });

  test("gère un arbre vide", () => {
    expect(construireArbre([])).toEqual([]);
  });
});

describe("dossiersParents", () => {
  test("donne tous les dossiers à déplier jusqu'au fichier", () => {
    expect(dossiersParents("docs/skills/devops/SKILL.md")).toEqual(["docs", "docs/skills", "docs/skills/devops"]);
    expect(dossiersParents("AGENTS.md")).toEqual([]);
  });
});

describe("grouperParSection", () => {
  const entree = (chemin: string, section: string): EntreeDoc => ({
    chemin,
    titre: nomDoc(chemin),
    section,
  });

  test("garde l'ordre des sections et omet les sections vides", () => {
    const groupes = grouperParSection([
      entree("crm/client.md", "crm"),
      entree("journal/2026.md", "journal"),
      entree("AGENTS.md", "presentation"),
      entree("README.md", "presentation"),
      entree("docs/guide.md", "docs"),
      entree("notes.md", "autre"),
    ]);
    expect(groupes.map((g) => g.id)).toEqual(["presentation", "docs", "crm", "journal", "autre"]);
    expect(groupes.map((g) => g.label)).toEqual(["Présentation", "Docs", "CRM", "Journal", "Autres"]);
    expect(groupes[0].docs.map((d) => d.chemin)).toEqual(["AGENTS.md", "README.md"]);
    expect(groupes[4].docs.map((d) => d.chemin)).toEqual(["notes.md"]);
  });

  test("conserve l'ordre des documents dans chaque section et gère le vide", () => {
    const groupes = grouperParSection([
      entree("docs/b.md", "docs"),
      entree("docs/a.md", "docs"),
      entree("docs/bis/c.md", "docs"),
    ]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].id).toBe("docs");
    expect(groupes[0].docs.map((d) => d.chemin)).toEqual(["docs/b.md", "docs/a.md", "docs/bis/c.md"]);
    expect(grouperParSection([])).toEqual([]);
  });
});

describe("resoudreLien", () => {
  test("reconnaît les liens externes et ignore ancres et vides", () => {
    expect(resoudreLien("docs/guide.md", "https://example.com/a")).toEqual({
      type: "externe",
      url: "https://example.com/a",
    });
    expect(resoudreLien("docs/guide.md", "  mailto:equipe@durot.co  ")).toEqual({
      type: "externe",
      url: "mailto:equipe@durot.co",
    });
    expect(resoudreLien("docs/guide.md", "tel:+33123456789")).toEqual({
      type: "externe",
      url: "tel:+33123456789",
    });
    expect(resoudreLien("docs/guide.md", "HTTPS://EXAMPLE.COM")).toEqual({
      type: "externe",
      url: "HTTPS://EXAMPLE.COM",
    });
    expect(resoudreLien("docs/guide.md", "slack://open")).toEqual({
      type: "externe",
      url: "slack://open",
    });
    expect(resoudreLien("docs/guide.md", "#section")).toBeNull();
    expect(resoudreLien("docs/guide.md", "")).toBeNull();
    expect(resoudreLien("docs/guide.md", "   ")).toBeNull();
    expect(resoudreLien("docs/guide.md", "?q=1")).toBeNull();
  });

  test("résout les liens relatifs et absolus depuis le document courant", () => {
    expect(resoudreLien("docs/guide.md", "autre.md")).toEqual({
      type: "doc",
      chemin: "docs/autre.md",
    });
    expect(resoudreLien("docs/guide.md", "./sous/page.md")).toEqual({
      type: "doc",
      chemin: "docs/sous/page.md",
    });
    expect(resoudreLien("docs/guide.md", "../crm/client.md")).toEqual({
      type: "doc",
      chemin: "crm/client.md",
    });
    expect(resoudreLien("docs/guide.md", "/docs/autre.md")).toEqual({
      type: "doc",
      chemin: "docs/autre.md",
    });
    expect(resoudreLien("docs/guide.md", "autre.md#partie")).toEqual({
      type: "doc",
      chemin: "docs/autre.md",
    });
    expect(resoudreLien("docs/guide.md", "autre.md?v=2#partie")).toEqual({
      type: "doc",
      chemin: "docs/autre.md",
    });
    expect(resoudreLien("docs/guide.md", "a%2Eb.md")).toEqual({
      type: "doc",
      chemin: "docs/a.b.md",
    });
    expect(resoudreLien("docs/sous/page.md", "../../README.md")).toEqual({
      type: "doc",
      chemin: "README.md",
    });
  });

  test("essaie .md, README.md puis AGENTS.md pour un lien sans extension", () => {
    expect(resoudreLien("docs/guide.md", "sous/page")).toEqual({
      type: "doc",
      chemin: "docs/sous/page.md",
    });
    expect(resoudreLien("docs/guide.md", "../crm/client")).toEqual({
      type: "doc",
      chemin: "crm/client.md",
    });
    expect(resoudreLien("crm/client.md", "../docs")).toEqual({
      type: "doc",
      chemin: "docs/README.md",
    });
    expect(
      resoudreLien("docs/guide.md", "dossier", new Set(["docs/dossier/README.md", "docs/dossier/AGENTS.md"])),
    ).toEqual({ type: "doc", chemin: "docs/dossier/README.md" });
    expect(resoudreLien("docs/guide.md", "dossier", new Set(["docs/dossier/AGENTS.md"]))).toEqual({
      type: "doc",
      chemin: "docs/dossier/AGENTS.md",
    });
  });

  test("refuse les cibles inconnues, hors racine ou interdites", () => {
    expect(resoudreLien("docs/guide.md", "inexistant.md", new Set(["docs/autre.md"]))).toBeNull();
    expect(resoudreLien("docs/guide.md", "dossier", new Set(["docs/autre.md"]))).toBeNull();
    expect(resoudreLien("docs/guide.md", "../../AGENTS.md")).toBeNull();
    expect(resoudreLien("docs/guide.md", "../../secret.md")).toBeNull();
    expect(resoudreLien("docs/guide.md", "autre.md", new Set(["docs/autre.md"]))).toEqual({
      type: "doc",
      chemin: "docs/autre.md",
    });
    expect(resoudreLien("docs/guide.md", "docs/autre.md", new Set())).toBeNull();
    expect(resoudreLien("docs/guide.md", "a%2Eb.md", new Set(["docs/a.b.md"]))).toEqual({
      type: "doc",
      chemin: "docs/a.b.md",
    });
  });
});

describe("estCheminLocal", () => {
  test("accepte en local les Markdown de la racine, consignes/ et workflows/", () => {
    expect(estCheminLocal("NOTES.md")).toBe(true);
    expect(estCheminLocal("consignes/README.md")).toBe(true);
    expect(estCheminLocal("workflows/nuit-prospection.md")).toBe(true);
    expect(estCheminLocal("docs/guide.md")).toBe(true);
  });

  test("garde les refus de sécurité", () => {
    expect(estCheminLocal("../NOTES.md")).toBe(false);
    expect(estCheminLocal(".claude/x.md")).toBe(false);
    expect(estCheminLocal("autre/guide.md")).toBe(false);
    expect(estCheminLocal("NOTES.txt")).toBe(false);
  });
});
