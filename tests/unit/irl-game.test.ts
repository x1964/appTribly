import { describe, expect, it } from "vitest";
import {
  CONNECTION_GAME_MODES,
  CONNECTION_GAME_PROMPTS,
  nextPromptIndex,
  previousPromptIndex,
  promptsFor,
  shufflePrompts,
  shufflePromptsAvoiding,
} from "@/features/irl/game";

const fixedRandom = () => 0.5;

describe("connection game catalogue", () => {
  it("has prompts for both modes and nothing else", () => {
    expect(promptsFor("together").length).toBeGreaterThan(0);
    expect(promptsFor("solo").length).toBeGreaterThan(0);
    expect(promptsFor("together").every((prompt) => prompt.mode === "together")).toBe(true);
    expect(promptsFor("solo").every((prompt) => prompt.mode === "solo")).toBe(true);
    expect(promptsFor("together").length + promptsFor("solo").length).toBe(
      CONNECTION_GAME_PROMPTS.length,
    );
  });

  it("keeps every id and every question unique", () => {
    const ids = new Set(CONNECTION_GAME_PROMPTS.map((prompt) => prompt.id));
    const texts = new Set(CONNECTION_GAME_PROMPTS.map((prompt) => prompt.text));
    expect(ids.size).toBe(CONNECTION_GAME_PROMPTS.length);
    expect(texts.size).toBe(CONNECTION_GAME_PROMPTS.length);
  });

  it("asks an open question the member can pass on", () => {
    for (const prompt of CONNECTION_GAME_PROMPTS) {
      expect(prompt.text.trim().endsWith("?")).toBe(true);
      expect(prompt.text.length).toBeLessThanOrEqual(120);
      expect(prompt.theme.trim().length).toBeGreaterThan(0);
    }
  });

  it("never asks for private or sensitive facts", () => {
    const forbidden = /address|phone|salary|income|religion|politic|weight|diagnos|password|id number/i;
    for (const prompt of CONNECTION_GAME_PROMPTS) {
      expect(prompt.text).not.toMatch(forbidden);
    }
  });

  it("offers exactly two modes with distinct values", () => {
    expect(CONNECTION_GAME_MODES.map((mode) => mode.value)).toEqual(["together", "solo"]);
    for (const mode of CONNECTION_GAME_MODES) {
      expect(mode.label.trim().length).toBeGreaterThan(0);
      expect(mode.description.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("connection game navigation", () => {
  it("wraps forward and backward", () => {
    expect(nextPromptIndex(0, 3)).toBe(1);
    expect(nextPromptIndex(2, 3)).toBe(0);
    expect(previousPromptIndex(0, 3)).toBe(2);
    expect(previousPromptIndex(2, 3)).toBe(1);
  });

  it("stays at zero for an empty deck rather than returning a negative index", () => {
    expect(nextPromptIndex(0, 0)).toBe(0);
    expect(previousPromptIndex(0, 0)).toBe(0);
  });
});

describe("connection game shuffle", () => {
  it("returns a permutation and leaves the catalogue untouched", () => {
    const before = CONNECTION_GAME_PROMPTS.map((prompt) => prompt.id);
    const shuffled = shufflePrompts(CONNECTION_GAME_PROMPTS, fixedRandom);

    expect(shuffled).toHaveLength(CONNECTION_GAME_PROMPTS.length);
    expect(shuffled.map((prompt) => prompt.id).sort()).toEqual([...before].sort());
    expect(CONNECTION_GAME_PROMPTS.map((prompt) => prompt.id)).toEqual(before);
  });

  it("does not start on the prompt that is already showing", () => {
    const deck = promptsFor("together");
    const firstAfterShuffle = shufflePrompts(deck, fixedRandom)[0]!;
    const avoided = shufflePromptsAvoiding(deck, firstAfterShuffle.id, fixedRandom);

    expect(avoided[0]?.id).not.toBe(firstAfterShuffle.id);
    expect(avoided.map((prompt) => prompt.id).sort()).toEqual(deck.map((prompt) => prompt.id).sort());
  });

  it("does not move a single-prompt deck", () => {
    const only = [promptsFor("together")[0]!];
    expect(shufflePromptsAvoiding(only, only[0]!.id, fixedRandom)).toEqual(only);
  });
});
