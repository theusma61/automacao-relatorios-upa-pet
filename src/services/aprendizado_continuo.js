/**
 * Serviço de Aprendizado Contínuo pelo Diff de Edições (laudoOriginalIA × laudo final)
 *
 * Compara o texto e os diagnósticos diferenciais gerados originalmente pela IA contra
 * as edições finais salvas/recompiladas pelo médico veterinário no Vetaro Studio.
 * Após 3+ ocorrências do mesmo padrão em exames distintos (jobId), a preferência é
 * promovida automaticamente para "ATIVA" e injetada nas instruções da IA.
 */

const { prisma } = require('../config/db');
const { textoIndicaNormalidade } = require('./telemetria_edicoes');

const LIMIAR_ATIVACAO_PADRAO = 3;
const LIMIAR_OBSERVACAO_PADRAO = 2;

const CATEGORIAS_VALIDAS = new Set([
  'TERMINOLOGIA',
  'DIAG_DIF',
  'DESCRICAO_NORMAL',
  'DESCRICAO_AJUSTE'
]);

const STATUS_VALIDOS = new Set([
  'EM_OBSERVACAO',
  'ATIVA',
  'PAUSADA',
  'IGNORADA'
]);

const ALIAS_ORGAOS_APRENDIZADO = [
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
  { re: /^ADRENAL\b|^GLANDULA ADRENAL|^ADRENAIS\b/, canonico: 'ADRENAIS' },
  { re: /^PANCREAS\b|^PANC\b/, canonico: 'PÂNCREAS' },
  { re: /^UTERO\b/, canonico: 'ÚTERO' },
  { re: /^OVARIO/, canonico: 'OVÁRIOS' },
  { re: /^PROSTATA\b|^PROST\b/, canonico: 'PRÓSTATA' },
  { re: /^TESTICULO/, canonico: 'TESTÍCULOS' },
  { re: /^CAVIDADE ABDOMINAL|^PERITONIO|^LIQUIDO LIVRE/, canonico: 'CAVIDADE ABDOMINAL' },
  { re: /^LINFONODO/, canonico: 'LINFONODOS' },
  { re: /^CONSIDERACOES|^CONCLUSAO|^IMPRESSAO/, canonico: 'CONSIDERAÇÕES' }
];

const STOPWORDS_PT = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas',
  'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'por', 'para', 'com', 'sem', 'e', 'ou', 'que', 'se', 'ao', 'aos',
  'a', 'as', 'pelo', 'pela', 'pelos', 'pelas', 'entre', 'sobre'
]);

const PARES_POLARIDADE_CLINICA = [
  ['sem', 'com'],
  ['ausencia', 'presenca'],
  ['normal', 'alterado'],
  ['normal', 'alterada'],
  ['normais', 'alterados'],
  ['normais', 'alteradas'],
  ['preservada', 'reduzida'],
  ['preservada', 'diminuida'],
  ['preservada', 'aumentada'],
  ['preservada', 'perdida'],
  ['preservadas', 'reduzidas'],
  ['preservadas', 'aumentadas'],
  ['preservados', 'reduzidos'],
  ['preservados', 'aumentados'],
  ['homogeneo', 'heterogeneo'],
  ['homogenea', 'heterogenea'],
  ['regulares', 'irregulares'],
  ['regular', 'irregular'],
  ['lisa', 'irregular'],
  ['liso', 'irregular'],
  ['normoespessas', 'espessadas'],
  ['normoespessa', 'espessada'],
  ['finas', 'espessadas'],
  ['fina', 'espessada'],
  ['anecogenico', 'hiperecogenico'],
  ['anecogenico', 'hipoecogenico'],
  ['anecogenico', 'ecogenico'],
  ['anecoico', 'hiperecoico'],
  ['anecoico', 'hipoecoico'],
  ['habitual', 'alterada'],
  ['habitual', 'alterado'],
  ['esquerdo', 'direito'],
  ['esquerda', 'direita']
];

const MAPA_POLARIDADE = (() => {
  const mapa = new Map();
  for (const [a, b] of PARES_POLARIDADE_CLINICA) {
    if (!mapa.has(a)) mapa.set(a, new Set());
    if (!mapa.has(b)) mapa.set(b, new Set());
    mapa.get(a).add(b);
    mapa.get(b).add(a);
  }
  return mapa;
})();

