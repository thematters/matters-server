export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/build/'],
  testRegex: '(/__tests__/.*|(\\.|/)(test|spec))\\.js$',
  moduleFileExtensions: ['js', 'json'],
  testPathIgnorePatterns: ['/node_modules/'],
  // Vendored CJS shims / cheerio-select are linked from node_modules; exclude
  // their real paths so coverage does not attribute hits to vendor/.
  coveragePathIgnorePatterns: ['/node_modules/', '<rootDir>/vendor/'],
  globalSetup: '<rootDir>/db/globalTestSetup.js',
  coverageDirectory: './coverage/',
  collectCoverage: true,
}
