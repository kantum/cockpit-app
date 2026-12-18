import type { CommandItem } from "nsh/base";
import type { Doc } from "./documents";
import type { ResumeFiche } from "./types";

export type EntityKind = "doc" | "prospect";
export type SearchFilter = "all" | EntityKind;

export const SEARCH_FILTERS = [
  { id: "all", label: "Tout" },
  { id: "doc", label: "Docs" },
  { id: "prospect", label: "Prospects" },
] as const satisfies readonly { id: SearchFilter; label: string }[];

const TAG_ALIASES: Record<SearchFilter, readonly string[]> = {
  all: ["tout", "tous", "all"],
  doc: ["docs", "doc", "document", "documents"],
  prospect: ["prospects", "prospect", "fiche", "fiches"],
};

export type ParsedSearch = {
  text: string;
  tag: string | null;
  filter: SearchFilter | null;
};

export function filterForTag(tag: string): SearchFilter | null {
  const needle = normalize(tag.trim());
  if (!needle) return "all";
  const entries = (Object.entries(TAG_ALIASES) as [SearchFilter, readonly string[]][]).flatMap(([filter, aliases]) =>
    aliases.map((alias) => ({ filter, alias })),
  );
  const exact = entries.find((entry) => entry.alias === needle);
  if (exact) return exact.filter;
  const prefixes = new Set(entries.filter((entry) => entry.alias.startsWith(needle)).map((entry) => entry.filter));
  return prefixes.size === 1 ? [...prefixes][0] : null;
}

export function parseSearchQuery(raw: string): ParsedSearch {
  const value = String(raw ?? "");
  const separator = value.search(/\s{2,}/);
  if (separator < 0) return { text: value.trim(), tag: null, filter: null };
  const text = value.slice(0, separator).trim();
  const tag = value.slice(separator).trim();
  return { text, tag, filter: filterForTag(tag) };
}

export type SearchTarget = { kind: "doc"; path: string } | { kind: "prospect"; slug: string };

export type SearchResult = {
  id: string;
  kind: EntityKind;
  label: string;
  sublabel: string;
  snippet: string | null;
  target: SearchTarget;
  score: number;
};

const KIND_LABEL: Record<EntityKind, string> = { doc: "Docs", prospect: "Prospects" };

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const terms = (query: string) => normalize(query).trim().split(/\s+/).filter(Boolean);

function cleanLine(line: string): string {
  return line
    .replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s*)/, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function snippetFor(markdown: string, tokens: string[], maxLength = 140): string | null {
  if (!tokens.length) return null;
  for (const raw of markdown.split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) continue;
    const normalized = normalize(line);
    const token = tokens.find((t) => normalized.includes(t));
    if (!token) continue;
    if (line.length <= maxLength) return line;
    const index = normalized.indexOf(token);
    const start = Math.max(0, index - Math.floor(maxLength / 3));
    const end = Math.min(line.length, start + maxLength);
    return `${start > 0 ? "…" : ""}${line.slice(start, end).trim()}${end < line.length ? "…" : ""}`;
  }
  return null;
}

export function searchDocs(docs: readonly Doc[], query: string, limit = 60): SearchResult[] {
  const normalizedQuery = normalize(query.trim());
  const tokens = terms(query);
  if (!tokens.length) {
    return docs.slice(0, limit).map((doc) => ({
      id: `doc:${doc.chemin}`,
      kind: "doc",
      label: doc.titre,
      sublabel: doc.chemin,
      snippet: null,
      target: { kind: "doc", path: doc.chemin },
      score: 0,
    }));
  }

  const matches: { result: SearchResult; order: number }[] = [];
  docs.forEach((doc, order) => {
    const title = normalize(doc.titre);
    const path = normalize(doc.chemin);
    const body = normalize(doc.markdown);
    const haystack = `${title} ${path} ${body}`;
    if (!tokens.every((token) => haystack.includes(token))) return;

    let score = 0;
    if (title === normalizedQuery) score += 100;
    else if (title.startsWith(normalizedQuery)) score += 60;
    else if (title.includes(normalizedQuery)) score += 40;
    if (path.includes(normalizedQuery)) score += 25;
    if (body.includes(normalizedQuery)) score += 15;
    for (const token of tokens) {
      if (title.includes(token)) score += 8;
      if (path.includes(token)) score += 4;
      if (body.includes(token)) score += 1;
    }

    matches.push({
      order,
      result: {
        id: `doc:${doc.chemin}`,
        kind: "doc",
        label: doc.titre,
        sublabel: doc.chemin,
        snippet: snippetFor(doc.markdown, tokens),
        target: { kind: "doc", path: doc.chemin },
        score,
      },
    });
  });

  matches.sort((a, b) => b.result.score - a.result.score || a.order - b.order);
  return matches.slice(0, limit).map((match) => match.result);
}