function removerAcentos(str = '') {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizarOrgaoAprendizado(orgao = '') {
  const limpo = String(orgao || '').trim().replace(/\s{2,}/g, ' ');
  if (!limpo) return 'GERAL';
  const semAcentoUpper = removerAcentos(limpo).toUpperCase();
  if (semAcentoUpper === 'GERAL') return 'GERAL';
  for (const item of ALIAS_ORGAOS_APRENDIZADO) {
    if (item.re.test(semAcentoUpper)) return item.canonico;
  }
  return limpo.toUpperCase().slice(0, 60);
}

function mascararMedidasParaDiff(texto = '') {
  return String(texto || '')
    .replace(/\b\d+[,.]\d+\s*[xX×]\s*\d+[,.]\d+(?:\s*[xX×]\s*\d+[,.]\d+)?\s*(?:cm|mm|ml|mL)?\b/g, ' <MED> ')
    .replace(/\b\d+[,.]\d+\s*(?:cm|mm|ml|mL)\b/g, ' <MED> ')
    .replace(/\b[xX][,.][xX]+\s*(?:cm|mm|ml|mL)?\b/g, ' <MED> ')
    .replace(/\b\d+(?:[,.]\d+)?\b/g, ' <NUM> ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarFraseNormalParaTemplate(texto = '') {
  return String(texto || '')
    .replace(/\b\d+[,.]\d+\s*[xX×]\s*\d+[,.]\d+(?:\s*[xX×]\s*\d+[,.]\d+)?\s*(?:cm|mm)?\b/g, 'X,XX cm')
    .replace(/\b\d+[,.]\d+\s*(?:cm|mm)\b/g, 'X,XX cm')
    .replace(/\b[xX][,.][xX]+\s*(?:cm|mm)?\b/g, 'X,XX cm')
    .replace(/\s+/g, ' ')
    .trim();
}

function chaveNormalizadaTexto(texto = '') {
  return removerAcentos(String(texto || ''))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizarParaDiff(texto = '') {
  const mascarado = mascararMedidasParaDiff(texto);
  if (!mascarado) return { raw: [], norm: [] };

  const partes = mascarado.split(/\s+/);
  const raw = [];
  const norm = [];

  for (const parte of partes) {
    if (raw.length >= 180) break;
    if (parte === '<MED>' || parte === '<NUM>') {
      raw.push(parte);
      norm.push(parte.toLowerCase());
      continue;
    }
    const limpo = parte.replace(/^[.,;:!?()[\]{}"']+|[.,;:!?()[\]{}"']+$/g, '');
    if (!limpo) continue;
    const n = removerAcentos(limpo).toLowerCase();
    if (!n) continue;
    raw.push(limpo);
    norm.push(n);
  }

  return { raw, norm };
}

/**
 * Calcula operações de LCS entre sequências de tokens normalizados e agrupa em spans:
 * - { tipo: 'sub', antesRaw, depoisRaw, antesNorm, depoisNorm }
 * - { tipo: 'ins', depoisRaw, depoisNorm }
 * - { tipo: 'del', antesRaw, antesNorm }
 */
function extrairSpansDiffTexto(textoAntes = '', textoDepois = '') {
  const tokA = tokenizarParaDiff(textoAntes);
  const tokB = tokenizarParaDiff(textoDepois);
  const m = tokA.norm.length;
  const n = tokB.norm.length;

  if (m === 0 && n === 0) return [];
  if (m === 0) {
    return [{
      tipo: 'ins',
      antesRaw: [],
      antesNorm: [],
      depoisRaw: tokB.raw,
      depoisNorm: tokB.norm
    }];
  }
  if (n === 0) {
    return [{
      tipo: 'del',
      antesRaw: tokA.raw,
      antesNorm: tokA.norm,
      depoisRaw: [],
      depoisNorm: []
    }];
  }

  // Tabela DP LCS
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (tokA.norm[i] === tokB.norm[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (tokA.norm[i] === tokB.norm[j]) {
      ops.push({ op: 'eq', i, j });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ op: 'del', i });
      i++;
    } else {
      ops.push({ op: 'ins', j });
      j++;
    }
  }
  while (i < m) {
    ops.push({ op: 'del', i });
    i++;
  }
  while (j < n) {
    ops.push({ op: 'ins', j });
    j++;
  }

  const spans = [];
  let idx = 0;
  while (idx < ops.length) {
    if (ops[idx].op === 'eq') {
      idx++;
      continue;
    }
    const dels = [];
    const ins = [];
    while (idx < ops.length && ops[idx].op !== 'eq') {
      if (ops[idx].op === 'del') dels.push(ops[idx].i);
      else ins.push(ops[idx].j);
      idx++;
    }
    const antesRaw = dels.map((p) => tokA.raw[p]);
    const antesNorm = dels.map((p) => tokA.norm[p]);
    const depoisRaw = ins.map((p) => tokB.raw[p]);
    const depoisNorm = ins.map((p) => tokB.norm[p]);

    if (antesNorm.length > 0 && depoisNorm.length > 0) {
      spans.push({ tipo: 'sub', antesRaw, antesNorm, depoisRaw, depoisNorm });
    } else if (depoisNorm.length > 0) {
      spans.push({ tipo: 'ins', antesRaw: [], antesNorm: [], depoisRaw, depoisNorm });
    } else if (antesNorm.length > 0) {
      spans.push({ tipo: 'del', antesRaw, antesNorm, depoisRaw: [], depoisNorm: [] });
    }
  }

  return spans;
}

function ehMudancaPolaridadeClinica(antesNorm = [], depoisNorm = []) {
  const setA = new Set(antesNorm);
  const setB = new Set(depoisNorm);

  for (const tokA of setA) {
    const opostos = MAPA_POLARIDADE.get(tokA);
    if (!opostos) continue;
    for (const tokB of setB) {
      if (opostos.has(tokB)) return true;
    }
  }

  // Mudanças de negação dentro do mesmo trecho (ex.: "sem alterações" -> "com alterações")
  const temNegA = setA.has('sem') || setA.has('nao') || setA.has('ausencia');
  const temNegB = setB.has('sem') || setB.has('nao') || setB.has('ausencia');
  if (temNegA !== temNegB) return true;

  return false;
}

function spanContemPlaceholderOuRuido(tokensNorm = [], { minPalavras = 1, maxPalavras = 4 } = {}) {
  if (!Array.isArray(tokensNorm) || tokensNorm.length < minPalavras || tokensNorm.length > maxPalavras) {
    return true;
  }
  if (tokensNorm.some((t) => t === '<med>' || t === '<num>')) return true;
  const naoStop = tokensNorm.filter((t) => !STOPWORDS_PT.has(t));
  if (naoStop.length === 0) return true;
  if (tokensNorm.length === 1 && tokensNorm[0].length < 4) return true;
  return false;
}

function calcularJaccardTokens(textoA = '', textoB = '') {
  const a = new Set(chaveNormalizadaTexto(textoA).split(' ').filter(Boolean));
  const b = new Set(chaveNormalizadaTexto(textoB).split(' ').filter(Boolean));
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

function calcularContainmentMenorNoMaior(textoA = '', textoB = '') {
  const a = new Set(chaveNormalizadaTexto(textoA).split(' ').filter(Boolean));
  const b = new Set(chaveNormalizadaTexto(textoB).split(' ').filter(Boolean));
  const menor = Math.min(a.size, b.size);
  if (menor === 0) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / menor;
}

function ehCaixaAltaClinica(str = '') {
  const s = String(str || '').trim();
  if (!s || !/[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(s)) return false;
  return s === s.toUpperCase() && !/[a-záéíóúâêôãõç]/.test(s);
}

function extrairTermosDiagDif(str = '') {
  return String(str || '')
    .split(/[,;/\n]+/)
    .map((item) => item.trim().replace(/\.$/, '').trim())
    .filter(Boolean);
}

function construirInstrucaoPadrao({
  categoria,
  subtipo,
  orgao,
  padraoAntes,
  padraoDepois
}) {
  const escopo = orgao === 'GERAL' ? 'em todos os órgãos' : `no órgão "${orgao}"`;
  if (categoria === 'TERMINOLOGIA') {
    return `Prefira o termo "${padraoDepois}" em vez de "${padraoAntes}" ${escopo}.`;
  }
  if (subtipo === 'DIAG_DIF_OMITIR') {
    return orgao === 'GERAL'
      ? 'O veterinário costuma omitir o campo de diagnósticos diferenciais ("diagDif": ""); deixe-o vazio quando não solicitado.'
      : `Para "${orgao}", deixe o campo "diagDif" vazio ("") quando não houver necessidade explícita de diferenciais.`;
  }
  if (subtipo === 'DIAG_DIF_CAIXA') {
    return 'Escreva o campo "diagDif" com capitalização normal de frase (apenas inicial maiúscula), evitando tudo em CAIXA ALTA.';
  }
  if (subtipo === 'DIAG_DIF_SUBSTITUICAO') {
    return `Nos diagnósticos diferenciais ${escopo}, prefira "${padraoDepois}" em vez de "${padraoAntes}".`;
  }
  if (subtipo === 'DIAG_DIF_ADICIONADO') {
    return `Nos diagnósticos diferenciais ${escopo}, quando clinicamente compatível com o quadro alterado, considere incluir "${padraoDepois}".`;
  }
  if (categoria === 'DESCRICAO_NORMAL') {
    return `Quando "${orgao}" estiver confirmado como NORMAL, utilize como referência a redação: "${padraoDepois}".`;
  }
  if (subtipo === 'ADICAO_DESCRICAO') {
    return `Na descrição de "${orgao}" alterado/avaliado, quando aplicável aos achados, inclua a expressão "${padraoDepois}".`;
  }
  if (subtipo === 'REMOCAO_DESCRICAO') {
    return `Evite incluir a expressão "${padraoAntes}" na redação ${escopo}.`;
  }
  return `Aplique a preferência aprendida ${escopo}.`;
}

function criarOuAtualizarCandidato(mapa, {
  chavePadrao,
  categoria,
  subtipo,
  orgao,
  padraoAntes = null,
  padraoDepois = null,
  instrucaoPrompt,
  registro,
  exemploAntes,
  exemploDepois
}) {
  if (!chavePadrao || !registro?.jobId) return;
  if (!mapa.has(chavePadrao)) {
    mapa.set(chavePadrao, {
      chavePadrao,
      categoria,
      subtipo,
      orgao,
      padraoAntes,
      padraoDepois,
      instrucaoPrompt,
      jobsSet: new Set(),
      orgaosOrigemSet: new Set(),
      exemplos: [],
      ultimaOcorrenciaEm: registro.criadoEm ? new Date(registro.criadoEm) : new Date()
    });
  }
  const cand = mapa.get(chavePadrao);
  const orgReg = normalizarOrgaoAprendizado(registro.orgao);
  cand.orgaosOrigemSet.add(orgReg);

  const dataReg = registro.criadoEm ? new Date(registro.criadoEm) : new Date();
  if (dataReg > cand.ultimaOcorrenciaEm) {
    cand.ultimaOcorrenciaEm = dataReg;
  }

  if (!cand.jobsSet.has(registro.jobId)) {
    cand.jobsSet.add(registro.jobId);
    if (cand.exemplos.length < 3) {
      cand.exemplos.push({
        jobId: registro.jobId,
        orgao: orgReg,
        antes: exemploAntes ? String(exemploAntes).slice(0, 260) : null,
        depois: exemploDepois ? String(exemploDepois).slice(0, 260) : null,
        data: dataReg.toISOString()
      });
    }
  }
}

/**
 * Analisa registros de TelemetriaEdicaoLaudo (já deduplicados por jobId + órgão)
 * e extrai padrões recorrentes elegíveis para observação (2+) ou ativação automática (3+).
 */
function extrairPadroesRecorrentesDeRegistros(registros = [], {
  limiarAtivacao = LIMIAR_ATIVACAO_PADRAO,
  limiarObservacao = LIMIAR_OBSERVACAO_PADRAO
} = {}) {
  const lista = Array.isArray(registros) ? registros : [];
  const candidatos = new Map();
  const clustersNormal = new Map(); // orgao -> array de clusters

  for (const reg of lista) {
    if (!reg || !reg.jobId) continue;
    const orgao = normalizarOrgaoAprendizado(reg.orgao);
    const txtAntes = String(reg.textoAntes || '').trim();
    const txtDepois = String(reg.textoDepois || '').trim();
    const diagAntes = String(reg.diagDifAntes || '').trim();
    const diagDepois = String(reg.diagDifDepois || '').trim();
    const iaDisseNormal = Boolean(reg.iaDisseNormal);

    // -----------------------------------------------------------------------
    // 1. PADRÕES DE DIAGNÓSTICOS DIFERENCIAIS (diagDif)
    // -----------------------------------------------------------------------
    if (diagAntes || diagDepois) {
      if (diagAntes && !diagDepois) {
        // Omissão de diagDif
        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: `DIAG_DIF_OMITIR::${orgao}`,
          categoria: 'DIAG_DIF',
          subtipo: 'DIAG_DIF_OMITIR',
          orgao,
          padraoAntes: diagAntes,
          padraoDepois: '',
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'DIAG_DIF',
            subtipo: 'DIAG_DIF_OMITIR',
            orgao,
            padraoAntes: diagAntes,
            padraoDepois: ''
          }),
          registro: reg,
          exemploAntes: diagAntes,
          exemploDepois: '(vazio)'
        });
        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: 'DIAG_DIF_OMITIR::GERAL',
          categoria: 'DIAG_DIF',
          subtipo: 'DIAG_DIF_OMITIR',
          orgao: 'GERAL',
          padraoAntes: 'Diagnósticos diferenciais preenchidos',
          padraoDepois: '(campo vazio)',
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'DIAG_DIF',
            subtipo: 'DIAG_DIF_OMITIR',
            orgao: 'GERAL'
          }),
          registro: reg,
          exemploAntes: diagAntes,
          exemploDepois: '(vazio)'
        });
      } else if (diagAntes && diagDepois) {
        const ehTrocaCaixa =
          ehCaixaAltaClinica(diagAntes) &&
          !ehCaixaAltaClinica(diagDepois) &&
          /[a-záéíóúâêôãõç]/.test(diagDepois) &&
          calcularJaccardTokens(diagAntes, diagDepois) >= 0.7;

        if (ehTrocaCaixa) {
          criarOuAtualizarCandidato(candidatos, {
            chavePadrao: 'DIAG_DIF_CAIXA::GERAL::SENTENCE',
            categoria: 'DIAG_DIF',
            subtipo: 'DIAG_DIF_CAIXA',
            orgao: 'GERAL',
            padraoAntes: 'CAIXA ALTA',
            padraoDepois: 'Capitalização normal',
            instrucaoPrompt: construirInstrucaoPadrao({
              categoria: 'DIAG_DIF',
              subtipo: 'DIAG_DIF_CAIXA',
              orgao: 'GERAL'
            }),
            registro: reg,
            exemploAntes: diagAntes,
            exemploDepois: diagDepois
          });
        } else {
          const termosA = extrairTermosDiagDif(diagAntes);
          const termosB = extrairTermosDiagDif(diagDepois);
          const mapA = new Map(termosA.map((t) => [chaveNormalizadaTexto(t), t]));
          const mapB = new Map(termosB.map((t) => [chaveNormalizadaTexto(t), t]));

          const removidos = termosA.filter((t) => !mapB.has(chaveNormalizadaTexto(t)));
          const adicionados = termosB.filter((t) => !mapA.has(chaveNormalizadaTexto(t)));

          if (removidos.length > 0 && removidos.length === adicionados.length && removidos.length <= 2) {
            for (let k = 0; k < removidos.length; k++) {
              const rTerm = removidos[k];
              const aTerm = adicionados[k];
              const kA = chaveNormalizadaTexto(rTerm);
              const kB = chaveNormalizadaTexto(aTerm);
              if (!kA || !kB || kA === kB) continue;

              criarOuAtualizarCandidato(candidatos, {
                chavePadrao: `DIAG_DIF_SUB::${orgao}::${kA}=>${kB}`,
                categoria: 'DIAG_DIF',
                subtipo: 'DIAG_DIF_SUBSTITUICAO',
                orgao,
                padraoAntes: rTerm,
                padraoDepois: aTerm,
                instrucaoPrompt: construirInstrucaoPadrao({
                  categoria: 'DIAG_DIF',
                  subtipo: 'DIAG_DIF_SUBSTITUICAO',
                  orgao,
                  padraoAntes: rTerm,
                  padraoDepois: aTerm
                }),
                registro: reg,
                exemploAntes: diagAntes,
                exemploDepois: diagDepois
              });

              criarOuAtualizarCandidato(candidatos, {
                chavePadrao: `DIAG_DIF_SUB::GERAL::${kA}=>${kB}`,
                categoria: 'DIAG_DIF',
                subtipo: 'DIAG_DIF_SUBSTITUICAO',
                orgao: 'GERAL',
                padraoAntes: rTerm,
                padraoDepois: aTerm,
                instrucaoPrompt: construirInstrucaoPadrao({
                  categoria: 'DIAG_DIF',
                  subtipo: 'DIAG_DIF_SUBSTITUICAO',
                  orgao: 'GERAL',
                  padraoAntes: rTerm,
                  padraoDepois: aTerm
                }),
                registro: reg,
                exemploAntes: diagAntes,
                exemploDepois: diagDepois
              });
            }
          } else if (removidos.length === 0 && adicionados.length > 0 && adicionados.length <= 3) {
            // Apenas quando a IA já tinha identificado alteração (diagAntes não vazio)
            for (const aTerm of adicionados) {
              const kB = chaveNormalizadaTexto(aTerm);
              if (!kB || kB.length < 4) continue;
              criarOuAtualizarCandidato(candidatos, {
                chavePadrao: `DIAG_DIF_ADD::${orgao}::${kB}`,
                categoria: 'DIAG_DIF',
                subtipo: 'DIAG_DIF_ADICIONADO',
                orgao,
                padraoAntes: diagAntes,
                padraoDepois: aTerm,
                instrucaoPrompt: construirInstrucaoPadrao({
                  categoria: 'DIAG_DIF',
                  subtipo: 'DIAG_DIF_ADICIONADO',
                  orgao,
                  padraoAntes: diagAntes,
                  padraoDepois: aTerm
                }),
                registro: reg,
                exemploAntes: diagAntes,
                exemploDepois: diagDepois
              });
            }
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // Guarda de segurança clínica: falsos normais (iaDisseNormal === true)
    // nunca viram preferências de terminologia, frase normal ou ajuste de texto.
    // -----------------------------------------------------------------------
    if (iaDisseNormal || !txtAntes || !txtDepois) {
      continue;
    }

    // -----------------------------------------------------------------------
    // 2. DESCRIÇÃO DE NORMALIDADE PADRONIZADA (normal antes && normal depois)
    // -----------------------------------------------------------------------
    const antesNormal = textoIndicaNormalidade(txtAntes, diagAntes);
    const depoisNormal = textoIndicaNormalidade(txtDepois, diagDepois);
    const ambosNormais = antesNormal && depoisNormal;
    const mudouTextoNorm = chaveNormalizadaTexto(txtAntes) !== chaveNormalizadaTexto(txtDepois);

    if (ambosNormais && mudouTextoNorm && txtDepois.length >= 20) {
      const templateNormal = normalizarFraseNormalParaTemplate(txtDepois);
      const chaveTemplate = chaveNormalizadaTexto(templateNormal);
      if (chaveTemplate.length >= 12) {
        if (!clustersNormal.has(orgao)) clustersNormal.set(orgao, []);
        const listaClusters = clustersNormal.get(orgao);
        let clusterAlvo = listaClusters.find(
          (c) => c.chaveTemplate === chaveTemplate || calcularJaccardTokens(c.template, templateNormal) >= 0.85
        );
        if (!clusterAlvo) {
          clusterAlvo = {
            orgao,
            chaveTemplate,
            template: templateNormal,
            primeiroAntes: txtAntes,
            jobsSet: new Set(),
            exemplos: [],
            ultimaOcorrenciaEm: reg.criadoEm ? new Date(reg.criadoEm) : new Date()
          };
          listaClusters.push(clusterAlvo);
        }
        const dataReg = reg.criadoEm ? new Date(reg.criadoEm) : new Date();
        if (dataReg > clusterAlvo.ultimaOcorrenciaEm) {
          clusterAlvo.ultimaOcorrenciaEm = dataReg;
        }
        if (!clusterAlvo.jobsSet.has(reg.jobId)) {
          clusterAlvo.jobsSet.add(reg.jobId);
          if (clusterAlvo.exemplos.length < 3) {
            clusterAlvo.exemplos.push({
              jobId: reg.jobId,
              orgao,
              antes: txtAntes.slice(0, 260),
              depois: txtDepois.slice(0, 260),
              data: dataReg.toISOString()
            });
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // 3. TERMINOLOGIA E AJUSTES DE DESCRIÇÃO (LCS por tokens)
    // -----------------------------------------------------------------------
    const spans = extrairSpansDiffTexto(txtAntes, txtDepois);
    const jaccardGeral = calcularJaccardTokens(txtAntes, txtDepois);
    const containmentGeral = calcularContainmentMenorNoMaior(txtAntes, txtDepois);
    const ehReescritaNormalCompleta = ambosNormais && jaccardGeral < 0.55 && containmentGeral < 0.85;

    for (const span of spans) {
      if (span.tipo === 'sub') {
        if (
          spanContemPlaceholderOuRuido(span.antesNorm, { minPalavras: 1, maxPalavras: 4 }) ||
          spanContemPlaceholderOuRuido(span.depoisNorm, { minPalavras: 1, maxPalavras: 4 })
        ) {
          continue;
        }
        const antesStrNorm = span.antesNorm.join(' ');
        const depoisStrNorm = span.depoisNorm.join(' ');
        if (antesStrNorm === depoisStrNorm) continue;
        if (ehMudancaPolaridadeClinica(span.antesNorm, span.depoisNorm)) continue;

        const antesRawStr = span.antesRaw.join(' ');
        const depoisRawStr = span.depoisRaw.join(' ');
        const parKey = `${antesStrNorm}=>${depoisStrNorm}`;

        // Por órgão
        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: `TERMINOLOGIA::${orgao}::${parKey}`,
          categoria: 'TERMINOLOGIA',
          subtipo: 'SUBSTITUICAO_TERMO',
          orgao,
          padraoAntes: antesRawStr,
          padraoDepois: depoisRawStr,
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'TERMINOLOGIA',
            subtipo: 'SUBSTITUICAO_TERMO',
            orgao,
            padraoAntes: antesRawStr,
            padraoDepois: depoisRawStr
          }),
          registro: reg,
          exemploAntes: txtAntes,
          exemploDepois: txtDepois
        });

        // Candidato global (promovido para GERAL apenas se aparecer em >= 2 órgãos distintos)
        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: `TERMINOLOGIA::GERAL::${parKey}`,
          categoria: 'TERMINOLOGIA',
          subtipo: 'SUBSTITUICAO_TERMO',
          orgao: 'GERAL',
          padraoAntes: antesRawStr,
          padraoDepois: depoisRawStr,
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'TERMINOLOGIA',
            subtipo: 'SUBSTITUICAO_TERMO',
            orgao: 'GERAL',
            padraoAntes: antesRawStr,
            padraoDepois: depoisRawStr
          }),
          registro: reg,
          exemploAntes: txtAntes,
          exemploDepois: txtDepois
        });
      } else if (!ehReescritaNormalCompleta && span.tipo === 'ins') {
        if (spanContemPlaceholderOuRuido(span.depoisNorm, { minPalavras: 3, maxPalavras: 18 })) continue;
        if (ehMudancaPolaridadeClinica([], span.depoisNorm)) continue;
        const depoisRawStr = span.depoisRaw.join(' ');
        const normKey = span.depoisNorm.join(' ');

        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: `DESCRICAO_ADD::${orgao}::${normKey}`,
          categoria: 'DESCRICAO_AJUSTE',
          subtipo: 'ADICAO_DESCRICAO',
          orgao,
          padraoAntes: null,
          padraoDepois: depoisRawStr,
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'DESCRICAO_AJUSTE',
            subtipo: 'ADICAO_DESCRICAO',
            orgao,
            padraoDepois: depoisRawStr
          }),
          registro: reg,
          exemploAntes: txtAntes,
          exemploDepois: txtDepois
        });
      } else if (!ehReescritaNormalCompleta && span.tipo === 'del') {
        if (spanContemPlaceholderOuRuido(span.antesNorm, { minPalavras: 2, maxPalavras: 15 })) continue;
        const antesRawStr = span.antesRaw.join(' ');
        const normKey = span.antesNorm.join(' ');

        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: `DESCRICAO_DEL::${orgao}::${normKey}`,
          categoria: 'DESCRICAO_AJUSTE',
          subtipo: 'REMOCAO_DESCRICAO',
          orgao,
          padraoAntes: antesRawStr,
          padraoDepois: null,
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'DESCRICAO_AJUSTE',
            subtipo: 'REMOCAO_DESCRICAO',
            orgao,
            padraoAntes: antesRawStr
          }),
          registro: reg,
          exemploAntes: txtAntes,
          exemploDepois: txtDepois
        });

        criarOuAtualizarCandidato(candidatos, {
          chavePadrao: `DESCRICAO_DEL::GERAL::${normKey}`,
          categoria: 'DESCRICAO_AJUSTE',
          subtipo: 'REMOCAO_DESCRICAO',
          orgao: 'GERAL',
          padraoAntes: antesRawStr,
          padraoDepois: null,
          instrucaoPrompt: construirInstrucaoPadrao({
            categoria: 'DESCRICAO_AJUSTE',
            subtipo: 'REMOCAO_DESCRICAO',
            orgao: 'GERAL',
            padraoAntes: antesRawStr
          }),
          registro: reg,
          exemploAntes: txtAntes,
          exemploDepois: txtDepois
        });
      }
    }
  }

  // Converte clusters de normalidade em candidatos finais
  for (const [orgao, listaClusters] of clustersNormal.entries()) {
    for (const cluster of listaClusters) {
      const chavePadrao = `DESCRICAO_NORMAL::${orgao}::${cluster.chaveTemplate.slice(0, 80)}`;
      candidatos.set(chavePadrao, {
        chavePadrao,
        categoria: 'DESCRICAO_NORMAL',
        subtipo: 'FRASE_NORMAL_PADRAO',
        orgao,
        padraoAntes: cluster.primeiroAntes,
        padraoDepois: cluster.template,
        instrucaoPrompt: construirInstrucaoPadrao({
          categoria: 'DESCRICAO_NORMAL',
          subtipo: 'FRASE_NORMAL_PADRAO',
          orgao,
          padraoAntes: cluster.primeiroAntes,
          padraoDepois: cluster.template
        }),
        jobsSet: cluster.jobsSet,
        orgaosOrigemSet: new Set([orgao]),
        exemplos: cluster.exemplos,
        ultimaOcorrenciaEm: cluster.ultimaOcorrenciaEm
      });
    }
  }

  // Filtra por limiar e consolida duplicatas entre GERAL e órgão específico
  const globaisQualificados = new Set();
  const resultadosBrutos = [];

  for (const cand of candidatos.values()) {
    const ocorrencias = cand.jobsSet.size;
    if (ocorrencias < limiarObservacao) continue;

    // Regras GERAL exigem evidência em >= 2 órgãos distintos (exceto DIAG_DIF_CAIXA)
    if (cand.orgao === 'GERAL' && cand.subtipo !== 'DIAG_DIF_CAIXA' && cand.orgaosOrigemSet.size < 2) {
      continue;
    }

    if (cand.orgao === 'GERAL' && ocorrencias >= limiarAtivacao) {
      const sufixo = cand.chavePadrao.replace(/^([^:]+)::GERAL::/, '$1::');
      globaisQualificados.add(sufixo);
    }

    resultadosBrutos.push(cand);
  }

  const resultadosFinais = [];
  for (const cand of resultadosBrutos) {
    if (cand.orgao !== 'GERAL') {
      const chaveSemOrgao = cand.chavePadrao.replace(`::${cand.orgao}::`, '::');
      if (globaisQualificados.has(chaveSemOrgao)) {
        // Já existe versão GERAL ativa que cobre este órgão
        continue;
      }
    }

    const ocorrencias = cand.jobsSet.size;
    resultadosFinais.push({
      chavePadrao: cand.chavePadrao,
      categoria: cand.categoria,
      subtipo: cand.subtipo,
      orgao: cand.orgao,
      padraoAntes: cand.padraoAntes,
      padraoDepois: cand.padraoDepois,
      instrucaoPrompt: cand.instrucaoPrompt,
      ocorrencias,
      limiarAtivacao,
      jobsEvidencia: Array.from(cand.jobsSet).slice(0, 20),
      exemplosJson: cand.exemplos,
      ultimaOcorrenciaEm: cand.ultimaOcorrenciaEm,
      status: ocorrencias >= limiarAtivacao ? 'ATIVA' : 'EM_OBSERVACAO'
    });
  }

  resultadosFinais.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'ATIVA' ? -1 : 1;
    if (b.ocorrencias !== a.ocorrencias) return b.ocorrencias - a.ocorrencias;
    return b.ultimaOcorrenciaEm - a.ultimaOcorrenciaEm;
  });

  return resultadosFinais;
}

