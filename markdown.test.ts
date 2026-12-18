import { describe, expect, test } from "nsh/test";
import { analyserMarkdown } from "./markdown";

describe("analyserMarkdown", () => {
  test("extrait les titres avec leurs ancres et leur texte inline", () => {
    const analyse = analyserMarkdown(
      "# **Accueil**\n\nIntro\n\n## Règles `API`\n\nTexte\n\n## Règles `API`\n\nSuite\n",
    );
    expect(analyse.titres).toEqual([
      { niveau: 1, ancre: "accueil", texte: "Accueil" },
      { niveau: 2, ancre: "règles-api", texte: "Règles API" },
      { niveau: 2, ancre: "règles-api-1", texte: "Règles API" },
    ]);
    expect(analyse.sections.map((s) => s.ancre)).toEqual(["accueil", "règles-api", "règles-api-1"]);
    expect(analyse.sections[0].document.blocks).toHaveLength(2);
  });

  test("ignore les titres dans les blocs de code", () => {
    const analyse = analyserMarkdown("```sh\n# pas un titre\n```\n\nTexte\n");
    expect(analyse.titres).toEqual([]);
    expect(analyse.sections).toHaveLength(1);
    expect(analyse.sections[0].ancre).toBeNull();
  });

  test("garde l'intro avant le premier titre dans une section sans ancre", () => {
    const analyse = analyserMarkdown("Intro\n\n# Titre\n\nCorps\n");
    expect(analyse.titres).toEqual([{ niveau: 1, ancre: "titre", texte: "Titre" }]);
    expect(analyse.sections.map((s) => s.ancre)).toEqual([null, "titre"]);
  });

  test("garde les notes de bas de page sur la dernière section", () => {
    const analyse = analyserMarkdown("# Titre\n\nTexte[^1].\n\n[^1]: Une note.\n");
    expect(analyse.sections).toHaveLength(1);
    expect(analyse.sections[0].document.footnotes).toHaveLength(1);
  });

  test("gère un document sans titre ou vide", () => {
    const sansTitre = analyserMarkdown("Juste du texte.\n");
    expect(sansTitre.titres).toEqual([]);
    expect(sansTitre.sections.map((s) => s.ancre)).toEqual([null]);
    expect(analyserMarkdown("").sections).toEqual([]);
  });
});
