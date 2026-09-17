// Builds a safe FTS5 MATCH query string from a free-text search term.
//
// Strategy:
//   - Split on whitespace into tokens.
//   - Strip FTS5 metacharacters (`"`, `(`, `)`, `*`, `:`, `^`) and hyphens so a
//     user can't inject query operators (e.g. `sugar-free` cannot become
//     the NOT-query `sugar - free`).
//   - Add a trailing `*` prefix wildcard per token so partial words match
//     (`att` matches `atta`, `milk` matches `milkshake`).
//   - Join tokens with AND so all words must be present.
export const buildFtsQuery = (term) => {
  const trimmed = String(term || '').trim();
  if (!trimmed) return '';

  const tokens = trimmed
    .split(/\s+/)
    .flatMap((token) => token.replace(/["()*^:,-]/g, ' ').split(/\s+/))
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return '';

  return tokens.map((token) => `${token}*`).join(' AND ');
};