export function searchProspects(fiches: readonly ResumeFiche[], query: string, limit = 60): SearchResult[] {
  const normalizedQuery = normalize(query.trim());
  const tokens = terms(query);
  const makeResult = (fiche: ResumeFiche, snippet: string | null, score: number): SearchResult => ({
    id: `prospect:${fiche.slug}`,
    kind: "prospect",
    label: fiche.nom || fiche.slug,
    sublabel: [fiche.statut, fiche.metier, fiche.ville].filter(Boolean).join(" · "),
    snippet,
    target: { kind: "prospect", slug: fiche.slug },
    score,
  });

  if (!tokens.length) {
    return fiches.slice(0, limit).map((fiche) => makeResult(fiche, fiche.motif ?? null, 0));
  }

  const matches: { result: SearchResult; order: number }[] = [];
  fiches.forEach((fiche, order) => {
    const name = normalize(fiche.nom || fiche.slug);
    const fields = [
      fiche.nom,
      fiche.slug,
      fiche.statut,
      fiche.ville,
      fiche.metier,
      fiche.email,
      fiche.telephone,
      fiche.demo_url,
      fiche.site_actuel,
      fiche.prochaine_action,
      fiche.motif,
      fiche.canal,
    ]
      .filter(Boolean)
      .join(" ");
    const haystack = normalize(fields);
    if (!tokens.every((token) => haystack.includes(token))) return;

    let score = 0;
    if (name === normalizedQuery) score += 100;
    else if (name.startsWith(normalizedQuery)) score += 60;
    else if (name.includes(normalizedQuery)) score += 40;
    for (const token of tokens) score += name.includes(token) ? 8 : 1;

    const details = [
      fiche.email,
      fiche.telephone,
      fiche.demo_url,
      fiche.site_actuel,
      fiche.prochaine_action,
      fiche.motif,
    ].filter((value): value is string => typeof value === "string" && value.length > 0);
    const matched = details.find((value) => tokens.some((token) => normalize(value).includes(token)));
    matches.push({ order, result: makeResult(fiche, matched ?? fiche.motif ?? null, score) });
  });

  matches.sort((a, b) => b.result.score - a.result.score || a.order - b.order);
  return matches.slice(0, limit).map((match) => match.result);
}

export function searchAll(
  docs: readonly Doc[],
  fiches: readonly ResumeFiche[],
  query: string,
  filter: SearchFilter,
  limit = 60,
): SearchResult[] {
  const results: SearchResult[] = [];
  if (filter === "all" || filter === "doc") results.push(...searchDocs(docs, query, limit));
  if (filter === "all" || filter === "prospect") results.push(...searchProspects(fiches, query, limit));
  return results;
}

export function searchItems(results: readonly SearchResult[]): CommandItem[] {
  return results.map((result) => ({
    id: result.id,
    group: KIND_LABEL[result.kind],
    label: result.label,
    keywords: [result.sublabel, result.snippet ?? ""].filter(Boolean),
  }));
}

export function stepResult(
  results: readonly SearchResult[],
  currentId: string | null,
  delta: 1 | -1,
): SearchResult | null {
  if (!results.length) return null;
  const index = results.findIndex((result) => result.id === currentId);
  if (index < 0) return results[delta > 0 ? 0 : results.length - 1];
  return results[(index + delta + results.length) % results.length];
}
