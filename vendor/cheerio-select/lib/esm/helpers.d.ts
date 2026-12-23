import type { Selector } from "css-what";
import type { AnyNode } from "domhandler";
/**
 * Get the document root node for a given node.
 * @param node Node to inspect.
 */
export declare function getDocumentRoot(node: AnyNode): AnyNode;
/**
 * Split selectors into plain selectors and selectors using positional filters.
 * @param selectors Selector groups to split into plain and positional selectors.
 */
export declare function groupSelectors(selectors: Selector[][]): [plain: Selector[][], filtered: Selector[][]];
//# sourceMappingURL=helpers.d.ts.map