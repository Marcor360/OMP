module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/firestore-rules/**/*.test.ts'],
  // Los modulos compartidos con Functions importan con extension .js.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  transform: {
    '^.+\\.tsx?$': ['babel-jest', { presets: ['babel-preset-expo'] }],
  },
};
