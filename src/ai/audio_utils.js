const fs = require('fs');
const path = require('path');

const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB (~15 min de áudio comprimido)

const MAPA_MIME_AUDIO = {
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.mp3': 'audio/mp3',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.webm': 'audio/webm',
  '.aac': 'audio/aac'
};

/**
 * Resolve o MIME type compatível com a API Gemini para arquivos de áudio.
 * Suporta gravações diretas do navegador (Chrome/Android .webm, Safari/iOS .m4a/.mp4)
 * e uploads manuais (.mp3, .wav, .ogg, .aac).
 */
function obterMimeTypeAudio(caminhoArquivo, mimeFallback = '') {
  const ext = path.extname(String(caminhoArquivo || '')).toLowerCase();
  if (MAPA_MIME_AUDIO[ext]) {
    return MAPA_MIME_AUDIO[ext];
  }
  const mimeLimpo = String(mimeFallback || '').split(';')[0].trim().toLowerCase();
  if (mimeLimpo === 'video/webm') return 'audio/webm';
  if (mimeLimpo === 'video/mp4') return 'audio/mp4';
  if (mimeLimpo.startsWith('audio/')) {
    if (mimeLimpo === 'audio/mpeg') return 'audio/mp3';
    if (mimeLimpo === 'audio/x-m4a') return 'audio/mp4';
    return mimeLimpo;
  }
  return 'audio/mp4';
}

/**
 * Valida existência, tamanho e extensão/MIME de um arquivo de áudio antes de enviar à IA.
 */
function validarArquivoAudio(caminhoArquivo, opcoes = {}) {
  const maxBytes = Number(opcoes.maxBytes || MAX_AUDIO_BYTES);
  if (!caminhoArquivo || typeof caminhoArquivo !== 'string') {
    return { valido: false, erro: 'Caminho do arquivo de áudio não informado.', tamanhoBytes: 0, mimeType: '' };
  }
  if (!fs.existsSync(caminhoArquivo)) {
    return { valido: false, erro: 'Arquivo de áudio não encontrado no servidor.', tamanhoBytes: 0, mimeType: '' };
  }
  let stat;
  try {
    stat = fs.statSync(caminhoArquivo);
  } catch (err) {
    return { valido: false, erro: `Não foi possível ler o arquivo de áudio (${err.message}).`, tamanhoBytes: 0, mimeType: '' };
  }
  if (!stat.isFile() || stat.size <= 0) {
    return { valido: false, erro: 'Arquivo de áudio está vazio.', tamanhoBytes: 0, mimeType: '' };
  }
  if (stat.size > maxBytes) {
    const limiteMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      valido: false,
      erro: `Arquivo de áudio excede o limite máximo de ${limiteMb} MB.`,
      tamanhoBytes: stat.size,
      mimeType: ''
    };
  }
  const mimeType = obterMimeTypeAudio(caminhoArquivo, opcoes.mimeFallback || '');
  return {
    valido: true,
    erro: null,
    tamanhoBytes: stat.size,
    mimeType
  };
}

/**
 * Converte um arquivo de áudio em disco para o formato inlineData esperado pelo SDK Gemini.
 */
function audioParaGenerativePart(caminhoArquivo, mimeFallback = '', validacaoPrevia = null) {
  const validacao = validacaoPrevia && typeof validacaoPrevia === 'object'
    ? validacaoPrevia
    : validarArquivoAudio(caminhoArquivo, { mimeFallback });
  if (!validacao.valido) {
    throw new Error(validacao.erro);
  }
  const buffer = fs.readFileSync(caminhoArquivo);
  return {
    inlineData: {
      data: buffer.toString('base64'),
      mimeType: validacao.mimeType
    }
  };
}

module.exports = {
  MAX_AUDIO_BYTES,
  MAPA_MIME_AUDIO,
  obterMimeTypeAudio,
  validarArquivoAudio,
  audioParaGenerativePart
};
