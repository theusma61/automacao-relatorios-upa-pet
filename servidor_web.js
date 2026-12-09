/**
 * Entrypoint raiz de compatibilidade (Docker / VPS / npm start).
 * O código-fonte organizado reside em ./src/server.js.
 */
const serverModule = require('./src/server');

if (require.main === module && typeof serverModule.bootServidor === 'function') {
  serverModule.bootServidor();
}

module.exports = serverModule;
