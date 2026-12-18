import { keymap } from "nsh";

export type LineState = { value: string; start: number; end: number };
export type LineEditResult = LineState & { killed?: string };

export type LineEditor = {
  getState: () => LineState;
  setState: (state: LineState) => void;
  undo?: () => void;
};

let killRing = "";

export function clampLine(state: LineState): LineState {
  const length = state.value.length;
  const start = Math.max(0, Math.min(length, Math.min(state.start, state.end)));
  const end = Math.max(0, Math.min(length, Math.max(state.start, state.end)));
  return { value: state.value, start, end };
}

const make = (value: string, start: number, end: number, killed?: string): LineEditResult =>
  killed !== undefined ? { value, start, end, killed } : { value, start, end };

const isSpace = (char: string) => /\s/.test(char);

const isWordChar = (char: string) => {
  const code = char.codePointAt(0) ?? 0;
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95 ||
    (code >= 192 && code <= 591)
  );
};

function removeSelection(state: LineState): LineEditResult | null {
  if (state.start === state.end) return null;
  const killed = state.value.slice(state.start, state.end);
  return make(state.value.slice(0, state.start) + state.value.slice(state.end), state.start, state.start, killed);
}

export function moveLineStart(state: LineState): LineEditResult {
  const s = clampLine(state);
  return make(s.value, 0, 0);
}

export function moveLineEnd(state: LineState): LineEditResult {
  const s = clampLine(state);
  const end = s.value.length;
  return make(s.value, end, end);
}

export function moveCharBackward(state: LineState): LineEditResult {
  const s = clampLine(state);
  const pos = s.start === s.end ? Math.max(0, s.start - 1) : s.start;
  return make(s.value, pos, pos);
}

export function moveCharForward(state: LineState): LineEditResult {
  const s = clampLine(state);
  const pos = s.start === s.end ? Math.min(s.value.length, s.end + 1) : s.end;
  return make(s.value, pos, pos);
}

export function moveWordBackward(state: LineState): LineEditResult {
  const s = clampLine(state);
  let i = s.start;
  while (i > 0 && !isWordChar(s.value[i - 1])) i--;
  while (i > 0 && isWordChar(s.value[i - 1])) i--;
  return make(s.value, i, i);
}

export function moveWordForward(state: LineState): LineEditResult {
  const s = clampLine(state);
  let i = s.end;
  while (i < s.value.length && !isWordChar(s.value[i])) i++;
  while (i < s.value.length && isWordChar(s.value[i])) i++;
  return make(s.value, i, i);
}

export function deleteCharForward(state: LineState): LineEditResult | null {
  const s = clampLine(state);
  const selection = removeSelection(s);
  if (selection) return selection;
  if (s.end >= s.value.length) return null;
  const value = s.value.slice(0, s.end) + s.value.slice(s.end + 1);
  return make(value, s.end, s.end);
}

export function killToLineStart(state: LineState): LineEditResult | null {
  const s = clampLine(state);
  const selection = removeSelection(s);
  if (selection) return selection;
  if (s.start === 0) return null;
  const killed = s.value.slice(0, s.start);
  return make(s.value.slice(s.start), 0, 0, killed);
}

export function killToLineEnd(state: LineState): LineEditResult | null {
  const s = clampLine(state);
  const selection = removeSelection(s);
  if (selection) return selection;
  if (s.end >= s.value.length) return null;
  const killed = s.value.slice(s.end);
  return make(s.value.slice(0, s.end), s.end, s.end, killed);
}

export function killWordBackward(state: LineState): LineEditResult | null {
  const s = clampLine(state);
  const selection = removeSelection(s);
  if (selection) return selection;
  let i = s.start;
  while (i > 0 && isSpace(s.value[i - 1])) i--;
  while (i > 0 && !isSpace(s.value[i - 1])) i--;
  if (i === s.start) return null;
  const killed = s.value.slice(i, s.start);
  return make(s.value.slice(0, i) + s.value.slice(s.start), i, i, killed);
}

export function killWordForward(state: LineState): LineEditResult | null {
  const s = clampLine(state);
  const selection = removeSelection(s);
  if (selection) return selection;
  let i = s.end;
  while (i < s.value.length && isSpace(s.value[i])) i++;
  while (i < s.value.length && !isSpace(s.value[i])) i++;
  if (i === s.start) return null;
  const killed = s.value.slice(s.start, i);
  return make(s.value.slice(0, s.start) + s.value.slice(i), s.start, s.start, killed);
}

export function copyRegion(state: LineState): LineEditResult | null {
  const s = clampLine(state);
  if (s.start === s.end) return null;
  return make(s.value, s.start, s.end, s.value.slice(s.start, s.end));
}

export function yankLine(state: LineState, text: string): LineEditResult | null {
  const s = clampLine(state);
  if (!text) return null;
  const value = s.value.slice(0, s.start) + text + s.value.slice(s.end);
  const caret = s.start + text.length;
  return make(value, caret, caret);
}

export function bindLineEditing(editor: LineEditor): () => void {
  const run = (action: (state: LineState) => LineEditResult | null) => () => {
    const outcome = action(clampLine(editor.getState()));
    if (!outcome) return;
    if (outcome.killed !== undefined) killRing = outcome.killed;
    editor.setState({ value: outcome.value, start: outcome.start, end: outcome.end });
  };

  return keymap.bind(
    {
      "ctrl+a": run(moveLineStart),
      "ctrl+e": run(moveLineEnd),
      "ctrl+b": run(moveCharBackward),
      "ctrl+f": run(moveCharForward),
      "ctrl+d": run(deleteCharForward),
      "alt+b": run(moveWordBackward),
      "alt+f": run(moveWordForward),
      "alt+left": run(moveWordBackward),
      "alt+right": run(moveWordForward),
      "ctrl+u": run(killToLineStart),
      "ctrl+k": run(killToLineEnd),
      "ctrl+w": run(killWordBackward),
      "alt+backspace": run(killWordBackward),
      "alt+d": run(killWordForward),
      "alt+w": run(copyRegion),
      "ctrl+y": run((state) => yankLine(state, killRing)),
      "ctrl+/": () => editor.undo?.(),
    },
    { when: "always", overFocused: true },
  );
}
