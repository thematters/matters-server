import type { PseudoSelector, Selector } from "css-what";
/**
 * Positional pseudo filters supported by cheerio-select.
 */
export type Filter = "first" | "last" | "eq" | "nth" | "gt" | "lt" | "even" | "odd" | "not";
/**
 * Pseudo selector with positional filter semantics.
 */
export interface CheerioSelector extends PseudoSelector {
    name: Filter;
    data: string | null;
}
/**
 * Check whether a selector token is a positional filter.
 * @param s Selector token to inspect.
 * @param depth Number of `:not` selectors enclosing `s`.
 */
export declare function isFilter(s: Selector, depth?: number): s is CheerioSelector;
/**
 * Calculate the maximum number of elements needed for a positional filter.
 * @param filter Positional filter name to evaluate.
 * @param data Filter argument value from the selector.
 * @param partLimit Maximum number of elements needed for this selector segment.
 */
export declare function getLimit(filter: Filter, data: string | null, partLimit: number): number;
//# sourceMappingURL=positionals.d.ts.map