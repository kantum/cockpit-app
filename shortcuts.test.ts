import { describe, expect, test } from "nsh/test";
import { filterShortcuts, SHORTCUTS, shortcutItems, stepShortcut } from "./shortcuts";

describe("shortcuts", () => {
  test("identifiants et touches uniques", () => {
    expect(new Set(SHORTCUTS.map((shortcut) => shortcut.id)).size).toBe(SHORTCUTS.length);
    expect(new Set(SHORTCUTS.map((shortcut) => shortcut.keys)).size).toBe(SHORTCUTS.length);
  });

  test("les onglets utilisent mod+1 à mod+4", () => {
    const tabs = SHORTCUTS.filter((shortcut) => shortcut.group === "Onglets" && /^mod\+\d$/.test(shortcut.keys));
    expect(tabs.map((shortcut) => shortcut.keys)).toEqual(["mod+1", "mod+2", "mod+3", "mod+4"]);
    expect(tabs.map((shortcut) => shortcut.id)).toEqual(["faire", "prospects", "workflows", "docs"]);
  });

  test("l'aide s'ouvre avec shift+/ et figure dans la palette", () => {
    const help = SHORTCUTS.find((shortcut) => shortcut.id === "help");
    expect(help?.keys).toBe("shift+/");
    const items = shortcutItems();
    expect(items.find((item) => item.id === "help")?.shortcut).toBe("shift+/");
    expect(items.every((item) => item.label.length > 0 && (item.keywords?.length ?? 0) > 0)).toBe(true);
  });

  test("Cmd+{ et Cmd+} changent d'onglet", () => {
    expect(SHORTCUTS.find((shortcut) => shortcut.id === "prev-tab")?.keys).toBe("mod+shift+[");
    expect(SHORTCUTS.find((shortcut) => shortcut.id === "next-tab")?.keys).toBe("mod+shift+]");
  });

  test("la recherche globale s'ouvre avec mod+k", () => {
    const search = SHORTCUTS.find((shortcut) => shortcut.id === "search");
    expect(search?.keys).toBe("mod+k");
    expect(search?.label).toBe("Rechercher partout");
    expect(filterShortcuts("cmd+k").map((shortcut) => shortcut.id)).toEqual(["search"]);
  });

  test("filtre les raccourcis sans tenir compte des accents ni des espaces", () => {
    expect(filterShortcuts("  PROS ").map((shortcut) => shortcut.id)).toEqual(["prospects"]);
    expect(filterShortcuts("a faire").map((shortcut) => shortcut.id)).toEqual(["faire"]);
    expect(filterShortcuts("clavier").map((shortcut) => shortcut.id)).toEqual(["help"]);
    expect(filterShortcuts("introuvable")).toEqual([]);
    expect(filterShortcuts("")).toHaveLength(SHORTCUTS.length);
  });

  test("Ctrl+N et Ctrl+P avancent et reculent en bouclant", () => {
    const tabs = SHORTCUTS.filter((shortcut) => shortcut.group === "Onglets" && /^mod\+\d$/.test(shortcut.keys));
    expect(stepShortcut(tabs, null, 1)?.id).toBe("faire");
    expect(stepShortcut(tabs, null, -1)?.id).toBe("docs");
    expect(stepShortcut(tabs, "faire", 1)?.id).toBe("prospects");
    expect(stepShortcut(tabs, "faire", -1)?.id).toBe("docs");
    expect(stepShortcut(tabs, "docs", 1)?.id).toBe("faire");
    expect(stepShortcut([], "faire", 1)).toBeNull();
  });
});
