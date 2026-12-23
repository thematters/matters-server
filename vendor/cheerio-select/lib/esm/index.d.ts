import { type Options as CSSSelectOptions } from "css-select";
import { type AnyNode, type Document, type Element } from "domhandler";
/**
 * Options for cheerio-select queries.
 */
export interface Options extends CSSSelectOptions<AnyNode, Element> {
    /** Optional reference to the root of the document. If not set, this will be computed when needed. */
    root?: Document;
}
/**
 * Check whether an element matches a selector.
 * @param element Element to evaluate.
 * @param selector Selector used to match elements.
 * @param options Options that control this operation.
 */
export declare function is(element: Element, selector: string | ((element: Element) => boolean), options?: Options): boolean;
/**
 * Check whether at least one element in a list matches a selector.
 * @param elements Elements to evaluate.
 * @param selector Selector used to match elements.
 * @param options Options that control this operation.
 */
export declare function some(elements: Element[], selector: string | ((element: Element) => boolean), options?: Options): boolean;
/**
 * Filter a list of nodes by selector.
 * @param selector Selector used to match elements.
 * @param elements Elements to evaluate.
 * @param options Options that control this operation.
 */
export declare function filter(selector: string, elements: AnyNode[], options?: Options): Element[];
/**
 * Select matching elements from a root node or list of nodes.
 * @param selector Selector used to match elements.
 * @param root Root node or node list to search from.
 * @param options Options that control this operation.
 * @param limit Maximum number of results to return.
 */
export declare function select(selector: string | ((element: Element) => boolean), root: AnyNode | AnyNode[], options?: Options, limit?: number): Element[];
//# sourceMappingURL=index.d.ts.map