/**
 * Monta o bloco textual de preferências aprendidas para injeção nos prompts da IA.
 */
function construirBlocoPreferenciasAprendidas(preferencias = [], {
  orgaosAlvo = null,
  maxRegras = 20,
  maxCaracteres = 2200
} = {}) {
  const ativas = (Array.isArray(preferencias) ? preferencias : [])
    .filter((p) => p && (!p.status || p.status === 'ATIVA'));

  if (ativas.length === 0) return '';

  let selecionadas = ativas;
  if (Array.isArray(orgaosAlvo) && orgaosAlvo.length > 0) {
    const alvoSet = new Set(orgaosAlvo.map((o) => normalizarOrgaoAprendizado(o)));
    selecionadas = ativas.filter((p) => {
      const org = normalizarOrgaoAprendizado(p.orgao || 'GERAL');
      return org === 'GERAL' || alvoSet.has(org);
    });
  }

  if (selecionadas.length === 0) return '';

  // Prioriza GERAL + maior nº de ocorrências
  const ordenadas = [...selecionadas].sort((a, b) => {
    const aGeral = normalizarOrgaoAprendizado(a.orgao || 'GERAL') === 'GERAL' ? 1 : 0;
    const bGeral = normalizarOrgaoAprendizado(b.orgao || 'GERAL') === 'GERAL' ? 1 : 0;
    if (aGeral !== bGeral) return bGeral - aGeral;
    return Number(b.ocorrencias || 0) - Number(a.ocorrencias || 0);
  });

  const cabecalho = [
    '### PREFERÊNCIAS APRENDIDAS DO VETERINÁRIO (HISTÓRICO DE EDIÇÕES):',
    'Aplique estas preferências de redação e terminologia APENAS quando clinicamente compatíveis com os achados reais deste exame. NUNCA omita ou atenue uma alteração real visível nas imagens, nem substitua um achado patológico por frase de normalidade.'
  ].join('\n');

  const linhas = [];
  let tamanhoAtual = cabecalho.length;

  for (const pref of ordenadas) {
    if (linhas.length >= maxRegras) break;
    const textoRegra = String(pref.instrucaoCustom || pref.instrucaoPrompt || '').trim();
    if (!textoRegra) continue;
    const org = normalizarOrgaoAprendizado(pref.orgao || 'GERAL');
    const prefixoOrgao = org === 'GERAL' ? '[Geral]' : `[${org}]`;
    const linha = `- ${prefixoOrgao} ${textoRegra}`;
    if (tamanhoAtual + linha.length + 1 > maxCaracteres) break;
    linhas.push(linha);
    tamanhoAtual += linha.length + 1;
  }

  if (linhas.length === 0) return '';
  return `${cabecalho}\n${linhas.join('\n')}`;
}

