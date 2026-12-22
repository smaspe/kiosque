// The initials that a feed without a logo shows: the first character of each of the first two
// words of its name, in upper case. A word starts with a letter or a digit, and white space
// separates the words. A name with one word gives one initial.
export const initialsOf = (name) =>
  name
    .split(/\s+/)
    .filter((word) => /^[\p{L}\p{N}]/u.test(word))
    .slice(0, 2)
    .map((word) => [...word][0].toUpperCase())
    .join("");
