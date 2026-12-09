/**
 * Serviço de Dicionário de Frases / Templates por Órgão (Multi-Tenant por Usuário)
 * - CRUD de templates personalizados por órgão e categoria (NORMAL | ALTERACAO | OBSERVACAO)
 * - Extração inteligente de frases recorrentes a partir de até 10 PDFs/DOCXs anteriores
 * - Extração direta a partir de laudos já emitidos no Vetaro (ExameLaudo.laudoEstruturado)
 */

const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { prisma } = require('../config/db');

const CATEGORIAS_VALIDAS = new Set(['NORMAL', 'ALTERACAO', 'OBSERVACAO']);
const MODOS_INSERCAO_VALIDOS = new Set(['SUBSTITUIR', 'ANEXAR']);
const ORIGENS_VALIDAS = new Set(['MANUAL', 'PDF', 'HISTORICO', 'SISTEMA']);

function removerAcentosUpper(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

const ALIAS_ORGAOS = [
  { re: /^BEX(IGA)?\b|VESICULA URINARIA/, canonico: 'BEXIGA' },
  { re: /^RIM ESQ(UERDO)?\b|^RE\b/, canonico: 'RIM ESQUERDO' },
  { re: /^RIM DIR(EITO)?\b|^RD\b/, canonico: 'RIM DIREITO' },
  { re: /^RINS\b/, canonico: 'RINS' },
  { re: /^FIG(ADO)?\b/, canonico: 'FÍGADO' },
  { re: /^VESICULA BILIAR|^VB\b/, canonico: 'VESÍCULA BILIAR' },
  { re: /^BACO\b/, canonico: 'BAÇO' },
  { re: /^ESTOMAGO\b|^EST\b/, canonico: 'ESTÔMAGO' },
  { re: /^ALCAS INTESTINAIS|^INTESTINO|^TRATO GASTROINTESTINAL/, canonico: 'ALÇAS INTESTINAIS' },
  { re: /^ADRENAL ESQ|^AE\b/, canonico: 'ADRENAL ESQUERDA' },
  { re: /^ADRENAL DIR|^AD\b/, canonico: 'ADRENAL DIREITA' },
  { re: /^ADRENAIS\b/, canonico: 'ADRENAIS' },
  { re: /^PANCREAS\b|^PANC\b/, canonico: 'PÂNCREAS' },
  { re: /^UTERO\b/, canonico: 'ÚTERO' },
  { re: /^PROSTATA\b|^PROST\b/, canonico: 'PRÓSTATA' },
  { re: /^OVARIO/, canonico: 'OVÁRIOS' },
  { re: /^TESTICULO/, canonico: 'TESTÍCULOS' },
  { re: /^CAVIDADE ABDOMINAL|^PERITONIO|^LIQUIDO LIVRE/, canonico: 'CAVIDADE ABDOMINAL' },
  { re: /^LINFONODO/, canonico: 'LINFONODOS' }
];

function normalizarOrgaoTemplate(orgao = '') {
  const limpo = String(orgao || '').trim().replace(/\s{2,}/g, ' ');
  if (!limpo) return 'GERAL';
  const semAcento = removerAcentosUpper(limpo);
  for (const item of ALIAS_ORGAOS) {
    if (item.re.test(semAcento)) return item.canonico;
  }
  return limpo.toUpperCase().slice(0, 60);
}

function normalizarCategoria(cat = '') {
  const c = removerAcentosUpper(cat);
  if (c === 'NORMAL' || c === 'NORMALIDADE') return 'NORMAL';
  if (c === 'OBSERVACAO' || c === 'OBS' || c === 'LIMITACAO') return 'OBSERVACAO';
  return CATEGORIAS_VALIDAS.has(c) ? c : 'ALTERACAO';
}

function normalizarModoInsercao(modo = '', categoria = 'ALTERACAO') {
  const m = removerAcentosUpper(modo);
  if (MODOS_INSERCAO_VALIDOS.has(m)) return m;
  return categoria === 'NORMAL' ? 'SUBSTITUIR' : 'ANEXAR';
}

function normalizarOrigem(origem = '') {
  const o = removerAcentosUpper(origem);
  return ORIGENS_VALIDAS.has(o) ? o : 'MANUAL';
}

function limparTextoTemplate(texto = '', limite = 2000) {
  return String(texto || '').replace(/\r\n/g, '\n').trim().slice(0, limite);
}

function chaveDeduplicacao(orgao, texto) {
  return `${normalizarOrgaoTemplate(orgao)}::${removerAcentosUpper(texto).replace(/[^A-Z0-9]+/g, ' ').trim()}`;
}

/**
 * Generaliza medidas pontuais (ex: "medindo aproximadamente 4,17 cm") para reaproveitamento em templates.
 */
function generalizarMedidasFrase(texto = '') {
  return String(texto || '')
    .replace(/\b\d+[.,]\d+\s*(cm|mm)\b/gi, '[medida] $1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function sugerirTituloCurto(orgao, texto, categoria) {
  if (categoria === 'NORMAL') return 'Normal padrão';
  const lower = removerAcentosUpper(texto);
  const regras = [
    [/ESPESSAM.*PARED|PARED.*ESPESS/, 'Espessamento parietal'],
    [/SEDIMENTO|CRISTAL/, 'Sedimento urinário'],
    [/LITI|CALCULO|UROLIT|NEFROLIT/, 'Litíase / cálculo'],
    [/LAMA BILIAR/, 'Lama biliar'],
    [/ESPLENOMEGALIA|BA[CÇ]O.*AUMENTAD/, 'Esplenomegalia'],
    [/HEPATOMEGALIA|ULTRAPASSA.*BORDO COSTAL/, 'Hepatomegalia'],
    [/ECOGENICIDADE.*AUMENTAD|HIPERECOGEN/, 'Ecogenicidade aumentada'],
    [/NEFROPATIA|PERDA.*CORTICOMEDULAR|DEFINICAO CORTICOMEDULAR/, 'Nefropatia crônica'],
    [/PIELECTASIA|DILATACAO.*PELVE/, 'Pielectasia'],
    [/NODUL|FORMACAO NODULAR/, 'Nódulo focal'],
    [/CISTO/, 'Cisto'],
    [/BAIXA REPLECAO|POUCA REPLECAO/, 'Baixa repleção'],
    [/INTERPOSICAO GASOSA|GAS/, 'Interposição gasosa'],
    [/LIQUIDO LIVRE|EFUSAO/, 'Líquido livre'],
    [/LINFONODOMEGALIA|LINFONODO.*AUMENT/, 'Linfonodomegalia']
  ];
  for (const [re, titulo] of regras) {
    if (re.test(lower)) return titulo;
  }
  const palavras = String(texto || '').trim().split(/\s+/).slice(0, 4).join(' ');
  return (palavras || `Alteração ${orgao}`).slice(0, 42);
}

function detectarCategoriaPorTexto(texto = '', diagDif = '') {
  if (String(diagDif || '').trim().length > 0) return 'ALTERACAO';
  const up = removerAcentosUpper(texto);
  if (/NAO VISUALIZAD|INTERPOSICAO GASOSA|BAIXA REPLECAO|PREJUDICAD/.test(up)) return 'OBSERVACAO';
  if (/SEM ALTERACOES|PRESERVAD|HABITUAL|NORMOESPESS|REGULARES/.test(up) && !/AUMENTAD|ESPESSAD|IRREGULAR|NODUL|SEDIMENTO|LITI|LAMA|DILATAD|PERDA DE|HETEROGENE/.test(up)) {
    return 'NORMAL';
  }
  return 'ALTERACAO';
}

async function listarTemplatesUsuario(usuarioId, { orgao = null } = {}) {
  const where = { usuarioId };
  if (orgao) {
    where.orgao = normalizarOrgaoTemplate(orgao);
  }
  return prisma.templateFraseOrgao.findMany({
    where,
    orderBy: [{ orgao: 'asc' }, { vezesUsado: 'desc' }, { ordem: 'asc' }, { criadoEm: 'desc' }]
  });
}

async function criarTemplateUsuario(usuarioId, dados = {}) {
  const orgao = normalizarOrgaoTemplate(dados.orgao);
  const titulo = String(dados.titulo || '').trim().slice(0, 48);
  const texto = limparTextoTemplate(dados.texto);
  if (!titulo) throw new Error('Informe um nome curto para o botão do template.');
  if (!texto) throw new Error('Informe o texto da frase do template.');

  const categoria = normalizarCategoria(dados.categoria);
  const modoInsercao = normalizarModoInsercao(dados.modoInsercao, categoria);
  const diagDif = limparTextoTemplate(dados.diagDif || '', 600) || null;
  const origem = normalizarOrigem(dados.origem || 'MANUAL');

  return prisma.templateFraseOrgao.create({
    data: {
      usuarioId,
      orgao,
      titulo,
      categoria,
      texto,
      diagDif,
      modoInsercao,
      origem
    }
  });
}

async function criarTemplatesEmLote(usuarioId, lista = []) {
  if (!Array.isArray(lista) || lista.length === 0) {
    return { criados: [], ignoradosDuplicados: 0 };
  }
  const existentes = await listarTemplatesUsuario(usuarioId);
  const chavesExistentes = new Set(existentes.map((t) => chaveDeduplicacao(t.orgao, t.texto)));

  const criados = [];
  let ignoradosDuplicados = 0;

  for (const item of lista.slice(0, 60)) {
    const texto = limparTextoTemplate(item?.texto);
    const orgao = normalizarOrgaoTemplate(item?.orgao);
    if (!texto) continue;

    const chave = chaveDeduplicacao(orgao, texto);
    if (chavesExistentes.has(chave)) {
      ignoradosDuplicados += 1;
      continue;
    }
    chavesExistentes.add(chave);

    const categoria = normalizarCategoria(item?.categoria || detectarCategoriaPorTexto(texto, item?.diagDif));
    const titulo = String(item?.titulo || sugerirTituloCurto(orgao, texto, categoria)).trim().slice(0, 48);
    const modoInsercao = normalizarModoInsercao(item?.modoInsercao, categoria);
    const diagDif = limparTextoTemplate(item?.diagDif || '', 600) || null;
    const origem = normalizarOrigem(item?.origem || 'HISTORICO');

    const salvo = await prisma.templateFraseOrgao.create({
      data: {
        usuarioId,
        orgao,
        titulo,
        categoria,
        texto,
        diagDif,
        modoInsercao,
        origem
      }
    });
    criados.push(salvo);
  }

  return { criados, ignoradosDuplicados };
}

async function atualizarTemplateUsuario(usuarioId, id, dados = {}) {
  const existente = await prisma.templateFraseOrgao.findFirst({ where: { id, usuarioId } });
  if (!existente) throw new Error('Template não encontrado.');

  const categoria = dados.categoria !== undefined ? normalizarCategoria(dados.categoria) : existente.categoria;
  const updateData = {
    orgao: dados.orgao !== undefined ? normalizarOrgaoTemplate(dados.orgao) : existente.orgao,
    titulo: dados.titulo !== undefined ? String(dados.titulo).trim().slice(0, 48) : existente.titulo,
    categoria,
    texto: dados.texto !== undefined ? limparTextoTemplate(dados.texto) : existente.texto,
    diagDif: dados.diagDif !== undefined ? (limparTextoTemplate(dados.diagDif, 600) || null) : existente.diagDif,
    modoInsercao: dados.modoInsercao !== undefined ? normalizarModoInsercao(dados.modoInsercao, categoria) : existente.modoInsercao
  };

  if (!updateData.titulo) throw new Error('O título do template não pode ficar vazio.');
  if (!updateData.texto) throw new Error('O texto do template não pode ficar vazio.');

  return prisma.templateFraseOrgao.update({
    where: { id: existente.id },
    data: updateData
  });
}

async function excluirTemplateUsuario(usuarioId, id) {
  const existente = await prisma.templateFraseOrgao.findFirst({ where: { id, usuarioId } });
  if (!existente) throw new Error('Template não encontrado.');
  await prisma.templateFraseOrgao.delete({ where: { id: existente.id } });
  return { excluido: true, id: existente.id };
}

async function registrarUsoTemplate(usuarioId, id) {
  const existente = await prisma.templateFraseOrgao.findFirst({ where: { id, usuarioId } });
  if (!existente) return null;
  return prisma.templateFraseOrgao.update({
    where: { id: existente.id },
    data: { vezesUsado: { increment: 1 } }
  });
}

async function listarLaudosDisponiveisParaImportacao(usuarioId, { busca = '', limite = 30 } = {}) {
  const take = Math.min(50, Math.max(1, Number(limite) || 30));
  const where = { usuarioId };
  const q = String(busca || '').trim();
  if (q) {
    where.OR = [
      { pacienteNome: { contains: q, mode: 'insensitive' } },
      { tutorNome: { contains: q, mode: 'insensitive' } }
    ];
  }
  const exames = await prisma.exameLaudo.findMany({
    where,
    orderBy: { criadoEm: 'desc' },
    take,
    select: {
      id: true,
      pacienteNome: true,
      pacienteEspecie: true,
      tutorNome: true,
      dataExame: true,
      laudoEstruturado: true,
      criadoEm: true
    }
  });

  return exames.map((ex) => ({
    id: ex.id,
    pacienteNome: ex.pacienteNome,
    pacienteEspecie: ex.pacienteEspecie,
    tutorNome: ex.tutorNome || '',
    dataExame: ex.dataExame,
    criadoEm: ex.criadoEm,
    orgaosQtd: Array.isArray(ex.laudoEstruturado) ? ex.laudoEstruturado.length : 0
  }));
}

/**
 * Extração determinística local (0 tokens) a partir de um array de laudos estruturados.
 * Agrupa por órgão + frase generalizada, conta recorrência e sugere categoria/título.
 */
function extrairCandidatosDeLaudosEstruturadosLocal(laudosArray = [], origem = 'HISTORICO') {
  const mapa = new Map();

  for (const laudo of laudosArray) {
    if (!Array.isArray(laudo)) continue;
    for (const item of laudo) {
      const textoBruto = limparTextoTemplate(item?.texto || '');
      if (textoBruto.length < 18) continue;
      const orgao = normalizarOrgaoTemplate(item?.orgao || '');
      const textoGen = generalizarMedidasFrase(textoBruto);
      const diagDif = limparTextoTemplate(item?.diagDif || '', 600);
      const chave = chaveDeduplicacao(orgao, textoGen);

      const atual = mapa.get(chave);
      if (atual) {
        atual.ocorrencias += 1;
        if (!atual.diagDif && diagDif) atual.diagDif = diagDif;
      } else {
        const categoria = detectarCategoriaPorTexto(textoGen, diagDif);
        mapa.set(chave, {
          orgao,
          titulo: sugerirTituloCurto(orgao, textoGen, categoria),
          categoria,
          modoInsercao: categoria === 'NORMAL' ? 'SUBSTITUIR' : 'ANEXAR',
          texto: textoGen,
          diagDif,
          ocorrencias: 1,
          origem
        });
      }
    }
  }

  return Array.from(mapa.values())
    .sort((a, b) => b.ocorrencias - a.ocorrencias || a.orgao.localeCompare(b.orgao))
    .slice(0, 40);
}

async function extrairTemplatesDeLaudosDoSite(usuarioId, exameIds = [], apiKey = '', opcoes = {}) {
  const ids = Array.isArray(exameIds) ? exameIds.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20) : [];
  if (ids.length === 0) {
    throw new Error('Selecione ao menos 1 laudo emitido para extrair frases.');
  }

  const exames = await prisma.exameLaudo.findMany({
    where: { usuarioId, id: { in: ids } },
    select: { id: true, laudoEstruturado: true }
  });
  if (exames.length === 0) {
    throw new Error('Nenhum laudo encontrado para esta conta.');
  }

  const laudos = exames.map((e) => e.laudoEstruturado).filter(Array.isArray);
  const candidatosLocais = extrairCandidatosDeLaudosEstruturadosLocal(laudos, 'HISTORICO');

  // Se modo local ou sem API key, retorna diretamente a extração determinística de alta precisão (0 tokens)
  if (opcoes?.usarMockLocal === true || !String(apiKey || '').trim()) {
    return {
      candidatos: candidatosLocais,
      laudosAnalisados: exames.length,
      modo: 'local'
    };
  }

  // Opcionalmente refina títulos e deduplica semanticamente com Gemini Flash Lite
  try {
    const genAI = new GoogleGenerativeAI(String(apiKey).trim());
    const model = genAI.getGenerativeModel({
      model: String(process.env.GEMINI_TEMPLATES_MODEL || 'gemini-3.5-flash-lite').trim(),
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    });
    const prompt = `Você é um organizador de dicionário de frases ultrassonográficas veterinárias.
Receba a lista abaixo de frases extraídas de laudos anteriores do mesmo médico veterinário, deduplicando frases semanticamente equivalentes do mesmo órgão e mantendo o estilo exato de escrita do veterinário.
Retorne EXCLUSIVAMENTE JSON válido:
{
  "templates": [
    {
      "orgao": "NOME DO ÓRGÃO EM MAIÚSCULAS",
      "titulo": "Nome curto de 2 a 4 palavras para botão",
      "categoria": "NORMAL | ALTERACAO | OBSERVACAO",
      "modoInsercao": "SUBSTITUIR | ANEXAR",
      "texto": "Frase limpa reutilizável (use [medida] cm no lugar de medidas específicas se houver)",
      "diagDif": "DIAGNÓSTICO DIFERENCIAL ou vazio",
      "ocorrencias": 1
    }
  ]
}

FRASES COLETADAS:
${JSON.stringify(candidatosLocais.slice(0, 35))}`;

    const result = await model.generateContent(prompt);
    const parsed = JSON.parse(result.response.text().trim().replace(/^```json\s*/, '').replace(/\s*```$/, ''));
    const lista = Array.isArray(parsed?.templates) ? parsed.templates : [];
    if (lista.length > 0) {
      return {
        candidatos: lista.slice(0, 40).map((t) => {
          const categoria = normalizarCategoria(t.categoria);
          const orgao = normalizarOrgaoTemplate(t.orgao);
          return {
            orgao,
            titulo: String(t.titulo || sugerirTituloCurto(orgao, t.texto, categoria)).trim().slice(0, 48),
            categoria,
            modoInsercao: normalizarModoInsercao(t.modoInsercao, categoria),
            texto: limparTextoTemplate(t.texto),
            diagDif: limparTextoTemplate(t.diagDif || '', 600),
            ocorrencias: Math.max(1, Number(t.ocorrencias) || 1),
            origem: 'HISTORICO'
          };
        }).filter((t) => t.texto.length >= 10),
        laudosAnalisados: exames.length,
        modo: 'ia'
      };
    }
  } catch (err) {
    console.warn('⚠️ [TEMPLATES HISTÓRICO] Fallback local aplicado:', err.message);
  }

  return {
    candidatos: candidatosLocais,
    laudosAnalisados: exames.length,
    modo: 'local'
  };
}

async function extrairTemplatesDePdfs(caminhosArquivos = [], apiKey = '', opcoes = {}) {
  const arquivos = Array.isArray(caminhosArquivos) ? caminhosArquivos.filter(Boolean).slice(0, 10) : [];
  if (arquivos.length === 0) {
    throw new Error('Envie de 1 a 10 arquivos PDF para extrair frases.');
  }

  if (opcoes?.usarMockLocal === true) {
    return {
      candidatos: [
        {
          orgao: 'BEXIGA',
          titulo: 'Espessamento parietal',
          categoria: 'ALTERACAO',
          modoInsercao: 'SUBSTITUIR',
          texto: 'Localizada em topografia habitual, apresentando paredes espessadas e irregularidade de mucosa, associada a discreto sedimento ecogênico em suspensão.',
          diagDif: 'CISTITE INFLAMATÓRIA / INFECCIOSA.',
          ocorrencias: Math.min(arquivos.length, 3),
          origem: 'PDF'
        },
        {
          orgao: 'RIM ESQUERDO',
          titulo: 'Nefropatia crônica',
          categoria: 'ALTERACAO',
          modoInsercao: 'SUBSTITUIR',
          texto: 'Contornos discretamente irregulares, aumento difuso da ecogenicidade cortical e diminuição da definição corticomedular.',
          diagDif: 'NEFROPATIA CRÔNICA, NEFRITE INTERSTICIAL.',
          ocorrencias: Math.min(arquivos.length, 2),
          origem: 'PDF'
        }
      ],
      pdfsAnalisados: arquivos.length,
      modo: 'mock'
    };
  }

  if (!String(apiKey || '').trim()) {
    throw new Error('Chave da API Gemini não configurada para análise de PDFs.');
  }

  const genAI = new GoogleGenerativeAI(String(apiKey).trim());
  const prompt = `Você é um especialista em ultrassonografia veterinária encarregado de montar um DICIONÁRIO PESSOAL DE TEMPLATES de frases a partir de até 10 laudos anteriores em PDF do mesmo veterinário.

REGRAS OBRIGATÓRIAS:
1. Extraia as frases reais que este veterinário costuma escrever para cada órgão, preservando o vocabulário e estilo dele.
2. Separe em categorias:
   - "NORMAL": frase habitual de normalidade do órgão.
   - "ALTERACAO": frase de alteração frequente (ex.: cistite, sedimento, lama biliar, nefropatia crônica, esplenomegalia, hepatopatia, litíase).
   - "OBSERVACAO": limitações técnicas (ex.: baixa repleção, interposição gasosa).
3. REMOVA nomes de pacientes, tutores e datas. Substitua medidas numéricas pontuais por "[medida] cm" quando fizer sentido.
4. Deduplique frases quase idênticas entre os PDFs e conte em "ocorrencias" em quantos laudos ela apareceu.
5. Para cada frase, crie um "titulo" curto (2 a 4 palavras) ideal para botão de atalho rápido, e preencha "diagDif" se houver diagnóstico diferencial associado no laudo.

Retorne EXCLUSIVAMENTE JSON válido:
{
  "templates": [
    {
      "orgao": "BEXIGA",
      "titulo": "Cistite / Espessamento",
      "categoria": "ALTERACAO",
      "modoInsercao": "SUBSTITUIR",
      "texto": "Frase fiel ao estilo do veterinário...",
      "diagDif": "CISTITE INFLAMATÓRIA / INFECCIOSA.",
      "ocorrencias": 2
    }
  ]
}`;

  const partes = [{ text: prompt }];
  for (const caminho of arquivos) {
    const ext = path.extname(caminho).toLowerCase();
    if (ext === '.pdf') {
      partes.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: fs.readFileSync(caminho).toString('base64')
        }
      });
    }
  }

  const modelos = Array.from(
    new Set([
      String(process.env.GEMINI_TEMPLATES_MODEL || '').trim(),
      'gemini-3.5-flash-lite',
      'gemini-flash-lite-latest',
      'gemini-3.8-flash'
    ].filter(Boolean))
  );
  let ultimoErro = null;
  for (const nomeModelo of modelos) {
    try {
      const model = genAI.getGenerativeModel({
        model: nomeModelo,
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
      });
      const result = await model.generateContent(partes);
      const parsed = JSON.parse(result.response.text().trim().replace(/^```json\s*/, '').replace(/\s*```$/, ''));
      const lista = Array.isArray(parsed?.templates) ? parsed.templates : [];
      return {
        candidatos: lista.slice(0, 45).map((t) => {
          const categoria = normalizarCategoria(t.categoria);
          const orgao = normalizarOrgaoTemplate(t.orgao);
          return {
            orgao,
            titulo: String(t.titulo || sugerirTituloCurto(orgao, t.texto, categoria)).trim().slice(0, 48),
            categoria,
            modoInsercao: normalizarModoInsercao(t.modoInsercao, categoria),
            texto: limparTextoTemplate(t.texto),
            diagDif: limparTextoTemplate(t.diagDif || '', 600),
            ocorrencias: Math.max(1, Number(t.ocorrencias) || 1),
            origem: 'PDF'
          };
        }).filter((t) => t.texto.length >= 10),
        pdfsAnalisados: arquivos.length,
        modo: 'ia'
      };
    } catch (err) {
      ultimoErro = err;
    }
  }

  throw new Error(`Falha ao extrair frases dos PDFs: ${ultimoErro?.message || 'erro desconhecido'}`);
}

module.exports = {
  normalizarOrgaoTemplate,
  generalizarMedidasFrase,
  sugerirTituloCurto,
  detectarCategoriaPorTexto,
  extrairCandidatosDeLaudosEstruturadosLocal,
  listarTemplatesUsuario,
  criarTemplateUsuario,
  criarTemplatesEmLote,
  atualizarTemplateUsuario,
  excluirTemplateUsuario,
  registrarUsoTemplate,
  listarLaudosDisponiveisParaImportacao,
  extrairTemplatesDeLaudosDoSite,
  extrairTemplatesDePdfs
};
