/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  // Only TypeScript: the compiled @devlink/contracts output is already JS.
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/../tsconfig.json' }] },
  transformIgnorePatterns: ['/node_modules/', '/dist/'],
  collectCoverageFrom: [
    '**/*.service.ts',
    '**/*.mapper.ts',
    '**/utils/**/*.ts',
    '**/pagination/**/*.ts',
    '!**/generated/**',
  ],
  coverageDirectory: '../coverage',
  coverageReporters: ['text-summary', 'lcov', 'html'],
  testEnvironment: 'node',
  clearMocks: true,
  restoreMocks: true,
};
