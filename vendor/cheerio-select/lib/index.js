"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.is = is;
exports.some = some;
exports.filter = filter;
exports.select = select;
var boolbase = __importStar(require("boolbase"));
var css_select_1 = require("css-select");
var css_what_1 = require("css-what");
var domhandler_1 = require("domhandler");
var DomUtils = __importStar(require("domutils"));
var helpers_js_1 = require("./helpers.js");
var positionals_js_1 = require("./positionals.js");
var adapter = __assign(__assign({}, DomUtils), { isTag: domhandler_1.isTag });
var UNIVERSAL_SELECTOR = {
    type: css_what_1.SelectorType.Universal,
    namespace: null,
};
var SCOPE_PSEUDO = {
    type: css_what_1.SelectorType.Pseudo,
    name: "scope",
    data: null,
};
/**
 * Check whether an element matches a selector.
 * @param element Element to evaluate.
 * @param selector Selector used to match elements.
 * @param options Options that control this operation.
 */
// eslint-disable-next-line unicorn/consistent-boolean-name -- Preserve the existing exported function name.
function is(element, selector, options) {
    if (options === void 0) { options = {}; }
    return some([element], selector, options);
}
/**
 * Check whether at least one element in a list matches a selector.
 * @param elements Elements to evaluate.
 * @param selector Selector used to match elements.
 * @param options Options that control this operation.
 */
// eslint-disable-next-line unicorn/consistent-boolean-name -- Preserve the existing exported function name.
function some(elements, selector, options) {
    if (options === void 0) { options = {}; }
    if (typeof selector === "function")
        return elements.some(selector);
    var _a = (0, helpers_js_1.groupSelectors)((0, css_what_1.parse)(selector)), plain = _a[0], filtered = _a[1];
    return ((plain.length > 0 && elements.some((0, css_select_1._compileUnsafe)(plain, options))) ||
        filtered.some(function (sel) { return filterBySelector(sel, elements, options).length > 0; }));
}
function filterByPosition(filter, elements, data, options, partLimit) {
    var position = 
    // eslint-disable-next-line unicorn/prefer-number-coercion -- Preserve integer-prefix parsing of selector arguments.
    typeof data === "string" ? Number.parseInt(data, 10) : Number.NaN;
    switch (filter) {
        case "first": {
            // Already done in `getLimit`
            return elements;
        }
        case "lt": {
            // Already done in `getLimit`, except for negative indices
            if (position < 0) {
                var end = Math.min(elements.length + position, partLimit);
                return end > 0 ? elements.slice(0, end) : [];
            }
            return elements;
        }
        case "last": {
            return elements.length > 0
                ? [elements[elements.length - 1]]
                : elements;
        }
        case "nth":
        case "eq": {
            var index = position < 0 ? elements.length + position : position;
            /*
             * As in jQuery, only an exact integer reaches the first element from
             * the end. Other indices keep their integer-prefix reading, so
             * `:eq(-1.5)` is still `:eq(-1)`.
             */
            return index >= 0 &&
                index < elements.length &&
                (position !== -elements.length || Number(data) === position)
                ? // eslint-disable-next-line unicorn/no-unsafe-property-key -- The index is in bounds.
                    [elements[index]]
                : [];
        }
        case "gt": {
            // `:gt(-1)` starts past the last element.
            return Number.isFinite(position) && position !== -1
                ? elements.slice(position + 1)
                : [];
        }
        case "even": {
            return elements.filter(function (_, index) { return index % 2 === 0; });
        }
        case "odd": {
            return elements.filter(function (_, index) { return index % 2 === 1; });
        }
        case "not": {
            // An enclosing traversal's root func does not apply to the arguments.
            var filtered_1 = new Set(filterParsed(data, elements, __assign(__assign({}, options), { rootFunc: boolbase.trueFunc })));
            return elements.filter(function (element) { return !filtered_1.has(element); });
        }
    }
}
/**
 * Filter a list of nodes by selector.
 * @param selector Selector used to match elements.
 * @param elements Elements to evaluate.
 * @param options Options that control this operation.
 */
function filter(selector, elements, options) {
    if (options === void 0) { options = {}; }
    return filterParsed((0, css_what_1.parse)(selector), elements, options);
}
/**
 * Filter a set of elements by a selector.
 *
 * Will return elements in the original order.
 * @param selector Selector to filter by.
 * @param elements Elements to filter.
 * @param options Options for selector.
 */
