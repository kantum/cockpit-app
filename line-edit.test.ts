import { describe, expect, test } from "nsh/test";
import {
  clampLine,
  copyRegion,
  deleteCharForward,
  killToLineEnd,
  killToLineStart,
  killWordBackward,
  killWordForward,
  moveCharBackward,
  moveCharForward,
  moveLineEnd,
  moveLineStart,
  moveWordBackward,
  moveWordForward,
  yankLine,
} from "./line-edit";

const at = (value: string, start = value.length, end = start) => ({ value, start, end });

describe("line editing", () => {
  test("clamps selections to the value", () => {
    expect(clampLine({ value: "abc", start: 9, end: -2 })).toEqual({ value: "abc", start: 0, end: 3 });
  });

  test("moves by line, char, and word", () => {
    expect(moveLineStart(at("hello world", 5))).toEqual(at("hello world", 0));
    expect(moveLineEnd(at("hello world", 5))).toEqual(at("hello world", 11));
    expect(moveCharBackward(at("abc", 2))).toEqual(at("abc", 1));
    expect(moveCharForward(at("abc", 2))).toEqual(at("abc", 3));

    const word = moveWordBackward(at("bonjour le monde"));
    expect(word).toEqual(at("bonjour le monde", 11));
    expect(moveWordForward(word)).toEqual(at("bonjour le monde", 16));
    expect(moveWordForward(at("bonjour le monde", 11))).toEqual(at("bonjour le monde", 16));
    expect(moveWordBackward(at("été à côté"))).toEqual(at("été à côté", 6));
  });

  test("kills to line start and end", () => {
    expect(killToLineStart(at("bonjour le monde", 7))).toEqual({
      value: " le monde",
      start: 0,
      end: 0,
      killed: "bonjour",
    });
    expect(killToLineEnd(at("bonjour le monde", 7))).toEqual({
      value: "bonjour",
      start: 7,
      end: 7,
      killed: " le monde",
    });
    expect(killToLineStart(at("bonjour", 0))).toBeNull();
    expect(killToLineEnd(at("bonjour"))).toBeNull();
  });

  test("kills words backward and forward, including surrounding spaces", () => {
    expect(killWordBackward(at("bonjour le monde"))).toEqual({
      value: "bonjour le ",
      start: 11,
      end: 11,
      killed: "monde",
    });
    expect(killWordBackward(at("bonjour le "))).toEqual({
      value: "bonjour ",
      start: 8,
      end: 8,
      killed: "le ",
    });
    expect(killWordForward(at("bonjour le monde", 0))).toEqual({
      value: " le monde",
      start: 0,
      end: 0,
      killed: "bonjour",
    });
  });

  test("deletes forward and handles selections", () => {
    expect(deleteCharForward(at("abc", 1))).toEqual(at("ac", 1));
    expect(deleteCharForward(at("abc", 3))).toBeNull();
    expect(killToLineEnd(at("abcdef", 2, 4))).toEqual({
      value: "abef",
      start: 2,
      end: 2,
      killed: "cd",
    });
  });

  test("copies a selection and yanks it back", () => {
    const copied = copyRegion(at("bonjour le monde", 0, 7));
    expect(copied).toEqual({
      value: "bonjour le monde",
      start: 0,
      end: 7,
      killed: "bonjour",
    });
    expect(copyRegion(at("bonjour", 2))).toBeNull();
    expect(yankLine(at("bonjour ", 8), "monde")).toEqual(at("bonjour monde", 13));
  });
});
