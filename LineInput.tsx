import { effect, keymap, signal } from "nsh";
import { Input } from "nsh/base";
import { bindLineEditing, clampLine, type LineState } from "./line-edit";

export type LineInputProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  class?: string;
  accessibilityLabel?: string;
  autoFocus?: boolean;
  autoCorrect?: boolean;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  focusKey?: number;
  // Touches propres au champ, prises avant l'éditeur natif tant qu'il a le focus.
  keys?: Record<string, () => void>;
};

const HISTORY_LIMIT = 100;

export default function LineInput(props: LineInputProps) {
  const focused = signal(false);
  const selection = signal({ start: 0, end: 0 });
  let input: { setSelection(start: number, end?: number): void; focus(): void } | undefined;
  let history: LineState[] = [];
  let lastValue = props.value;

  const getState = (): LineState => clampLine({ value: props.value, start: selection().start, end: selection().end });
  const remember = (state: LineState) => {
    history.push(state);
    if (history.length > HISTORY_LIMIT) history.shift();
  };
  const applyState = (next: LineState) => {
    lastValue = next.value;
    props.onChange(next.value);
    selection.set({ start: next.start, end: next.end });
    input?.setSelection(next.start, next.end);
    Promise.resolve().then(() => {
      input?.setSelection(next.start, next.end);
    });
  };
  const setState = (next: LineState) => {
    const current = getState();
    if (next.value !== current.value) remember(current);
    applyState(next);
  };
  const undo = () => {
    const previous = history.pop();
    if (previous) applyState(clampLine(previous));
  };
  const handleChange = (value: string) => {
    const current = getState();
    if (value !== current.value) remember(current);
    lastValue = value;
    props.onChange(value);
  };

  effect(() => {
    const value = props.value;
    if (value !== lastValue) {
      lastValue = value;
      history = [];
    }
  });
  effect(() => {
    if (props.focusKey === undefined) return;
    input?.focus();
    // lastValue, pas props.value : lire props.value ici relancerait l'effet (et la sélection) à chaque frappe.
    const fin = lastValue.length;
    input?.setSelection(0, fin);
    // Le focus arrive après coup sur certaines plateformes : on resélectionne une fois qu'il est pris.
    Promise.resolve().then(() => {
      input?.setSelection(0, fin);
      selection.set({ start: 0, end: fin });
    });
  });
  effect(() => {
    if (!focused()) return;
    const offEdition = bindLineEditing({ getState, setState, undo });
    // macOS garde Ctrl+N (moveDown:) dans son champ natif : forFocus le prend avant lui.
    const offTouches = props.keys
      ? keymap.bind(props.keys, { when: "always", overFocused: true, forFocus: true, repeat: true })
      : undefined;
    return () => {
      offEdition();
      offTouches?.();
    };
  });

  return (
    <Input
      ref={(ref) => {
        input = ref;
      }}
      value={props.value}
      onChange={({ value }) => handleChange(value)}
      onSelectionChange={({ start, end }) => selection.set({ start, end })}
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      placeholder={props.placeholder}
      class={props.class}
      accessibilityLabel={props.accessibilityLabel}
      autoFocus={props.autoFocus}
      autoCorrect={props.autoCorrect ?? false}
      autoCapitalize={props.autoCapitalize ?? "none"}
      autoComplete="off"
    />
  );
}
