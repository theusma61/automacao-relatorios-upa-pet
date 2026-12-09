const path = require('path');

/**
 * Caminhos canônicos da raiz do projeto.
 * Centraliza a resolução de diretórios para que qualquer módulo em src/**
 * resolva assets, uploads, modelos cirúrgicos, logs e frontend de forma consistente.
 */
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const UPLOADS_DIR = process.env.UPLOAD_PERSISTENT_DIR
  ? path.resolve(process.env.UPLOAD_PERSISTENT_DIR)
  : path.join(ROOT_DIR, 'uploads');
const UPLOADS_FALLBACK_DIR = path.join(ROOT_DIR, 'uploads');
const OUTPUT_DIR = process.env.OUTPUT_PERSISTENT_DIR
  ? path.resolve(process.env.OUTPUT_PERSISTENT_DIR)
  : null;
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const MODELOS_CIRURGICOS_DIR = path.join(ROOT_DIR, 'modelos_cirurgicos');
const FRONTEND_PUBLIC_DIR = path.join(ROOT_DIR, 'frontend', 'public');
const FRONTEND_DIST_DIR = path.join(ROOT_DIR, 'frontend', 'dist');

module.exports = {
  ROOT_DIR,
  ASSETS_DIR,
  UPLOADS_DIR,
  UPLOADS_FALLBACK_DIR,
  OUTPUT_DIR,
  LOGS_DIR,
  MODELOS_CIRURGICOS_DIR,
  FRONTEND_PUBLIC_DIR,
  FRONTEND_DIST_DIR
};
