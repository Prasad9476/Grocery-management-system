export default {
  transform: {},
  testEnvironment: 'node',
  testTimeout: 30000,
  setupFilesAfterEnv: ['./tests/setup.js'],
  globalTeardown: './tests/globalTeardown.js',
};

