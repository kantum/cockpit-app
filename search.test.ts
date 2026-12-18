import { describe, expect, test } from "nsh/test";
import type { Doc } from "./documents";
import {
  filterForTag,
  normalize,
  parseSearchQuery,
  searchAll,
  searchDocs,
  searchItems,
  searchProspects,
  stepResult,
} from "./search";
import type { ResumeFiche } from "./types";

const docs: Doc[] = [
  {
    chemin: "AGENTS.md",
    titre: "Accueil",
    markdown: "# Accueil\n\nLe harness de l'agence et ses rôles.\n",
  },
  {
    chemin: "docs/cockpit.md",
    titre: "Cockpit",
    markdown: "# Cockpit\n\nLe tableau de bord du dirigeant.\n\nLa recherche globale est en haut.\n",
  },
  {
    chemin: "docs/finance/tarifs.md",
    titre: "Tarifs",
    markdown: "# Tarifs\n\nLes prix des sites et de l'abonnement.\n",
  },
  {
    chemin: "docs/guide-recherche.md",
    titre: "Guide de recherche",
    markdown: "# Guide de recherche\n\nComment chercher un document.\n",
  },
];

const fiches: ResumeFiche[] = [
  {
    slug: "boulangerie-test",
    nom: "Boulangerie Test",
    statut: "démo",
    ville: "Cormeilles-en-Parisis",
    metier: "Boulangerie",
    email: "contact@boulangerie.fr",
    telephone: "0612345678",
    demo_url: "https://boulangerie.demo.durot.co",
    motif: "Site absent",
  },
  {
    slug: "plomberie-oppose",
    nom: "Plomberie Opposée",
    statut: "opposé",
    ville: "Pontoise",
    metier: "Plomberie",
    telephone: "0700000000",
  },
];

describe("search", () => {
  test("normalizes accents and case", () => {
    expect(normalize("Été À Côté")).toBe("ete a cote");
  });

  test("parses a double space as a tag filter", () => {
    expect(parseSearchQuery("coucou")).toEqual({ text: "coucou", tag: null, filter: null });
    expect(parseSearchQuery("coucou ")).toEqual({ text: "coucou", tag: null, filter: null });
    expect(parseSearchQuery("coucou  docs")).toEqual({ text: "coucou", tag: "docs", filter: "doc" });
    expect(parseSearchQuery("  docs")).toEqual({ text: "", tag: "docs", filter: "doc" });
    expect(parseSearchQuery("coucou   PROSPECTS")).toEqual({ text: "coucou", tag: "PROSPECTS", filter: "prospect" });
    expect(parseSearchQuery("coucou  d")).toEqual({ text: "coucou", tag: "d", filter: "doc" });
    expect(parseSearchQuery("coucou  ")).toEqual({ text: "coucou", tag: "", filter: "all" });
    expect(parseSearchQuery("coucou  inconnu")).toEqual({ text: "coucou", tag: "inconnu", filter: null });
    expect(filterForTag("tout")).toBe("all");
    expect(filterForTag("fiches")).toBe("prospect");
    expect(filterForTag("p")).toBe("prospect");
    expect(filterForTag("")).toBe("all");
    expect(filterForTag("xyz")).toBeNull();
  });

  test("finds docs by content, ignores accents, and returns a clean snippet", () => {
    const results = searchDocs(docs, "recherche GLOBALE");
    expect(results.map((result) => result.id)).toContain("doc:docs/cockpit.md");
    const cockpit = results.find((result) => result.id === "doc:docs/cockpit.md");
    expect(cockpit?.snippet).toBe("La recherche globale est en haut.");
    expect(cockpit?.target).toEqual({ kind: "doc", path: "docs/cockpit.md" });

    const accented = searchDocs(docs, "role");
    expect(accented.map((result) => result.id)).toEqual(["doc:AGENTS.md"]);
  });

  test("ranks title matches before content-only matches", () => {
    const results = searchDocs(docs, "recherche");
    expect(results[0].id).toBe("doc:docs/guide-recherche.md");
    expect(results.map((result) => result.id)).toContain("doc:docs/cockpit.md");
  });

  test("requires every term and returns ordered docs for an empty query", () => {
    expect(searchDocs(docs, "tableau dirigeant").map((result) => result.id)).toEqual(["doc:docs/cockpit.md"]);
    expect(searchDocs(docs, "tableau abonnement")).toEqual([]);
    const all = searchDocs(docs, "");
    expect(all.map((result) => result.id)).toEqual(docs.map((doc) => `doc:${doc.chemin}`));
    expect(all.every((result) => result.snippet === null)).toBe(true);
  });

  test("searches prospects across their fields", () => {
    expect(searchProspects(fiches, "cormeilles").map((result) => result.id)).toEqual(["prospect:boulangerie-test"]);
    expect(searchProspects(fiches, "contact@boulangerie").map((result) => result.id)).toEqual([
      "prospect:boulangerie-test",
    ]);
    expect(searchProspects(fiches, "0612 000 000")).toEqual([]);
    const phone = searchProspects(fiches, "0612345678")[0];
    expect(phone?.snippet).toBe("0612345678");
    expect(phone?.sublabel).toBe("démo · Boulangerie · Cormeilles-en-Parisis");
    expect(phone?.target).toEqual({ kind: "prospect", slug: "boulangerie-test" });
    expect(searchProspects(fiches, "opposee").map((result) => result.id)).toEqual(["prospect:plomberie-oppose"]);
  });

  test("filters by entity type and groups command items", () => {
    const all = searchAll(docs, fiches, "site", "all");
    expect(all.map((result) => result.kind)).toEqual(["doc", "prospect"]);
    const onlyDocs = searchAll(docs, fiches, "recherche", "doc");
    expect(onlyDocs.every((result) => result.kind === "doc")).toBe(true);
    expect(onlyDocs.length).toBeGreaterThan(0);
    const onlyProspects = searchAll(docs, fiches, "plomberie", "prospect");
    expect(onlyProspects.every((result) => result.kind === "prospect")).toBe(true);
    expect(onlyProspects).toHaveLength(1);

    const items = searchItems(all);
    expect(items.map((item) => [item.id, item.group, item.label])).toEqual([
      ["doc:docs/finance/tarifs.md", "Docs", "Tarifs"],
      ["prospect:boulangerie-test", "Prospects", "Boulangerie Test"],
    ]);
  });

  test("steps through results with wrapping", () => {
    const results = searchAll(docs, fiches, "recherche", "doc");
    expect(stepResult(results, null, 1)?.id).toBe(results[0].id);
    expect(stepResult(results, null, -1)?.id).toBe(results[results.length - 1].id);
    expect(stepResult(results, results[0].id, -1)?.id).toBe(results[results.length - 1].id);
    expect(stepResult([], null, 1)).toBeNull();
  });
});
