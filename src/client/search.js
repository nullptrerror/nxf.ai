/** Points for the letters of `wanted`, in their order from `start` on. 0 if one is missing. */
const points = (wanted, letters, start) => {
  let total = 1;
  let from = start;
  let run = 0;
  for (const letter of wanted) {
    const at = letters.indexOf(letter, from);
    if (at < 0) return 0;
    run = at === from ? run + 1 : 0;
    total += 1 + run * 2 + (at === 0 || /[^a-z0-9]/.test(letters[at - 1]) ? 4 : 0) - Math.min(at - from, 10) * 0.1;
    from = at + 1;
  }
  return total;
};

/**
 * How well a text matches what was typed: letters in the same order, better at the start of words and
 * next to each other. Tries each place where the first letter is, and returns the best.
 */
export function score(query, text) {
  const wanted = query.toLowerCase().replace(/\s+/g, '');
  const letters = text.toLowerCase();
  if (!wanted) return 1;
  let best = 0;
  for (let at = letters.indexOf(wanted[0]); at >= 0; at = letters.indexOf(wanted[0], at + 1)) best = Math.max(best, points(wanted, letters, at));
  return best;
}

/** The entries that match, best first. Entries are arrays that start with their title and other words for it. */
export const search = (query, entries) => entries
  .map((entry) => [Math.max(score(query, entry[0]) * 1.5, score(query, entry[1])), entry])
  .filter(([worth]) => worth > 0)
  .sort((a, b) => b[0] - a[0])
  .map(([, entry]) => entry);
