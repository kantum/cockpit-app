import { keymap } from "nsh";
import type { CommandItem } from "nsh/base";

export type ShortcutDefinition = {
  id: string;
  group: string;
  label: string;
  keys: string;
  keywords: readonly string[];
};

export const SHORTCUTS = [
  {
    id: "faire",
    group: "Onglets",
    label: "À faire",
    keys: "mod+1",
    keywords: ["onglet", "tab", "a faire", "1"],
  },
  {
    id: "prospects",
    group: "Onglets",
    label: "Prospects",
    keys: "mod+2",
    keywords: ["onglet", "tab", "prospect", "2"],
  },
  {
    id: "workflows",
    group: "Onglets",
    label: "Workflows",
    keys: "mod+3",
    keywords: ["onglet", "tab", "workflow", "3"],
  },
  {
    id: "docs",
    group: "Onglets",
    label: "Docs",
    keys: "mod+4",
    keywords: ["onglet", "tab", "document", "doc", "4"],
  },
  {
    id: "prev-tab",
    group: "Onglets",
    label: "Onglet précédent",
    keys: "mod+shift+[",
    keywords: ["onglet", "tab", "precedent", "gauche", "cmd+{", "{"],
  },
  {
    id: "next-tab",
    group: "Onglets",
    label: "Onglet suivant",
    keys: "mod+shift+]",
    keywords: ["onglet", "tab", "suivant", "droite", "cmd+}", "}"],
  },
  {
    id: "refresh",
    group: "Général",
    label: "Actualiser",
    keys: "mod+r",
    keywords: ["rafraichir", "reload", "refresh", "actualiser", "r"],
  },
  {
    id: "search",
    group: "Général",
    label: "Rechercher partout",
    keys: "mod+k",
    keywords: ["recherche", "search", "trouver", "palette", "cmd+k", "ctrl+k", "k"],
  },
  {
    id: "find",
    group: "Général",
    label: "Rechercher dans la page",
    keys: "mod+f",
    keywords: ["chercher", "surligner", "find", "onglet", "page", "cmd+f", "ctrl+f", "f"],
  },
  {
    id: "help",
    group: "Général",
    label: "Afficher les raccourcis",
    keys: "shift+/",
    keywords: ["aide", "clavier", "raccourcis", "help", "shortcuts", "?"],
  },
] as const satisfies readonly ShortcutDefinition[];

export type ShortcutId = (typeof SHORTCUTS)[number]["id"];
export type TabId = Exclude<ShortcutId, "refresh" | "search" | "find" | "help" | "prev-tab" | "next-tab">;
export type Shortcut = (typeof SHORTCUTS)[number];

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function filterShortcuts(query: string, shortcuts: readonly Shortcut[] = SHORTCUTS): Shortcut[] {
  const needle = normalize(query.trim());
  if (!needle) return [...shortcuts];
  return shortcuts.filter((shortcut) =>
    [shortcut.label, ...shortcut.keywords].some((text) => normalize(text).includes(needle)),
  );
}

export function stepShortcut(shortcuts: readonly Shortcut[], currentId: string | null, delta: 1 | -1): Shortcut | null {
  if (!shortcuts.length) return null;
  const index = shortcuts.findIndex((shortcut) => shortcut.id === currentId);
  if (index < 0) return shortcuts[delta > 0 ? 0 : shortcuts.length - 1];
  return shortcuts[(index + delta + shortcuts.length) % shortcuts.length];
}

export function shortcutItems(shortcuts: readonly Shortcut[] = SHORTCUTS): CommandItem[] {
  return shortcuts.map((shortcut) => ({
    id: shortcut.id,
    group: shortcut.group,
    label: shortcut.label,
    keywords: [...shortcut.keywords],
    shortcut: shortcut.keys,
  }));
}

export function bindShortcuts(run: (id: ShortcutId) => void): () => void {
  const bindings: Record<string, () => void> = {};
  for (const shortcut of SHORTCUTS) {
    bindings[shortcut.keys] = () => run(shortcut.id);
  }
  return keymap.bind(bindings);
}
