/**
 * The Connection Game.
 *
 * Original prompts, written for Tribly: short, respectful questions that give a
 * group something to talk about without asking anyone to disclose where they
 * live, what they earn, who they date, what they believe or what their body is
 * doing. Every prompt is a question the person can answer at the depth they
 * choose.
 *
 * This module is pure on purpose. The card, the shuffle and the "next" rule are
 * testable without a browser, and nothing here is stored: the game has no table,
 * no session and no analytics. Closing the page forgets it, which is the right
 * default for a conversation starter.
 *
 * Two modes:
 *   * `together` - for people already in the same room, at a meetup or a table.
 *   * `solo` - for the minutes before, to decide what you are willing to share.
 */

export type ConnectionGameMode = "together" | "solo";

export type ConnectionGameTheme = "Warm-up" | "Stories" | "Ideas" | "Preparation";

export type ConnectionGamePrompt = {
  /** Stable id, so a test and the UI can talk about one prompt. */
  id: string;
  mode: ConnectionGameMode;
  theme: ConnectionGameTheme;
  text: string;
};

export const CONNECTION_GAME_PROMPTS: ReadonlyArray<ConnectionGamePrompt> = [
  // In the room.
  {
    id: "together-small-win",
    mode: "together",
    theme: "Warm-up",
    text: "What is something small that made your week better?",
  },
  {
    id: "together-twelve",
    mode: "together",
    theme: "Stories",
    text: "What did you want to be when you were twelve?",
  },
  {
    id: "together-teach",
    mode: "together",
    theme: "Ideas",
    text: "What is a skill you would happily teach someone in this room?",
  },
  {
    id: "together-first-time",
    mode: "together",
    theme: "Stories",
    text: "What is the last thing you tried for the first time?",
  },
  {
    id: "together-next-time",
    mode: "together",
    theme: "Ideas",
    text: "If this group met again next month, what should we do?",
  },
  {
    id: "together-visitor",
    mode: "together",
    theme: "Warm-up",
    text: "Where in this city would you take a visitor first?",
  },
  {
    id: "together-second-opinion",
    mode: "together",
    theme: "Ideas",
    text: "What are you working on that could use a second opinion?",
  },
  {
    id: "together-who-started",
    mode: "together",
    theme: "Stories",
    text: "Who got you into the thing you love most?",
  },
  {
    id: "together-more-of",
    mode: "together",
    theme: "Warm-up",
    text: "What is one thing you would like more of this year?",
  },
  {
    id: "together-favour",
    mode: "together",
    theme: "Ideas",
    text: "What is a small favour this group could actually help with?",
  },
  {
    id: "together-proud",
    mode: "together",
    theme: "Stories",
    text: "What is something you are proud of that people here might not know?",
  },
  {
    id: "together-place",
    mode: "together",
    theme: "Warm-up",
    text: "Which place nearby feels most like yours?",
  },
  {
    id: "together-advice",
    mode: "together",
    theme: "Ideas",
    text: "What is the best piece of advice you have heard recently?",
  },
  {
    id: "together-help",
    mode: "together",
    theme: "Ideas",
    text: "What could someone in this room help you with this week?",
  },
  {
    id: "together-smile",
    mode: "together",
    theme: "Warm-up",
    text: "What made you smile today?",
  },
  {
    id: "together-free-month",
    mode: "together",
    theme: "Ideas",
    text: "What would you start if you had a free month?",
  },
  {
    id: "together-learned",
    mode: "together",
    theme: "Stories",
    text: "What is something you learned from someone in this room?",
  },

  // Before you go.
  {
    id: "solo-walk-away",
    mode: "solo",
    theme: "Preparation",
    text: "What would you like to walk away from today knowing?",
  },
  {
    id: "solo-share-work",
    mode: "solo",
    theme: "Preparation",
    text: "What is one thing about what you do that you are happy to share?",
  },
  {
    id: "solo-ask-me",
    mode: "solo",
    theme: "Preparation",
    text: "What is a question you would like someone to ask you?",
  },
  {
    id: "solo-ten-minutes",
    mode: "solo",
    theme: "Preparation",
    text: "What could you talk about for ten minutes without preparing?",
  },
  {
    id: "solo-boundary",
    mode: "solo",
    theme: "Preparation",
    text: "What is one thing you would rather not be asked today?",
  },
  {
    id: "solo-good-evening",
    mode: "solo",
    theme: "Preparation",
    text: "What would make this a good evening for you?",
  },
  {
    id: "solo-compliment",
    mode: "solo",
    theme: "Preparation",
    text: "What is an honest compliment you could give someone in the room?",
  },
  {
    id: "solo-first-minute",
    mode: "solo",
    theme: "Preparation",
    text: "What is one small thing that would make the first minute easier?",
  },
];

export const CONNECTION_GAME_MODES: ReadonlyArray<{
  value: ConnectionGameMode;
  label: string;
  description: string;
}> = [
  {
    value: "together",
    label: "Together",
    description: "For the people in front of you.",
  },
  {
    value: "solo",
    label: "On my own",
    description: "For the minutes before you go.",
  },
];

export function promptsFor(mode: ConnectionGameMode): ConnectionGamePrompt[] {
  return CONNECTION_GAME_PROMPTS.filter((prompt) => prompt.mode === mode);
}

/** The largest deck the room can ask for. Mirrors `connection_games_round_count_valid`. */
export const CONNECTION_GAME_MAX_ROUNDS = 7;

/**
 * The deck for one online room.
 *
 * Only `together` prompts are dealt: the solo deck is a private preparation
 * exercise for one member, not something to put in front of a group. The order
 * is shuffled so two rooms on the same evening do not open with the same
 * question, and every prompt appears at most once.
 *
 * The result is a snapshot the server action hands to `start_connection_game()`;
 * the room keeps the questions it started with even if the catalogue changes
 * later.
 */
export function connectionGameDeck(
  roundCount: number,
  random: () => number = Math.random,
): ConnectionGamePrompt[] {
  const count = Math.min(
    Math.max(Math.trunc(roundCount) || 0, 0),
    CONNECTION_GAME_MAX_ROUNDS,
  );
  if (count === 0) return [];
  return shufflePrompts(promptsFor("together"), random).slice(0, count);
}

/** The next prompt, wrapping at the end. An empty list stays at zero. */
export function nextPromptIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return (index + 1) % length;
}

/** The previous prompt, wrapping at the start. */
export function previousPromptIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return (index - 1 + length) % length;
}

/**
 * A shuffled copy, Fisher-Yates.
 *
 * `random` is injected so a test can pin the order; the component passes
 * `Math.random`. The input array is never mutated, because it is the shared
 * catalogue.
 */
export function shufflePrompts<T>(items: ReadonlyArray<T>, random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = current;
  }
  return copy;
}

/**
 * A shuffled copy that does not start on the prompt already on screen.
 *
 * Shuffling twice and landing on the same card reads like the button did
 * nothing, so the first item is moved when it matches `avoidId` and there is
 * somewhere else to put it.
 */
export function shufflePromptsAvoiding<T extends { id: string }>(
  items: ReadonlyArray<T>,
  avoidId: string | null,
  random: () => number = Math.random,
): T[] {
  const shuffled = shufflePrompts(items, random);
  if (shuffled.length > 1 && avoidId && shuffled[0]?.id === avoidId) {
    const [first, ...rest] = shuffled;
    return [...rest, first!];
  }
  return shuffled;
}
