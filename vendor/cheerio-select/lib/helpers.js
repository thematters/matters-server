"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDocumentRoot = getDocumentRoot;
exports.groupSelectors = groupSelectors;
var positionals_js_1 = require("./positionals.js");
/**
 * Get the document root node for a given node.
 * @param node Node to inspect.
 */
function getDocumentRoot(node) {
    while (node.parent)
        node = node.parent;
    return node;
}
/**
 * Split selectors into plain selectors and selectors using positional filters.
 * @param selectors Selector groups to split into plain and positional selectors.
 */
function groupSelectors(selectors) {
    var filteredSelectors = [];
    var plainSelectors = [];
    for (var _i = 0, selectors_1 = selectors; _i < selectors_1.length; _i++) {
        var selector = selectors_1[_i];
        if (selector.some(function (token) { return (0, positionals_js_1.isFilter)(token); })) {
            filteredSelectors.push(selector);
        }
        else {
            plainSelectors.push(selector);
        }
    }
    return [plainSelectors, filteredSelectors];
}
//# sourceMappingURL=helpers.js.map