/**
 * Mescla frases de normalidade aprendidas (status ATIVA e categoria DESCRICAO_NORMAL)
 * sobre o mapa base de normalidade do usuário, para que também atuem no resolvedor
 * determinístico de órgãos normais (0 tokens).
 */
function mesclarFrasesNormalidadeComAprendizado(frasesNormalidadeBase = {}, preferencias = []) {
  const resultado = { ...(frasesNormalidadeBase && typeof frasesNormalidadeBase === 'object' ? frasesNormalidadeBase : {}) };
  const ativasNormais = (Array.isArray(preferencias) ? preferencias : []).filter(
    (p) => p && (!p.status || p.status === 'ATIVA') && p.categoria === 'DESCRICAO_NORMAL' && p.padraoDepois
  );

  for (const pref of ativasNormais) {
    const orgaoCanonico = normalizarOrgaoAprendizado(pref.orgao);
    if (!orgaoCanonico || orgaoCanonico === 'GERAL') continue;
    const texto = String(pref.padraoDepois || '').trim();
    if (!texto) continue;
    resultado[orgaoCanonico] = texto;
    const semAcento = removerAcentos(orgaoCanonico).toUpperCase();
    if (semAcento && semAcento !== orgaoCanonico) {
      resultado[semAcento] = texto;
    }
  }

  return resultado;
}