function filterParsed(selector, elements, options) {
    if (elements.length === 0)
        return [];
    var _a = (0, helpers_js_1.groupSelectors)(selector), plainSelectors = _a[0], filteredSelectors = _a[1];
    var found;
    if (plainSelectors.length > 0) {
        var filtered = filterElements(elements, plainSelectors, options);
        // If there are no filters, just return
        if (filteredSelectors.length === 0) {
            return filtered;
        }
        // Otherwise, we have to do some filtering
        if (filtered.length > 0) {
            found = new Set(filtered);
        }
    }
    var _loop_1 = function (index) {
        if (found && found.size === 0)
            return "break";
        var filteredSelector = filteredSelectors[index];
        var missing = elements;
        if (found) {
            var foundElements_1 = found;
            missing = elements.filter(function (element) { return (0, domhandler_1.isTag)(element) && !foundElements_1.has(element); });
        }
        if (missing.length === 0)
            return "break";
        var filtered = filterBySelector(filteredSelector, elements, options);
        if (filtered.length > 0) {
            if (found) {
                for (var _i = 0, filtered_2 = filtered; _i < filtered_2.length; _i++) {
                    var element = filtered_2[_i];
                    found.add(element);
                }
            }
            else {
                /*
                 * If we haven't found anything before the last selector,
                 * just return what we found now.
                 */
                if (index === filteredSelectors.length - 1) {
                    return { value: filtered };
                }
                found = new Set(filtered);
            }
        }
    };
    for (var index = 0; index < filteredSelectors.length; index++) {
        var state_1 = _loop_1(index);
        if (typeof state_1 === "object")
            return state_1.value;
        if (state_1 === "break")
            break;
    }
    return found === undefined
        ? []
        : (found.size === elements.length
            ? elements
            : // Filter elements to preserve order
                elements.filter(function (element) {
                    return found.has(element);
                }));
}
function filterBySelector(selector, elements, options) {
    var _a;
    if (selector.some(css_what_1.isTraversal)) {
        /*
         * Get root node, run selector with the scope
         * set to all of our nodes.
         */
        // An empty list has no document; searching it runs the selector as usual.
        var root = (_a = options.root) !== null && _a !== void 0 ? _a : (elements.length > 0 ? (0, helpers_js_1.getDocumentRoot)(elements[0]) : elements);
        var internalOptions = __assign(__assign({}, options), { context: elements, relativeSelector: false });
        selector.push(SCOPE_PSEUDO);
        return findFilterElements(root, selector, internalOptions, true, elements.length);
    }
    // Performance optimization: If we don't have to traverse, just filter set.
    return findFilterElements(elements, selector, options, false, elements.length);
}
/**
 * Select matching elements from a root node or list of nodes.
 * @param selector Selector used to match elements.
 * @param root Root node or node list to search from.
 * @param options Options that control this operation.
 * @param limit Maximum number of results to return.
 */
function select(selector, root, options, limit) {
    if (options === void 0) { options = {}; }
    if (limit === void 0) { limit = Number.POSITIVE_INFINITY; }
    if (typeof selector === "function") {
        return find(root, selector);
    }
    var _a = (0, helpers_js_1.groupSelectors)((0, css_what_1.parse)(selector)), plain = _a[0], filtered = _a[1];
    var results = filtered.map(function (sel) {
        return findFilterElements(root, sel, options, true, limit);
    });
    // Plain selectors can be queried in a single go
    if (plain.length > 0) {
        results.push(findElements(root, plain, options, limit));
    }
    if (results.length === 0) {
        return [];
    }
    // If there was only a single selector, just return the result
    if (results.length === 1) {
        return results[0];
    }
    // Sort results, filtering for duplicates
    return DomUtils.uniqueSort(results.flat());
}
/**
 *
 * @param root Element(s) to search from.
 * @param selector Selector to look for.
 * @param options Options for querying.
 * @param shouldQueryForSelector Query multiple levels deep for the initial selector, even if it doesn't contain a traversal.
 * @param totalLimit Overall cap on the number of collected results.
 */
