/**
 * Set of positional filter names.
 */
const filterNames = new Set([
    "first",
    "last",
    "eq",
    "gt",
    "nth",
    "lt",
    "even",
    "odd",
]);
/**
 * Check whether a selector token is a positional filter.
 * @param s Selector token to inspect.
 * @param depth Number of `:not` selectors enclosing `s`.
 */
export function isFilter(s, depth = 0) {
    if (s.type !== "pseudo")
        return false;
    if (filterNames.has(s.name))
        return true;
    if (s.name !== "not" || !Array.isArray(s.data))
        return false;
    if (depth >= 128)
        throw new Error("Selector nesting is too deep");
    // Check every token, as evaluating the filter recurses into all of them.
    let hasFilter = false;
    for (const selector of s.data) {
        for (const token of selector) {
            if (isFilter(token, depth + 1))
                hasFilter = true;
        }
    }
    return hasFilter;
}
/**
 * Calculate the maximum number of elements needed for a positional filter.
 * @param filter Positional filter name to evaluate.
 * @param data Filter argument value from the selector.
 * @param partLimit Maximum number of elements needed for this selector segment.
 */
export function getLimit(filter, data, partLimit) {
    // eslint-disable-next-line unicorn/prefer-number-coercion -- Preserve integer-prefix parsing of selector arguments.
    const parsedNumber = data == null ? Number.NaN : Number.parseInt(data, 10);
    switch (filter) {
        case "first": {
            return 1;
        }
        case "nth":
        case "eq": {
            return Number.isFinite(parsedNumber)
                ? parsedNumber >= 0
                    ? parsedNumber + 1
                    : Number.POSITIVE_INFINITY
                : 0;
        }
        case "lt": {
            return Number.isFinite(parsedNumber)
                ? parsedNumber >= 0
                    ? Math.min(parsedNumber, partLimit)
                    : Number.POSITIVE_INFINITY
                : 0;
        }
        case "gt": {
            return Number.isFinite(parsedNumber) ? Number.POSITIVE_INFINITY : 0;
        }
        case "odd": {
            return 2 * partLimit;
        }
        case "even": {
            return 2 * partLimit - 1;
        }
        case "last":
        case "not": {
            return Number.POSITIVE_INFINITY;
        }
    }
}
//# sourceMappingURL=positionals.js.map