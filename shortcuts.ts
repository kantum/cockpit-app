import { keymap } from "nsh";
import type { CommandItem } from "nsh/base";

export type TabId = "faire" | "prospects" | "workflows" | "docs";

export type ShortcutId = TabId | "refresh" | "help";

export type Shortcut = {
  id: ShortcutId;
  group: string;
  label: string;
  keys: string;
  keywords: string[];
};

export const SHORTCUTS: readonly Shortcut[] = [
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
    id: "refresh",
    group: "Général",
    label: "Actualiser",
    keys: "mod+r",
    keywords: ["rafraichir", "reload", "refresh", "actualiser", "r"],
  },
  {
    id: "help",
    group: "Général",
    label: "Afficher les raccourcis",
    keys: "shift+/",
    keywords: ["aide", "clavier", "raccourcis", "help", "shortcuts", "?"],
  },
];

export function shortcutItems(): CommandItem[] {
  return SHORTCUTS.map((shortcut) => ({
    id: shortcut.id,
    group: shortcut.group,
    label: shortcut.label,
    keywords: shortcut.keywords,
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
