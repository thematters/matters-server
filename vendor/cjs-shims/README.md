# CJS shims for ESM-only HTML parsing deps

Cheerio 1.2 still ships a CJS build that `require()`s packages which are ESM-only at the security-fixed majors (`domutils@4`, `parse5@8`, and related). Node 24 can load those via `require(esm)`, but Jest 29 cannot.

These directories are esbuild CJS bundles of the patched upstream versions (plus their `.d.ts` files) so Dependabot-required floors work under both Node and Jest:

- `boolbase@2.0.0`
- `css-select@7.0.0`
- `css-what@8.1.0`
- `dom-serializer@3.2.0`
- `domelementtype@3.0.0`
- `domhandler@6.0.1`
- `domutils@4.1.2`
- `entities@9.0.0`
- `htmlparser2@12.0.0`
- `nth-check@3.0.1`
- `parse5@8.1.1`
- `parse5-htmlparser2-tree-adapter@8.0.2`
- `parse5-parser-stream@8.1.1`

Also see `vendor/cheerio-select` (built from `cheeriojs/cheerio-select@1e63995`) for selector support against `domutils@4` / `css-select@7`.

Remove these shims once a published `cheerio` / `cheerio-select` release depends on `domutils@>=4.1.0` and `parse5@>=8.1.1` with Jest-compatible packaging (or Jest gains `require(esm)` support).
