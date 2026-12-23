"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isFilter = isFilter;
exports.getLimit = getLimit;
/**
 * Set of positional filter names.
 */
var filterNames = new Set([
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
function isFilter(s, depth) {
    if (depth === void 0) { depth = 0; }
    if (s.type !== "pseudo")
        return false;
    if (filterNames.has(s.name))
        return true;
    if (s.name !== "not" || !Array.isArray(s.data))
        return false;
    if (depth >= 128)
        throw new Error("Selector nesting is too deep");
    // Check every token, as evaluating the filter recurses into all of them.
    var hasFilter = false;
    for (var _i = 0, _a = s.data; _i < _a.length; _i++) {
        var selector = _a[_i];
        for (var _b = 0, selector_1 = selector; _b < selector_1.length; _b++) {
            var token = selector_1[_b];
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
function getLimit(filter, data, partLimit) {
    // eslint-disable-next-line unicorn/prefer-number-coercion -- Preserve integer-prefix parsing of selector arguments.
    var parsedNumber = data == null ? Number.NaN : Number.parseInt(data, 10);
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