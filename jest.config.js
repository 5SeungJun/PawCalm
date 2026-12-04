const jestPreset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    ...jestPreset.moduleNameMapper,
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transform: {
    ...jestPreset.transform,
    '\\.sql$': '<rootDir>/jest/rawSqlTransformer.js',
  },
  testPathIgnorePatterns: ['/node_modules/', '/dist/', '/\\.expo/'],
};
