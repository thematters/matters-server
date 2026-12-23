import { type AnyNode, type Element, type ParentNode } from "domhandler";
/**
 * Search a node and its children for nodes passing a test function. If `node` is not an array, it will be wrapped in one.
 *
 * @category Querying
 * @param isMatch Function to test nodes on.
 * @param node Node to search. Will be included in the result set if it matches.
 * @param shouldRecurse Also consider child nodes.
 * @param limit Maximum number of nodes to return.
 * @returns All nodes passing `isMatch`.
 */
export declare function filter<T extends AnyNode>(isMatch: (element: AnyNode) => element is T, node: AnyNode | AnyNode[], shouldRecurse?: boolean, limit?: number): T[];
export declare function filter(isMatch: (element: AnyNode) => boolean, node: AnyNode | AnyNode[], shouldRecurse?: boolean, limit?: number): AnyNode[];
/**
 * Search an array of nodes and their children for nodes passing a test function.
 *
 * @category Querying
 * @param isMatch Function to test nodes on.
 * @param nodes Array of nodes to search.
 * @param shouldRecurse Also consider child nodes.
 * @param limit Maximum number of nodes to return.
 * @returns All nodes passing `isMatch`.
 */
export declare function find<T extends AnyNode>(isMatch: (element: AnyNode) => element is T, nodes: AnyNode[] | ParentNode, shouldRecurse: boolean, limit: number): T[];
export declare function find(isMatch: (element: AnyNode) => boolean, nodes: AnyNode[] | ParentNode, shouldRecurse: boolean, limit: number): AnyNode[];
/**
 * Finds one element in a tree that passes a test.
 *
 * @category Querying
 * @param isMatch Function to test nodes on.
 * @param nodes Node or array of nodes to search.
 * @param shouldRecurse Also consider child nodes.
 * @returns The first node that passes `isMatch`.
 */
export declare function findOne<T extends Element>(isMatch: (element: Element) => element is T, nodes: AnyNode[] | ParentNode, shouldRecurse?: boolean): T | null;
export declare function findOne(isMatch: (element: Element) => boolean, nodes: AnyNode[] | ParentNode, shouldRecurse?: boolean): Element | null;
/**
 * Checks if a tree of nodes contains at least one node passing a test.
 *
 * @category Querying
 * @param isMatch Function to test nodes on.
 * @param nodes Array of nodes to search.
 * @returns Whether a tree of nodes contains at least one node passing the test.
 */
export declare function existsOne(isMatch: (element: Element) => boolean, nodes: AnyNode[] | ParentNode): boolean;
/**
 * Search an array of nodes and their children for elements passing a test function.
 *
 * Same as `find`, but limited to elements and with less options, leading to reduced complexity.
 *
 * @category Querying
 * @param isMatch Function to test nodes on.
 * @param nodes Array of nodes to search.
 * @returns All nodes passing `isMatch`.
 */
export declare function findAll<T extends Element>(isMatch: (element: Element) => element is T, nodes: AnyNode[] | ParentNode): T[];
export declare function findAll(isMatch: (element: Element) => boolean, nodes: AnyNode[] | ParentNode): Element[];
//# sourceMappingURL=querying.d.ts.map