/**
 * Executa a análise completa dos diffs recentes do usuário e persiste/atualiza
 * suas preferências aprendidas no PostgreSQL.
 */
async function analisarEAprenderPadroesUsuario(usuarioId, {
  limiarAtivacao = LIMIAR_ATIVACAO_PADRAO,
  limiarObservacao = LIMIAR_OBSERVACAO_PADRAO,
  diasJanela = 180
} = {}) {
  if (!usuarioId) {
    return {
      totalRegistrosAnalisados: 0,
      totalPadroes: 0,
      totalAtivas: 0,
      totalObservacao: 0,
      novasAtivadas: []
    };
  }

  const desde = new Date(Date.now() - Math.max(1, Number(diasJanela) || 180) * 24 * 60 * 60 * 1000);
  const [registros, existentes] = await Promise.all([
    prisma.telemetriaEdicaoLaudo.findMany({
      where: {
        usuarioId: String(usuarioId),
        criadoEm: { gte: desde }
      },
      orderBy: { criadoEm: 'desc' },
      take: 500
    }),
    prisma.preferenciaAprendidaLaudo.findMany({
      where: { usuarioId: String(usuarioId) }
    })
  ]);

  const padroesDetectados = extrairPadroesRecorrentesDeRegistros(registros, {
    limiarAtivacao,
    limiarObservacao
  });

  const mapaExistentes = new Map(existentes.map((e) => [e.chavePadrao, e]));
  const chavesDetectadas = new Set(padroesDetectados.map((p) => p.chavePadrao));
  const novasAtivadas = [];
  let totalAtivas = 0;
  let totalObservacao = 0;

  for (const padrao of padroesDetectados) {
    const existente = mapaExistentes.get(padrao.chavePadrao);
    const manterManual = Boolean(existente?.statusManual);
    const statusEfetivo = manterManual ? existente.status : padrao.status;

    if (statusEfetivo === 'ATIVA') totalAtivas++;
    else if (statusEfetivo === 'EM_OBSERVACAO') totalObservacao++;

    const acabouDeAtivar = !manterManual && padrao.status === 'ATIVA' && existente?.status !== 'ATIVA';
    const ativadaEm = statusEfetivo === 'ATIVA'
      ? (existente?.ativadaEm || new Date())
      : (manterManual ? existente?.ativadaEm || null : null);

    const salvo = await prisma.preferenciaAprendidaLaudo.upsert({
      where: {
        usuarioId_chavePadrao: {
          usuarioId: String(usuarioId),
          chavePadrao: padrao.chavePadrao
        }
      },
      update: {
        categoria: padrao.categoria,
        subtipo: padrao.subtipo,
        orgao: padrao.orgao,
        padraoAntes: padrao.padraoAntes,
        padraoDepois: padrao.padraoDepois,
        instrucaoPrompt: padrao.instrucaoPrompt,
        ocorrencias: padrao.ocorrencias,
        limiarAtivacao: padrao.limiarAtivacao,
        jobsEvidencia: padrao.jobsEvidencia,
        exemplosJson: padrao.exemplosJson,
        ultimaOcorrenciaEm: padrao.ultimaOcorrenciaEm,
        ...(manterManual ? {} : { status: statusEfetivo, ativadaEm })
      },
      create: {
        usuarioId: String(usuarioId),
        chavePadrao: padrao.chavePadrao,
        categoria: padrao.categoria,
        subtipo: padrao.subtipo,
        orgao: padrao.orgao,
        padraoAntes: padrao.padraoAntes,
        padraoDepois: padrao.padraoDepois,
        instrucaoPrompt: padrao.instrucaoPrompt,
        ocorrencias: padrao.ocorrencias,
        limiarAtivacao: padrao.limiarAtivacao,
        jobsEvidencia: padrao.jobsEvidencia,
        exemplosJson: padrao.exemplosJson,
        status: statusEfetivo,
        statusManual: false,
        ativadaEm,
        ultimaOcorrenciaEm: padrao.ultimaOcorrenciaEm
      }
    });

    if (acabouDeAtivar) {
      novasAtivadas.push({
        id: salvo.id,
        categoria: salvo.categoria,
        orgao: salvo.orgao,
        instrucaoPrompt: salvo.instrucaoCustom || salvo.instrucaoPrompt,
        ocorrencias: salvo.ocorrencias
      });
    }
  }

  // Remove observações automáticas antigas que deixaram de aparecer (ex.: usuário reverteu edições)
  const idsObsObsoletos = existentes
    .filter((e) => !e.statusManual && e.status === 'EM_OBSERVACAO' && !chavesDetectadas.has(e.chavePadrao))
    .map((e) => e.id);

  if (idsObsObsoletos.length > 0) {
    await prisma.preferenciaAprendidaLaudo.deleteMany({
      where: {
        id: { in: idsObsObsoletos },
        usuarioId: String(usuarioId)
      }
    });
  }

  return {
    totalRegistrosAnalisados: registros.length,
    totalPadroes: padroesDetectados.length,
    totalAtivas,
    totalObservacao,
    novasAtivadas
  };
}

