const { TestEnvironment } = require('jest-environment-node');
const { JSDOM } = require('jsdom');

// El entorno jsdom completo define `window` sin permitir cambios y el preset de
// React Native 0.88 necesita redefinirlo. Estas pruebas solo usan DOMParser.
module.exports = class DomParserEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    this.global.DOMParser = new JSDOM().window.DOMParser;
  }
};
