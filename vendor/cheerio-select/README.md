# Vendored `cheerio-select`

Built from [`cheeriojs/cheerio-select@1e63995`](https://github.com/cheeriojs/cheerio-select/commit/1e639953bb5c909173f3ddf22210a0a18e782361).

Upstream npm still publishes `cheerio-select@2.1.0` against `domutils@^3` / `css-select@^5`. Cheerio has not yet released a version that depends on `domutils@>=4.1.0`. This vendored build is required so npm `overrides` can force the security-fixed `domutils@4.1.x` without breaking selectors (`adapter.isTag` / `_compileToken`).

Remove this vendor directory once a published `cheerio` / `cheerio-select` release depends on `domutils@>=4.1.0`.