async function obterPreferenciasAtivasUsuario(usuarioId, { limite = 20 } = {}) {
  if (!usuarioId) return [];
  try {
    return await prisma.preferenciaAprendidaLaudo.findMany({
      where: {
        usuarioId: String(usuarioId),
        status: 'ATIVA'
      },
      orderBy: [
        { ocorrencias: 'desc' },
        { ultimaOcorrenciaEm: 'desc' }
      ],
      take: Math.max(1, Math.min(50, Number(limite) || 20))
    });
  } catch (err) {
    console.warn(`⚠️ [APRENDIZADO] Falha não-bloqueante ao buscar preferências ativas de ${usuarioId}: ${err.message}`);
    return [];
  }
}

async function listarPreferenciasAprendidas(usuarioId, { incluirIgnoradas = true } = {}) {
  if (!usuarioId) {
    return {
      preferencias: [],
      resumo: {
        ativas: 0,
        emObservacao: 0,
        pausadas: 0,
        ignoradas: 0,
        totalExamesEditados: 0,
        limiarAtivacao: LIMIAR_ATIVACAO_PADRAO
      }
    };
  }

  const [todas, registrosTelemetria] = await Promise.all([
    prisma.preferenciaAprendidaLaudo.findMany({
      where: { usuarioId: String(usuarioId) },
      orderBy: [
        { ocorrencias: 'desc' },
        { ultimaOcorrenciaEm: 'desc' }
      ]
    }),
    prisma.telemetriaEdicaoLaudo.findMany({
      where: { usuarioId: String(usuarioId) },
      select: { jobId: true },
      distinct: ['jobId']
    })
  ]);

  const resumo = {
    ativas: 0,
    emObservacao: 0,
    pausadas: 0,
    ignoradas: 0,
    totalExamesEditados: registrosTelemetria.length,
    limiarAtivacao: LIMIAR_ATIVACAO_PADRAO
  };

  for (const p of todas) {
    if (p.status === 'ATIVA') resumo.ativas++;
    else if (p.status === 'EM_OBSERVACAO') resumo.emObservacao++;
    else if (p.status === 'PAUSADA') resumo.pausadas++;
    else if (p.status === 'IGNORADA') resumo.ignoradas++;
  }

  const filtradas = incluirIgnoradas
    ? todas
    : todas.filter((p) => p.status !== 'IGNORADA');

  return {
    preferencias: filtradas,
    resumo
  };
}

