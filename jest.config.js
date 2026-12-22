// Zona horaria fija no-UTC: CI corre en UTC y ahí `new Date('YYYY-MM-DD')`
// no muestra el corrimiento de un día que sí ocurre en los dispositivos (UTC-6).
// Se fija aquí para que los workers de Jest la hereden al arrancar.
process.env.TZ = 'America/Mexico_City';

module.exports = {
  preset: 'jest-expo',
  setupFiles: ['<rootDir>/jest.setup.js'],
  testMatch: [
    '<rootDir>/src/**/__tests__/**/*.test.ts',
    '<rootDir>/src/**/__tests__/**/*.test.tsx',
    '<rootDir>/app/**/__tests__/**/*.test.tsx',
  ],
  testPathIgnorePatterns: ['<rootDir>/functions/', '<rootDir>/functions-auth-gen1/', '<rootDir>/node_modules/'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  coverageThreshold: {
    // Baseline medido en Ronda 2; evita regresiones sin romper CI el día uno.
    './src/utils/permissions/': {
      statements: 61,
      branches: 33,
      functions: 56,
      lines: 62,
    },
    './src/services/billing/': {
      statements: 89,
      branches: 70,
      functions: 70,
      lines: 90,
    },
    global: {
      // Línea base medida en septiembre de 2026. Evita regresiones globales
      // mientras se aumenta cobertura de pantallas y flujos de integración.
      statements: 50,
      branches: 33,
      functions: 49,
      lines: 52,
    },
  },
};
