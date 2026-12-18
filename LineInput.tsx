import { effect, signal } from "nsh";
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
};

export default function LineInput(props: LineInputProps) {
  const focused = signal(false);
  const selection = signal({ start: 0, end: 0 });
  let input: { setSelection(start: number, end?: number): void } | undefined;

  const getState = (): LineState => clampLine({ value: props.value, start: selection().start, end: selection().end });
  const setState = (next: LineState) => {
    props.onChange(next.value);
    selection.set({ start: next.start, end: next.end });
    input?.setSelection(next.start, next.end);
    Promise.resolve().then(() => {
      input?.setSelection(next.start, next.end);
    });
  };

  effect(() => {
    if (!focused()) return;
    return bindLineEditing({ getState, setState });
  });

  return (
    <Input
      ref={(ref) => {
        input = ref;
      }}
      value={props.value}
      onChange={({ value }) => props.onChange(value)}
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
