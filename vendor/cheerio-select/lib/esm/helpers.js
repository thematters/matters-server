import { isFilter } from "./positionals.js";
/**
 * Get the document root node for a given node.
 * @param node Node to inspect.
 */
export function getDocumentRoot(node) {
    while (node.parent)
        node = node.parent;
    return node;
}
/**
 * Split selectors into plain selectors and selectors using positional filters.
 * @param selectors Selector groups to split into plain and positional selectors.
 */
export function groupSelectors(selectors) {
    const filteredSelectors = [];
    const plainSelectors = [];
    for (const selector of selectors) {
        if (selector.some((token) => isFilter(token))) {
            filteredSelectors.push(selector);
        }
        else {
            plainSelectors.push(selector);
        }
    }
    return [plainSelectors, filteredSelectors];
}
//# sourceMappingURL=helpers.js.map