function findFilterElements(root, selector, options, shouldQueryForSelector, totalLimit) {
    var filterIndex = selector.findIndex(function (token) { return (0, positionals_js_1.isFilter)(token); });
    var sub = selector.slice(0, filterIndex);
    var filter = selector[filterIndex];
    // If we are at the end of the selector, we can limit the number of elements to retrieve.
    var partLimit = selector.length - 1 === filterIndex
        ? totalLimit
        : Number.POSITIVE_INFINITY;
    /*
     * Set the number of elements to retrieve.
     * Eg. for :first, we only have to get a single element.
     */
    var limit = (0, positionals_js_1.getLimit)(filter.name, filter.data, partLimit);
    if (limit === 0)
        return [];
    /*
     * Skip `findElements` call if our selector starts with a positional
     * pseudo.
     */
    var elementsNoLimit = sub.length === 0 && !Array.isArray(root)
        ? DomUtils.getChildren(root).filter(domhandler_1.isTag)
        : sub.length === 0
            ? (Array.isArray(root) ? root : [root]).filter(domhandler_1.isTag)
            : shouldQueryForSelector || sub.some(css_what_1.isTraversal)
                ? findElements(root, [sub], options, limit)
                : filterElements(root, [sub], options);
    var elements = elementsNoLimit.slice(0, limit);
    var result = filterByPosition(filter.name, elements, filter.data, options, partLimit);
    if (result.length === 0 || selector.length === filterIndex + 1) {
        return result;
    }
    var remainingSelector = selector.slice(filterIndex + 1);
    var hasRemainingTraversal = remainingSelector.some(css_what_1.isTraversal);
    if (hasRemainingTraversal) {
        if ((0, css_what_1.isTraversal)(remainingSelector[0])) {
            var type = remainingSelector[0].type;
            if (type === css_what_1.SelectorType.Sibling ||
                type === css_what_1.SelectorType.Adjacent) {
                // If we have a sibling traversal, we need to also look at the siblings.
                result = DomUtils.removeSubsets(appendNextSiblings(result));
            }
            // Avoid a traversal-first selector error.
            remainingSelector.unshift(UNIVERSAL_SELECTOR);
        }
        options = __assign(__assign({}, options), { 
            // Avoid absolutizing the selector
            relativeSelector: false, 
            /*
             * Add a custom root func, to make sure traversals don't match elements
             * that aren't a part of the considered tree.
             */
            rootFunc: function (element) { return result.includes(element); } });
    }
    else if (options.rootFunc && options.rootFunc !== boolbase.trueFunc) {
        options = __assign(__assign({}, options), { rootFunc: boolbase.trueFunc });
    }
    /*
     * If we have another filter, recursively call `findFilterElements`,
     * with the `recursive` flag disabled. We only have to look for more
     * elements when we see a traversal.
     *
     * Otherwise,
     */
    return remainingSelector.some(function (token) { return (0, positionals_js_1.isFilter)(token); })
        ? findFilterElements(result, remainingSelector, options, false, totalLimit)
        : hasRemainingTraversal
            ? // Query existing elements to resolve traversal.
                findElements(result, [remainingSelector], options, totalLimit)
            : // If we don't have any more traversals, simply filter elements.
                filterElements(result, [remainingSelector], options);
}
function findElements(root, sel, options, limit) {
    var isMatch = (0, css_select_1._compileUnsafe)(sel, options, root);
    return find(root, isMatch, limit);
}
function find(root, isMatch, limit) {
    if (limit === void 0) { limit = Number.POSITIVE_INFINITY; }
    var elements = (0, css_select_1.prepareContext)(isMatch.shouldTestNextSiblings ? appendNextSiblings(root) : root, adapter);
    return DomUtils.find(function (node) { return (0, domhandler_1.isTag)(node) && isMatch(node); }, elements, true, limit);
}
/**
 * Get the passed nodes, followed by their next siblings, visiting each
 * sibling once.
 * @param root Node(s) to add the next siblings of.
 */
function appendNextSiblings(root) {
    var nodes = Array.isArray(root) ? root : [root];
    var result = __spreadArray([], nodes, true);
    var seen = nodes.length > 1 ? new Set() : undefined;
    for (var _i = 0, nodes_1 = nodes; _i < nodes_1.length; _i++) {
        var node = nodes_1[_i];
        // Stop at a node whose next siblings were already added.
        for (var sibling = node; sibling && !(seen === null || seen === void 0 ? void 0 : seen.has(sibling)); sibling = sibling.next) {
            seen === null || seen === void 0 ? void 0 : seen.add(sibling);
            if (sibling !== node && (0, domhandler_1.isTag)(sibling)) {
                result.push(sibling);
            }
        }
    }
    return result;
}
function filterElements(elements, sel, options) {
    var els = (Array.isArray(elements) ? elements : [elements]).filter(domhandler_1.isTag);
    if (els.length === 0)
        return els;
    var query = (0, css_select_1._compileUnsafe)(sel, options);
    return query === boolbase.trueFunc ? els : els.filter(query);
}
//# sourceMappingURL=index.js.map