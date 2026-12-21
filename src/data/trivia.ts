import data from "./trivia.json";

export type TriviaCategory = "animal" | "food" | "history" | "language" | "body" | "space" | "law" | "japan" | "other";

export interface Trivia {
  id: number;
  text: string;
  category: TriviaCategory;
  source: string;
}

const CATEGORIES = new Set<string>(["animal", "food", "history", "language", "body", "space", "law", "japan", "other"]);

function isCategory(value: string): value is TriviaCategory {
  return CATEGORIES.has(value);
}

export const TRIVIA: Trivia[] = data.map((item) => ({
  ...item,
  category: isCategory(item.category) ? item.category : "other",
}));

export const CATEGORY_LABELS: Record<TriviaCategory, string> = {
  animal: "どうぶつ",
  food: "たべもの",
  history: "れきし",
  language: "ことば",
  body: "からだ",
  space: "うちゅう",
  law: "ほうりつ",
  japan: "にほん",
  other: "そのほか",
};

/** Draws every trivia once in random order, then reshuffles, never repeating the last one first. */
export function createDeck(items: readonly Trivia[]) {
  let order: Trivia[] = [];
  let last: Trivia | undefined;
  const shuffle = () => {
    order = [...items];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    if (order.length > 1 && order[order.length - 1] === last) {
      [order[0], order[order.length - 1]] = [order[order.length - 1]!, order[0]!];
    }
  };
  return {
    next(): Trivia {
      if (order.length === 0) shuffle();
      last = order.pop()!;
      return last;
    },
    remaining: () => order.length,
  };
}