async function atualizarPreferenciaAprendida(usuarioId, id, { status, instrucaoCustom } = {}) {
  if (!usuarioId || !id) {
    throw new Error('Usuário e ID da preferência são obrigatórios.');
  }

  const existente = await prisma.preferenciaAprendidaLaudo.findFirst({
    where: { id: String(id), usuarioId: String(usuarioId) }
  });
  if (!existente) {
    throw new Error('Preferência aprendida não encontrada.');
  }

  const dataUpdate = { statusManual: true };

  if (status !== undefined) {
    const statusNorm = String(status || '').trim().toUpperCase();
    if (!STATUS_VALIDOS.has(statusNorm)) {
      throw new Error('Status inválido para preferência aprendida.');
    }
    dataUpdate.status = statusNorm;
    if (statusNorm === 'ATIVA' && !existente.ativadaEm) {
      dataUpdate.ativadaEm = new Date();
    }
  }

  if (instrucaoCustom !== undefined) {
    const limpa = String(instrucaoCustom || '').trim().slice(0, 500);
    dataUpdate.instrucaoCustom = limpa.length > 0 ? limpa : null;
  }

  return await prisma.preferenciaAprendidaLaudo.update({
    where: { id: existente.id },
    data: dataUpdate
  });
}

async function excluirPreferenciaAprendida(usuarioId, id) {
  if (!usuarioId || !id) {
    throw new Error('Usuário e ID da preferência são obrigatórios.');
  }

  const existente = await prisma.preferenciaAprendidaLaudo.findFirst({
    where: { id: String(id), usuarioId: String(usuarioId) }
  });
  if (!existente) {
    throw new Error('Preferência aprendida não encontrada.');
  }

  await prisma.preferenciaAprendidaLaudo.delete({
    where: { id: existente.id }
  });
  return { sucesso: true };
}

module.exports = {
  LIMIAR_ATIVACAO_PADRAO,
  LIMIAR_OBSERVACAO_PADRAO,
  CATEGORIAS_VALIDAS,
  STATUS_VALIDOS,
  normalizarOrgaoAprendizado,
  mascararMedidasParaDiff,
  normalizarFraseNormalParaTemplate,
  extrairSpansDiffTexto,
  ehMudancaPolaridadeClinica,
  extrairPadroesRecorrentesDeRegistros,
  construirBlocoPreferenciasAprendidas,
  mesclarFrasesNormalidadeComAprendizado,
  analisarEAprenderPadroesUsuario,
  obterPreferenciasAtivasUsuario,
  listarPreferenciasAprendidas,
  atualizarPreferenciaAprendida,
  excluirPreferenciaAprendida
};
