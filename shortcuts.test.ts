import { describe, expect, test } from "nsh/test";
import { SHORTCUTS, shortcutItems } from "./shortcuts";

describe("shortcuts", () => {
  test("identifiants et touches uniques", () => {
    expect(new Set(SHORTCUTS.map((shortcut) => shortcut.id)).size).toBe(SHORTCUTS.length);
    expect(new Set(SHORTCUTS.map((shortcut) => shortcut.keys)).size).toBe(SHORTCUTS.length);
  });

  test("les onglets utilisent mod+1 à mod+4", () => {
    const tabs = SHORTCUTS.filter((shortcut) => shortcut.group === "Onglets");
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
});
