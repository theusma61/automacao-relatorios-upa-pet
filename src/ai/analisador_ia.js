const fs = require('fs');
const path = require('path');
const { ROOT_DIR } = require('../config/paths');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { obterMimeTypeAudio, validarArquivoAudio, audioParaGenerativePart } = require('./audio_utils');
const { validarBiometriaExame } = require('./referencias_biometricas');
const { auditarCoerenciaLaudo } = require('./auditor_coerencia');
const { obterLayout } = require('../services/gerenciador_layout');
const {
  construirBlocoPreferenciasAprendidas,
  mesclarFrasesNormalidadeComAprendizado
} = require('../services/aprendizado_continuo');

const IA_RUNTIME_CONFIG_PATH = path.join(
  process.env.UPLOAD_PERSISTENT_DIR ? path.resolve(process.env.UPLOAD_PERSISTENT_DIR) : path.join(ROOT_DIR, 'uploads'),
  'ia_runtime_config.json'
);

const LOCAL_HOSTS_PERMITIDOS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function extrairHostnameSeguro(valor) {
  if (!valor) return '';
  const bruto = String(valor).split(',')[0].trim().toLowerCase();
  if (!bruto) return '';
  try {
    const comProto = /^https?:\/\//i.test(bruto) ? bruto : `http://${bruto}`;
    return new URL(comProto).hostname.toLowerCase();
  } catch (_) {
    return bruto.replace(/:\d+$/, '').toLowerCase();
  }
}

/**
 * Trava dupla fail-closed: o modo simulação (0 tokens) SÓ pode ser ativado se:
 * 1) ALLOW_LOCAL_AI_MOCK=true estiver explícito no ambiente local;
 * 2) APP_BASE_URL (se definido) apontar exclusivamente para localhost/127.0.0.1;
 * 3) O Host da requisição HTTP (quando fornecido) for estritamente localhost/127.0.0.1/::1.
 */
function isAmbienteLocalSeguro(req = null) {
  if (String(process.env.ALLOW_LOCAL_AI_MOCK || '').trim().toLowerCase() !== 'true') {
    return false;
  }
  const appBaseUrl = String(process.env.APP_BASE_URL || '').trim();
  if (appBaseUrl) {
    const baseHost = extrairHostnameSeguro(appBaseUrl);
    if (!LOCAL_HOSTS_PERMITIDOS.has(baseHost)) {
      return false;
    }
  }
  if (req && req.headers) {
    const reqHost = extrairHostnameSeguro(req.headers['x-forwarded-host'] || req.headers.host || '');
    if (!LOCAL_HOSTS_PERMITIDOS.has(reqHost)) {
      return false;
    }
  }
  return true;
}

function obterConfigIaRuntime() {
  const defaultEnv = String(process.env.GEMINI_USE_HYDROGEN_PAID || 'true').trim().toLowerCase() !== 'false';
  const localPermitido = isAmbienteLocalSeguro();
  let usarHydrogenPago = defaultEnv;
  let usarMockLocal = localPermitido;
  try {
    if (fs.existsSync(IA_RUNTIME_CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(IA_RUNTIME_CONFIG_PATH, 'utf8'));
      if (typeof parsed.usarHydrogenPago === 'boolean') {
        usarHydrogenPago = parsed.usarHydrogenPago;
      }
      if (localPermitido && typeof parsed.usarMockLocal === 'boolean') {
        usarMockLocal = parsed.usarMockLocal;
      }
    }
  } catch (_) {}
  return {
    usarHydrogenPago,
    usarMockLocal: localPermitido ? Boolean(usarMockLocal) : false
  };
}

function salvarConfigIaRuntime(dados = {}) {
  const atual = obterConfigIaRuntime();
  const localPermitido = isAmbienteLocalSeguro();
  const proximo = {
    usarHydrogenPago: typeof dados.usarHydrogenPago === 'boolean' ? dados.usarHydrogenPago : atual.usarHydrogenPago,
    usarMockLocal: localPermitido
      ? (typeof dados.usarMockLocal === 'boolean' ? dados.usarMockLocal : atual.usarMockLocal)
      : false,
    atualizadoEm: new Date().toISOString()
  };
  try {
    const dir = path.dirname(IA_RUNTIME_CONFIG_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(IA_RUNTIME_CONFIG_PATH, JSON.stringify(proximo, null, 2), 'utf8');
  } catch (_) {}
  return proximo;
}

function deveUsarMockLocal(req = null) {
  if (!isAmbienteLocalSeguro(req)) return false;
  return Boolean(obterConfigIaRuntime().usarMockLocal);
}

function gerarAnaliseUltrassomMock(caminhoImagens = [], opcoes = {}) {
  const hoje = new Date();
  const dataBr = `${String(hoje.getDate()).padStart(2, '0')}/${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  const perfilLaudo = opcoes.perfilLaudo || null;
  const usuario = opcoes.usuario || {};
  const imagensQtd = Array.isArray(caminhoImagens) ? caminhoImagens.length : 0;

  const paciente = sanitizarDadosPaciente({
    nome: 'Thor (Teste Local)',
    tutor: 'Tutor Simulado',
    especie: 'Canina',
    sexo: 'Macho',
    idade: '6 anos',
    data: dataBr
  }, usuario.nomeClinica || '');

  const laudoBase = [
    {
      orgao: 'BEXIGA URINÁRIA',
      texto: 'Moderadamente repleta, parede fina e regular, conteúdo anecogênico homogêneo, sem evidência de cálculos ou sedimentos.',
      diagDif: ''
    },
    {
      orgao: 'RINS',
      texto: 'Simétricos, contornos regulares, relação e definição corticomedular preservadas, sem sinais de dilatação piélica ou litíase.',
      diagDif: ''
    },
    {
      orgao: 'BAÇO',
      texto: 'Dimensões discretamente aumentadas, contornos regulares e parênquima homogêneo, com ecogenicidade preservada.',
      diagDif: 'Esplenomegalia discreta / hiperplasia reacional.'
    },
    {
      orgao: 'FÍGADO',
      texto: 'Dimensões preservadas, bordos regulares, parênquima homogêneo e ecogenicidade habitual.',
      diagDif: ''
    },
    {
      orgao: 'VESÍCULA BILIAR',
      texto: 'Moderadamente repleta, parede fina e lisa, apresentando discreta quantidade de conteúdo ecogênico em porção gravidade-dependente (lama biliar).',
      diagDif: 'Lama biliar / colestase discreta.'
    },
    {
      orgao: 'ESTÔMAGO',
      texto: 'Moderadamente repleto por conteúdo gasoso e alimentar, estratificação parietal preservada.',
      diagDif: ''
    },
    {
      orgao: 'ALÇAS INTESTINAIS',
      texto: 'Estratificação parietal preservada, lúmen com conteúdo mucoso/gasoso habitual e peristaltismo evolutivo mantido.',
      diagDif: ''
    },
    {
      orgao: 'CAVIDADE ABDOMINAL',
      texto: 'Ausência de líquido livre, sem alterações evidentes em linfonodos abdominais.',
      diagDif: ''
    },
    {
      orgao: 'CONSIDERAÇÕES',
      texto: '[MODO SIMULAÇÃO LOCAL — 0 TOKENS] Laudo gerado localmente para testes de layout, PDF, DOCX e Vetaro Studio sem consumo da API Gemini.',
      diagDif: ''
    }
  ];

  const ordemPreferida = Array.isArray(perfilLaudo?.ordemOrgaos) && perfilLaudo.ordemOrgaos.length > 0
    ? perfilLaudo.ordemOrgaos
    : null;
  const frasesNormalidadeBase = {
    ...(perfilLaudo?.frasesNormalidade && typeof perfilLaudo.frasesNormalidade === 'object' ? perfilLaudo.frasesNormalidade : {}),
    ...(opcoes.frasesNormalidadePadraoIa && typeof opcoes.frasesNormalidadePadraoIa === 'object' ? opcoes.frasesNormalidadePadraoIa : {})
  };
  const frasesNormalidadeMock = mesclarFrasesNormalidadeComAprendizado(
    frasesNormalidadeBase,
    opcoes.preferenciasAprendidas || []
  );
  const laudoFinal = ordemPreferida
    ? reconciliarLaudoComOrdemOrgaos(laudoBase, ordemPreferida, frasesNormalidadeMock)
    : laudoBase;

  const temAudioMock = Boolean(opcoes.caminhoAudio);
  const metadadosAudioMock = temAudioMock
    ? {
        utilizado: true,
        transcricao:
          'Paciente Thor, canino macho 6 anos, dor à palpação cranial e suspeita de pancreatite. Baço discretamente aumentado, vesícula biliar com lama biliar móvel, adrenais não visualizadas por gás.',
        suspeitaClinica: 'Pancreatite aguda / dor abdominal cranial',
        observacoesGerais: 'Correlacionar com lipase específica pancreática (cPL) e hemograma.',
        qualidadeAudio: 'BOA',
        aviso: null,
        origemPorOrgao: {
          'BAÇO': { origem: 'audio_imagem', conflito: false, resumoAudio: 'Baço discretamente aumentado.' },
          'VESÍCULA BILIAR': { origem: 'audio_imagem', conflito: false, resumoAudio: 'Lama biliar móvel em vesícula.' },
          'PÂNCREAS': { origem: 'somente_audio', conflito: false, resumoAudio: 'Sensibilidade cranial / suspeita de pancreatite.' }
        },
        orgaosComConflito: []
      }
    : null;

  return {
    paciente,
    laudo: laudoFinal,
    auditoriaCoerencia: { score: 100, totalAlertas: 0, correcoesAutomaticas: [], alertas: [], alertasBiometricos: [] },
    ...(metadadosAudioMock ? { metadadosAudio: metadadosAudioMock } : {}),
    tokens: {
      modelo: 'mock-local',
      chave: 'local-0-tokens',
      imagensQtd,
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      custoEstimadoUsd: 0
    }
  };
}

function calcularResumoTokens(usageMetadata, nomeModelo, rotuloChave, imagensQtd) {
  if (!usageMetadata || typeof usageMetadata !== 'object') return null;
  const promptTokens = Number(usageMetadata.promptTokenCount || 0);
  const candidatesTokens = Number(usageMetadata.candidatesTokenCount || 0);
  const thoughtsTokens = Number(usageMetadata.thoughtsTokenCount || 0);
  const outputTokens = candidatesTokens + thoughtsTokens;
  const totalTokens = Number(usageMetadata.totalTokenCount || (promptTokens + outputTokens));

  // Preços de referência por 1M tokens (USD): Hydrogen $1.50/$7.50 | 3.8 Flash $0.75/$3.75 | 3.5 Flash-Lite $0.30/$2.50 | 2.5 Flash-Lite $0.10/$0.40
  const modeloLower = String(nomeModelo || '').toLowerCase();
  const ehHydrogen = /hydrogen/i.test(modeloLower);
  const ehFlashLite35 = /3\.5-flash-lite/i.test(modeloLower);
  const ehFlashLite25 = /2\.5-flash-lite|flash-lite/i.test(modeloLower);
  const precoIn = ehHydrogen ? 1.50 : ehFlashLite35 ? 0.30 : ehFlashLite25 ? 0.10 : 0.75;
  const precoOut = ehHydrogen ? 7.50 : ehFlashLite35 ? 2.50 : ehFlashLite25 ? 0.40 : 3.75;
  const custoEstimadoUsd = Number((((promptTokens / 1e6) * precoIn) + ((outputTokens / 1e6) * precoOut)).toFixed(5));

  return {
    modelo: nomeModelo,
    chave: rotuloChave,
    imagensQtd,
    promptTokens,
    candidatesTokens,
    thoughtsTokens,
    outputTokens,
    totalTokens,
    custoEstimadoUsd
  };
}

function fileToGenerativePart(filePath, mimeType) {
  return {
    inlineData: {
      data: Buffer.from(fs.readFileSync(filePath)).toString('base64'),
      mimeType
    }
  };
}

function formatarNomeProprioSeCaixaAlta(valor) {
  const str = String(valor || '').trim();
  if (!str) return '';
  // Converte apenas quando o texto veio integralmente em CAIXA ALTA (padrão do cabeçalho Mindray)
  if (!/[A-ZÀ-Ú]{2}/.test(str) || /[a-zà-ú]/.test(str)) {
    return str;
  }
  const preposicoes = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
  const siglasPreservar = new Set(['SRD', 'OSH', 'ORQ', 'II', 'III', 'IV']);
  return str
    .split(/\s+/)
    .map((palavra, idx) => {
      if (siglasPreservar.has(palavra)) return palavra;
      const lower = palavra.toLowerCase();
      if (idx > 0 && preposicoes.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function sanitizarDadosPaciente(paciente, nomeClinica = '') {
  if (!paciente || typeof paciente !== 'object') {
    return {
      nome: 'Não identificado',
      tutor: 'Não informado',
      especie: 'Canina',
      sexo: 'Não informado',
      idade: 'Não informada',
      data: new Date().toLocaleDateString('pt-BR')
    };
  }

  let nome = String(paciente.nome || '').trim();
  let tutor = String(paciente.tutor || '').trim();

  const regexTermosClinica = /(upa\s*pet|cl[íi]nica|hospital|veterin[áa]ri[ao]|contagem|betim|barreiro|unidade|centro\s*vet)/i;
  const ehClinica = (str) => {
    if (!str) return false;
    if (regexTermosClinica.test(str)) return true;
    if (nomeClinica && str.toLowerCase().includes(nomeClinica.toLowerCase())) return true;
    return false;
  };

  // Se o tutor capturado foi o nome de hospital/clínica, anula
  if (ehClinica(tutor)) {
    tutor = '';
  }

  // No aparelho Mindray, operadores frequentemente preenchem o campo "Name" com:
  // "LUA, NILDA", "LUA / NILDA", "LUA - NILDA" (onde LUA é o animal e NILDA é a tutora)
  const matchSeparador = nome.match(/^([^,/-]+)\s*[,/-]\s*(.+)$/);
  if (matchSeparador) {
    const parteAnimal = matchSeparador[1].trim();
    const parteTutor = matchSeparador[2].trim();

    // Evita falsos positivos se a segunda parte for apenas indicação de espécie, sexo ou raça
    const regexNaoTutor = /^(canin[ao]|felin[ao]|macho|femea|fêmea|sr[de]|poodle|pitbull|shih\s*tzu|yorkshire)$/i;
    if (!regexNaoTutor.test(parteTutor)) {
      if (!tutor || tutor.toLowerCase() === 'não informado' || ehClinica(tutor)) {
        tutor = parteTutor;
      }
      nome = parteAnimal;
    }
  }

  nome = formatarNomeProprioSeCaixaAlta(nome);
  tutor = formatarNomeProprioSeCaixaAlta(tutor);

  return {
    ...paciente,
    nome: nome || 'Não identificado',
    tutor: tutor || 'Não informado',
    especie: paciente.especie || 'Canina',
    sexo: paciente.sexo || 'Não informado',
    idade: paciente.idade || 'Não informada',
    data: paciente.data || new Date().toLocaleDateString('pt-BR')
  };
}

/**
 * Guia clínico universal de semiologia ultrassonográfica e diagnósticos diferenciais
 * em pequenos animais (cães e gatos), garantindo interpretação visual rigorosa
 * além da simples leitura de calipers.
 */
function obterGuiaSemiologiaUltrassom() {
  return `
### CRITÉRIOS SEMIOLÓGICOS OBRIGATÓRIOS (GATILHOS DE ALTERAÇÃO):

1. BEXIGA:
   - Avalie a parede SEMPRE junto com o grau de repleção (bexiga pouco repleta tem parede fisiologicamente mais espessa/pregueada). Em repleção adequada: parede > 0,25 cm (cão) ou > 0,15 cm (gato) = paredes espessadas (informar se focal ou difusa; diagDif: "CISTITE").
   - ATENÇÃO VISUAL SEM CALIPER: mesmo quando NÃO houver caliper na parede vesical, inspecione visualmente a espessura e a regularidade da margem interna/mucosa (especialmente quando houver sedimentúria moderada/acentuada). Se a parede parecer difusa ou focalmente espessada ou com margem interna irregular, relate esse achado em vez de assumir parede lisa/preservada.
   - Pontilhado/material ecogênico suspenso SEM sombra acústica (ou sigla "SED") -> descrever quantidade (discreta/moderada/acentuada); diagDif: "SEDIMENTÚRIA, CISTITE, PROCESSO INFLAMATÓRIO URINÁRIO".
   - Focos hiperecogênicos definidos COM sombra acústica distal ("UROLITOS"/"CALC") -> reportar TODAS as medidas dos calipers; diagDif: "UROLÍTIASE, CISTITE" (ou "SEDIMENTOS ASSOCIADOS A URÓLITOS URINÁRIOS").
   - Checar também pólipos/massas (trígono/ápice) e coágulos (ecogênicos sem sombra).

2. RINS (RE e RD):
   - Extrair todas as medidas dos calipers. Atenção a siglas repetidas pelo operador (duas fotos "RE" com medidas diferentes = rim esquerdo e contralateral; nunca invente medidas).
   - DIFERENCIAÇÃO CÓRTICOMEDULAR E ASSIMETRIA (INSPEÇÃO VISUAL PRIORITÁRIA): em cães e gatos saudáveis, o limite entre córtex e medular (nitidamente mais hipoecoica) é bem demarcado. Se a junção córticomedular estiver borrada, apagada ou com transição difusa entre córtex e medular (ou se o córtex apresentar hiperecogenicidade difusa), marque "ALTERADO" ou "SUSPEITO" relatando perda/redução da diferenciação córticomedular. Observe também assimetria relevante entre RE e RD (ex.: diferença >= 0,5 cm em felinos ou >= 1,0 cm em caninos; referência habitual felina ~3,0–4,3 cm; em cães de porte mini/toy, rins normais podem medir ~2,8–3,8 cm — avalie redução dimensional comparando com o rim contralateral e a arquitetura renal, não por corte fixo de cão médio).
   - Outros gatilhos: contornos irregulares ou depressões corticais (infarto/fibrose), sinal da medular (anel medular hiperecogênico), cistos corticais, mineralização de divertículos, pielectasia/hidronefrose ou cálculos com sombra acústica.
   - HIDRONEFROSE / DILATAÇÃO PIÉLICA: se houver área/cavidade anecogênica (preta) dilatando a região central/pelve renal — especialmente quando medida em múltiplos eixos (ex.: 2–3 calipers na cavidade anecogênica) ou quando o rim contralateral também apresentar hidronefrose — descreva explicitamente como dilatação piélica / hidronefrose com compressão/afilamento cortical (informando que as medidas correspondem à pelve dilatada), e não apenas como "nefropatia crônica".
   - diagDif conforme achado: "NEFROPATIA, PROCESSO INFLAMATÓRIO, ALTERAÇÕES DEGENERATIVAS" / "NEFROPATIA CRÔNICA, NEFROTOXICIDADE, PROCESSO INFLAMATÓRIO / INFECCIOSO OU INFILTRATIVO" (perda de diferenciação/contornos irregulares); "NEFROPATIA AGUDA, PROCESSOS TÓXICOS, GLOMERULONEFRITE" (córtex hiperecogênico com diferenciação mantida); "NEFROLITÍASE, UROLÍTIASE"; "PIELECTASIA / HIDRONEFROSE, OBSTRUÇÃO URETERAL".

3. BAÇO:
   - Esplenomegalia é visual/topográfica (não depende de caliper): se ultrapassar o polo cranial do rim esquerdo ("B"/"R"), alcançar a bexiga ("BACO"/"BEX") ou apresentar bordos abaulados/arredondados -> laudar dimensões aumentadas (diagDif: "PROCESSO INFLAMATÓRIO / INFECCIOSO / HEMOPARASITOSES" se homogêneo; ou "ESPLENOMEGALIA DIFUSA, HEMATOPOIESE EXTRAMEDULAR, HIPERPLASIA LINFOIDE, INFILTRAÇÃO NEOPLÁSICA (LINFOMA)" se heterogêneo/rendilhado).
   - ATENÇÃO A ANOTAÇÕES INTERNAS/AMARELAS NA TELA: se houver uma captura mostrando o BAÇO junto ao RIM ESQUERDO marcada com as letras "B" e "R" dentro do setor ultrassonográfico (frequentemente em amarelo, mesmo sem sigla no canto superior esquerdo) ou junto à bexiga ("BACO"/"BEX"), essa é a manobra padrão do ultrassonografista para DOCUMENTAR ESPLENOMEGALIA (baço estendendo-se caudalmente e ultrapassando o polo cranial do rim esquerdo) — marque "ALTERADO" e descreva dimensões aumentadas!
   - Lesões focais ou difusas: checar nódulos/massas (hipo, hiper, mistos ou cavitados — reportar localização, contornos e TODAS as medidas), mielolipomas e padrão mosqueado/rendilhado ("em queijo suíço") ou hipoecogênico difuso (diagDif: "HIPERPLASIA NODULAR, HEMATOMA, NEOPLASIA ESPLÊNICA (HEMANGIOSSARCOMA / LINFOMA / MASTOCITOMA)").

4. FÍGADO:
   - Dimensões: bordos arredondados ou ultrapassando gradil costal/estômago = hepatomegalia (atenção redobrada quando houver 3+ fotos de "FIG"); dimensões reduzidas = micro-hepatia.
   - Ecogenicidade (COMPARAÇÃO OBRIGATÓRIA COM O BAÇO DO MESMO EXAME): ajuste mentalmente pelo ganho (G) da tela e compare o brilho do parênquima nas fotos "FIG" com o "BAÇO". Em cães e gatos saudáveis, o fígado é menos ecogênico (mais escuro) que o baço. Se o parênquima hepático parecer isoecogênico ou mais brilhante/hiperecogênico que o baço — especialmente em animais idosos (> 7 anos) ou com perda de nitidez das paredes portais / atenuação posterior — marque "ALTERADO" ou "SUSPEITO" para aumento difuso de ecogenicidade hepática (evite usar o córtex renal como referência se o rim estiver nefropata/hiperecogênico).
   - Hiperecogênico difuso -> diagDif: "HEPATOPATIA REACIONAL, LIPIDOSE HEPÁTICA, HEPATITE, FIBROSE, INFILTRADO GORDUROSO". Hipoecogênico difuso (parênquima marcadamente escuro com paredes portais anormalmente brilhantes/evidentes em aspecto de "céu estrelado", ou congestão de veias hepáticas) -> "HEPATITE AGUDA, CONGESTÃO HEPÁTICA". Heterogêneo, nódulos, lesões em alvo (target) ou cistos -> descrever medidas e "HEPATOPATIA CRÔNICA, HIPERPLASIA NODULAR, PROCESSO NEOPLÁSICO".
   - Ducto colédoco/vias biliares: estrutura tubular anecogênica dilatada/tortuosa (> 0,30 cm cão / > 0,40 cm gato) ou paredes espessadas -> reportar medida exata e diagDif: "OBSTRUÇÃO BILIAR EXTRA-HEPÁTICA, COLANGITE / COLANGIOHEPATITE, COLECISTITE".

5. VESÍCULA BILIAR:
   - Parede > 0,15 cm (cão) ou > 0,10 cm (gato), ou duplo contorno/halo hipoecoico -> diagDif: "COLECISTITE, EDEMA DA PAREDE VESICULAR".
   - INSPEÇÃO DO LÚMEN (LAMA BILIAR): inspecione SEMPRE a porção gravidade-dependente (fundo/base) do lúmen vesicular antes de declarar "conteúdo anecogênico límpido". Qualquer camada ou depósito de material ecogênico no fundo (mesmo ocupando 20–30% do lúmen) deve ser relatado como sedimento/lama biliar -> diagDif: "LAMA BILIAR, COLESTASE / ESTASE BILIAR, COLANGITE". Padrão estrelado/septado imóvel -> "MUCOCELE BILIAR". Cálculos com sombra -> "COLELITÍASE, COLECISTITE".

6. ESTÔMAGO E ALÇAS INTESTINAIS (DUO, JJ, CD):
   - Referências de espessura parietal: estômago > 0,50 cm (cão) / > 0,40 cm (gato — em repleção parcial/pregueamento fisiológico, medidas entre 0,36–0,40 cm com estratificação normal costumam ser fisiológicas); duodeno > 0,50 cm (cão peq/méd) ou > 0,60 cm (grande) / > 0,30 cm (gato — valores entre 0,26–0,30 cm com estratificação preservada são habitualmente normais/limítrofes; considere todas as aferições do segmento); jejuno > 0,40 cm (cão) / > 0,28 cm (gato); cólon > 0,25 cm (cão) / > 0,17 cm (gato).
   - CALIBRAÇÃO ANTI-FALSO-POSITIVO NO TGI: NÃO marque "ALTERADO" nem sugira gastrite/duodenite apenas por desvio mínimo (0,01–0,03 cm no limite superior) quando a estratificação parietal estiver totalmente preservada, sem espessamento evidente da camada muscular, sem irregularidade mucosa e sem linfadenopatia/reatividade adjacente.
   - ALÉM DA ESPESSURA (mesmo com medidas normais/limítrofes): checar perda ou alteração da estratificação de camadas, espessamento evidente da camada muscular (comum em gatos -> "ENTEROPATIA INFLAMATÓRIA, LINFOMA"), estriações/pontos hiperecogênicos em mucosa ("LINFANGIECTASIA, ENTEROPATIA INFLAMATÓRIA"), corrugamento de alças, conteúdo fluido excessivo, corpo estranho ou intussuscepção.
   - Estômago inequivocamente espessado ou com alteração de camadas -> diagDif: "GASTRITE (AGUDA / CRÔNICA), ENTEROPATIA INFLAMATÓRIA, ULCERAÇÃO GÁSTRICA, PROCESSO NEOPLÁSICO INFILTRATIVO". Duodeno/alças inequivocamente espessadas ou alteradas -> "DUODENITE / ENTEROPATIA INFLAMATÓRIA".

7. GLÂNDULAS ADRENAIS (AE e AD):
   - Extrair medidas (polo cranial, caudal e comprimento). Se apenas uma adrenal (AE ou AD) tiver foto, informe as medidas dela e registre que a contralateral não foi visualizada. Espessura > 0,74 cm (cão) / > 0,48 cm (gato) ou aumento nodular/assimétrico -> diagDif: "HIPERADRENOCORTICISMO, NEOPLASIA ADRENAL".

8. PÂNCREAS:
   - Se houver imagem "PANC" com caliper, SEMPRE informar visualização parcial e a medida aferida.
   - Referência de espessura normal: em felinos, ramo direito ~0,30–0,65 cm e corpo/ramo esquerdo até ~0,90–1,0 cm (medidas até ~0,80 cm com parênquima homogêneo, contornos regulares e mesentério adjacente sem hiperecogenicidade são compatíveis com normalidade); em caninos, até ~1,0–1,5 cm conforme porte.
   - Só marque "ALTERADO" / pancreatite quando houver evidência visual CONCRETA de aumento inequívoco associado a parênquima hipoecogênico/heterogêneo, contornos irregulares ou hiperecogenicidade real da gordura mesentérica peripancreática (diagDif: "PANCREATITE AGUDA / CRÔNICA, EDEMA PANCREÁTICO, NEOPLASIA PANCREÁTICA"). NÃO invente esteatite ou pancreatite apenas porque existe uma captura "PANC" com caliper.

9. CAVIDADE ABDOMINAL E LINFONODOS:
   - Líquido livre (volume e aspecto anecogênico/celular) -> "EFUSÃO PERITONEAL / ASCITE / HEMOABDOME / PERITONITE".
   - Linfonodos aumentados, arredondados, hipoecogênicos ou heterogêneos -> reportar medidas e "LINFADENOPATIA REACIONAL, PROCESSO INFLAMATÓRIO / INFECCIOSO, NEOPLASIA (LINFOMA / METÁSTASE)".
   - Gordura mesentérica hiperecogênica focal ou difusa -> "REATIVIDADE MESENTÉRICA, PERITONITE / ESTEATITE / PANCREATITE".

10. REPRODUTIVO (conforme sexo e histórico de castração no cabeçalho):
   - Fêmea:
     * OVÁRIOS: em cadelas normais medem ~1,0–2,0 cm de comprimento × 0,5–1,2 cm de largura (em gatas ~0,8–1,1 × 0,4–0,6 cm), com formato ovalado, contornos regulares e parênquima homogêneo/discretamente hipoecogênico habitual. NÃO marque como aumentado nem sugira cisto/neoplasia ovariana apenas porque OE/OD foram visualizados e mensurados dentro dessa faixa normal sem formação cística anecoica definida ou massa nodular. Só marque alteração quando houver cistos evidentes, aumento real fora da referência ou nódulos/massas (diagDif: "CISTO OVARIANO / NEOPLASIA OVARIANA").
     * ÚTERO: CUE, CUD e corpo juntos; distensão com conteúdo luminal visível ou cistos endometriais -> "PIOMETRA / MUCOMETRA / HEMOMETRA / HIPERPLASIA ENDOMETRIAL CÍSTICA"; não sugerir piometra só pelo diâmetro sem conteúdo; reportar gestação se visível. JAMAIS incluir PRÓSTATA.
   - Macho: TESTICULO ESQUERDO, TESTICULO DIREITO (nódulos, heterogeneidade, assimetria, criptorquidismo -> "NEOPLASIA TESTICULAR, ORQUITE, CRIPTORQUIDISMO") e PROSTATA (aumento, assimetria, heterogeneidade, cistos intra/paraprostáticos -> "HIPERPLASIA PROSTÁTICA BENIGNA (HPB), CISTOS PROSTÁTICOS, PROSTATITE, NEOPLASIA PROSTÁTICA").
   - Se o cabeçalho indicar castração ("CASTRAD", "CASTRADA", "OSH", "ORQ"), registrar no campo historicoCastracao e considerar ao avaliar órgãos reprodutivos.

11. IMAGENS EXTRAS OU SEM SIGLA COM CALIPER:
   - Nunca ignore imagem sem sigla (ou fora da rotina) contendo caliper medindo estrutura (ducto colédoco, nódulo, linfonodo, massa, cálculo). Identifique a estrutura pelo contexto anatômico e reporte a alteração e a medida exata no órgão correspondente.
`;
}

function construirPromptClonado(estiloClinico, nomeClinica, identificacaoProfissional, opcoesOrgaos = {}) {
  const ordemDesejada = (Array.isArray(opcoesOrgaos.ordemOrgaos) && opcoesOrgaos.ordemOrgaos.length > 0)
    ? opcoesOrgaos.ordemOrgaos
    : (Array.isArray(estiloClinico?.sequenciaOrgaos) ? estiloClinico.sequenciaOrgaos.map(o => o.orgao) : []);

  const frasesNormalidade = opcoesOrgaos.frasesNormalidade || {};
  const sequenciaOriginal = Array.isArray(estiloClinico?.sequenciaOrgaos) ? estiloClinico.sequenciaOrgaos : [];

  const listaOrgaosInstrucao = (ordemDesejada.length > 0 ? ordemDesejada : sequenciaOriginal.map(o => o.orgao)).map((nomeOrg, idx) => {
    const nomeNorm = String(nomeOrg).trim().toUpperCase();
    const itemOriginal = sequenciaOriginal.find(o => String(o.orgao).trim().toUpperCase() === nomeNorm);

    let textoNormal = frasesNormalidade[nomeNorm] || frasesNormalidade[nomeOrg] || itemOriginal?.textoPadraoNormal || '';
    if (!textoNormal) {
      if (nomeNorm === 'RIM ESQUERDO' || nomeNorm === 'RIM DIREITO') {
        textoNormal = 'Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas, medindo aproximadamente X,XX cm. Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litiase ou hidronefrose.';
      } else if (nomeNorm === 'RINS') {
        textoNormal = 'Localizados em topografia habitual, com contornos regulares, superfície lisa e dimensões preservadas (RE: X,XX cm; RD: X,XX cm). Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litíase ou hidronefrose.';
      }
    }

    let linha = `${idx + 1}. "${nomeNorm}": Frase padrão quando normal -> ${JSON.stringify(textoNormal)}`;
    if (itemOriginal?.textoQuandoNaoVisualizada) {
      linha += ` | Quando não visualizado -> ${JSON.stringify(itemOriginal.textoQuandoNaoVisualizada)}`;
    }
    return linha;
  }).join('\n   ');

  const querRinsSeparados = ordemDesejada.some(o => /RIM\s+ESQUERDO/i.test(o)) && ordemDesejada.some(o => /RIM\s+DIREITO/i.test(o));
  const querRinsUnificados = ordemDesejada.some(o => /^RINS$/i.test(String(o).trim()));

  const regraRins = querRinsSeparados
    ? `- REGRA ESTRITA DOS RINS (DIVISÃO OBRIGATÓRIA):
     * A sequência dos órgãos EXIGE "RIM ESQUERDO" e "RIM DIREITO" como tópicos SEPARADOS.
     * É TERMINANTEMENTE PROIBIDO agrupar em "RINS".
     * Você DEVE gerar obrigatoriamente um objeto para "RIM ESQUERDO" e outro para "RIM DIREITO" no array "laudo".
     * Para "RIM ESQUERDO": identifique a imagem com a sigla RE e extraia a medida aferida nos calipers (ex: medindo aproximadamente X,XX cm).
     * Para "RIM DIREITO": identifique a imagem com a sigla RD e extraia a medida aferida nos calipers (ex: medindo aproximadamente X,XX cm).`
    : (querRinsUnificados
        ? `- REGRA DOS RINS (UNIFICADOS):
     * A sequência dos órgãos exige "RINS" agrupado em tópico único.
     * Descreva ambos no mesmo parágrafo "RINS", incluindo as dimensões de RE e RD juntas (ex: "RE: X,XX cm; RD: X,XX cm"). Não separe em RIM ESQUERDO e RIM DIREITO.`
        : '');

  const regraSubitens = estiloClinico?.usarSubitensComTraco
    ? `- PRESERVE AS QUEBRAS DE LINHA E OS TRAÇOS ("\\n- "): nos órgãos cujo modelo padrão usa sub-itens com traço (como ADRENAIS com "\\n- Adrenal esquerda..." e "\\n- Adrenal direita...", ou INTESTINOS com "\\n- Duodeno:...", "\\n- Jejuno:...", "\\n- Íleo:...", "\\n- Cólon..."), mantenha EXATAMENTE esse formato de múltiplas linhas iniciadas por "\\n- " dentro do campo "texto" do JSON.`
    : '';

  const regraObsItalico = estiloClinico?.usarObsItalico
    ? `- Se o texto padrão de um órgão (como ESTÔMAGO) terminar com uma linha "\\nObs.: ...", mantenha essa linha "\\nObs.: ..." ao final do texto quando aplicável.`
    : '';

  const regraDiagDif = estiloClinico?.usarDiagDifSeparado === false
    ? `- NÃO utilize o campo "diagDif" (retorne sempre "diagDif": "").
   - NÃO escreva "DIAG DIF.:" no texto.
   - Quando houver achados patológicos importantes ou suspeitas diagnósticas (ex: piometra, mucometra, lama biliar, pseudociese, cistite, nefropatia), descreva o achado diretamente no órgão correspondente com a mesma linguagem clínica do médico ("compatível com...", "sugestivo de...").`
    : `- Quando o órgão estiver alterado, preencha o campo "diagDif" com os diagnósticos diferenciais em CAIXA ALTA (sem repetir o prefixo "DIAG DIF.:" dentro de "texto").`;

  const regraSexo = estiloClinico?.omitirOrgaosSexoOposto !== false
    ? `- NUNCA inclua órgãos do sexo oposto (se o paciente for Fêmea, JAMAIS inclua "Próstata"/"PRÓSTATA" ou "Testículos"/"TESTÍCULOS", substituindo pelos órgãos reprodutivos femininos no mesmo estilo do médico; se for Macho, JAMAIS inclua "Útero" ou "Ovários").`
    : '';

  const blocoPreferencias = construirBlocoPreferenciasAprendidas(opcoesOrgaos.preferenciasAprendidas || []);

  return `
Você é um médico veterinário especialista em diagnóstico por imagem (ultrassonografia abdominal de cães e gatos).
Sua missão é realizar a análise técnica das imagens de ultrassom fornecidas e redigir o laudo reproduzindo FIELMENTE o estilo de escrita, a capitalização dos órgãos, a formatação de sub-itens e as frases padrão de ${nomeClinica} (${identificacaoProfissional}).

---

### REGRAS OBRIGATÓRIAS DO ESTILO EXTRAÍDO DO MÉDICO:

1. DADOS DO PACIENTE (EXTRAÇÃO DO CABEÇALHO DO APARELHO):
   - Extraia Nome, Tutor/Proprietário, Sexo, Data, Idade, Espécie e Raça (se constar na tela, ex: "pncher" -> "Pinscher", senão "SRD").
   - Se o veterinário requisitante constar na imagem ou metadados, preencha "requisitante", senão deixe "".

2. SEQUÊNCIA EXATA, CAPITALIZAÇÃO E REFERÊNCIA DE ESTILO DOS ÓRGÃOS:
   Você DEVE utilizar exatamente os nomes de órgãos abaixo (respeitando maiúsculas/minúsculas exatas).
   ATENÇÃO CRÍTICA: As frases abaixo são APENAS referência de estilo/vocabulário para quando o órgão estiver CONFIRMADA E VISIVELMENTE NORMAL na inspeção das imagens. Se a imagem mostrar QUALQUER alteração (ecogenicidade, contornos, espessamento, sedimento/cálculo, lama biliar, nódulo/massa, cisto, distensão, perda de diferenciação, líquido livre ou medida fora da referência), NÃO copie a frase de normalidade — adapte/reescreva a descrição no estilo técnico do médico relatando todas as alterações reais visíveis e as medidas dos calipers ("Dist X.XX cm" / "1 L X.XX cm"):
   ${listaOrgaosInstrucao}

3. FORMATAÇÃO ESTRUTURAL, CONCLUSÃO E SEXO:
   ${regraRins}
   ${regraSubitens}
   ${regraObsItalico}
   ${regraDiagDif}
   ${regraSexo}
${blocoPreferencias ? `\n${blocoPreferencias}\n` : ''}
${obterGuiaSemiologiaUltrassom()}
`;
}

function construirPromptPadraoVetaro(nomeClinica, identificacaoProfissional, opcoesOrgaos = {}) {
  const ordemDesejada = (Array.isArray(opcoesOrgaos.ordemOrgaos) && opcoesOrgaos.ordemOrgaos.length > 0)
    ? opcoesOrgaos.ordemOrgaos
    : [
        'BEXIGA',
        'RIM ESQUERDO',
        'RIM DIREITO',
        'BAÇO',
        'ESTOMAGO',
        'FÍGADO',
        'VESICULA BILIAR',
        'ALÇAS INTESTINAIS',
        'GLANDULA ADRENAL',
        'PANCREAS',
        'CAVIDADE ABDOMINAL',
        'CONSIDERAÇÕES'
      ];

  const querRinsSeparados = ordemDesejada.some(o => /RIM\s+ESQUERDO/i.test(o)) && ordemDesejada.some(o => /RIM\s+DIREITO/i.test(o));
  const querRinsUnificados = ordemDesejada.some(o => /^RINS$/i.test(String(o).trim()));

  const regraRins = querRinsSeparados
    ? `- REGRA ESTRITA DOS RINS (DIVISÃO OBRIGATÓRIA):
   * O laudo DEVE conter "RIM ESQUERDO" e "RIM DIREITO" como tópicos separados.
   * JAMAIS agrupe em "RINS". Extraia a medida da imagem RE para o "RIM ESQUERDO" e da imagem RD para o "RIM DIREITO".`
    : (querRinsUnificados
        ? `- REGRA DOS RINS (UNIFICADOS):
   * O laudo DEVE conter um único tópico "RINS", descrevendo ambos conjuntamente com as medidas de RE e RD (ex: "RE: X,XX cm; RD: X,XX cm").`
        : '');

  const listaOrgaosTexto = ordemDesejada.map(o => `   - ${o}`).join('\n');
  const blocoPreferencias = construirBlocoPreferenciasAprendidas(opcoesOrgaos.preferenciasAprendidas || []);

  return `
Você é um médico veterinário especialista em diagnóstico por imagem (ultrassonografia abdominal de cães e gatos).
Sua missão é realizar a pré-análise técnica minuciosa das imagens de ultrassom fornecidas e estruturar os dados no Padrão Vetaro (${nomeClinica} - ${identificacaoProfissional}).

---

### REGRAS CLÍNICAS E CRITÉRIOS OBRIGATÓRIOS:

1. DADOS DO PACIENTE:
   - Extraia Nome, Tutor, Sexo, Data, Idade e Raça diretamente do cabeçalho na tela do aparelho.
   - Para espécie: deduza por comprimento renal e espessuras (rins de ~3,0 a 3,8 cm costumam ser felinos ou caninos de pequeno porte; rins > 4,5 cm são caninos médios/grandes).

2. ORDEM ESTRITA DOS ÓRGÃOS NO LAUDO:
   O laudo DEVE conter os órgãos na seguinte ordem exata:
${listaOrgaosTexto}
   - Se Fêmea: OVÁRIOS (unificado em tópico único com medidas de OE e OD se visíveis), ÚTERO (ou histórico de ovariosalpingohisterectomia; medidas e achados de cornos uterinos CUE, CUD e corpo devem ser descritos conjuntamente no tópico ÚTERO). JAMAIS inclua PRÓSTATA em fêmeas.
   - Se Macho: TESTICULO ESQUERDO, TESTICULO DIREITO, PROSTATA (ou histórico de orquiectomia)

3. REFERÊNCIA DE ESTILO POR ÓRGÃO (USAR APENAS QUANDO VISUALMENTE NORMAL — REESCREVER SEMPRE QUE HOUVER ALTERAÇÃO NA IMAGEM):
${regraRins}
- BEXIGA: Começar com "Em topografia habitual com formato preservado e repleção liquida [pouca / adequada / cheia]...".
- RIM ESQUERDO e RIM DIREITO: "Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas, medindo aproximadamente X,XX cm. Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litiase ou hidronefrose."
- RINS (se unificado): "Localizados em topografia habitual, com contornos regulares, superfície lisa e dimensões preservadas (RE: X,XX cm; RD: X,XX cm). Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litíase ou hidronefrose."
- BAÇO: "Localizado em topografia habitual, com contornos regulares, bem definidos, com dimensões preservadas..."
- ESTOMAGO: "Localizado em topografia habitual, paredes [normoespessas / espessadas], medindo X,XX cm, mucosas com pregueamento usual..."
- FÍGADO: "Localizado em topografia habitual, apresenta-se, na porção visível, com dimensões aparentemente preservadas e contornos regulares..."
- VESICULA BILIAR: "Paredes normoespessas, margem interna regular, conteúdo homogêneo e anecogênico límpido."
- ALÇAS INTESTINAIS: "Segmentos parcialmente visibilizados, paredes normoespessas em duodeno (X,XX cm), jejuno (X,XX cm) e colon descendente (X,XX cm). Preenchidas por conteúdo gasoso/mucoide e conteúdo fecal em colon. Estratificação parietal preservada e peristaltismo evolutivo, sem evidências de processo obstrutivo parcial ou total."
- GLANDULA ADRENAL: Se visibilizadas, informar medidas de AE e AD; se não visibilizadas, "Não visualizadas."
- PANCREAS: "Sem alteração em topografia de pâncreas."
- CAVIDADE ABDOMINAL: "Ausência de liquido livre, sem alterações evidentes em linfonodos abdominais."
- CONSIDERAÇÕES: "Sugere-se acompanhamento ultrassonográfico das alterações visibilizadas. Associar a exames complementares."
- IMPORTANTE: Não escreva "DIAG DIF.:" dentro de "texto"; coloque os diagnósticos diferenciais exclusivamente na propriedade "diagDif" do objeto JSON.
${blocoPreferencias ? `\n${blocoPreferencias}\n` : ''}
${obterGuiaSemiologiaUltrassom()}
`;
}

const ORDEM_ORGAOS_PADRAO_VETARO = [
  'BEXIGA',
  'RIM ESQUERDO',
  'RIM DIREITO',
  'BAÇO',
  'ESTOMAGO',
  'FÍGADO',
  'VESICULA BILIAR',
  'ALÇAS INTESTINAIS',
  'GLÂNDULA ADRENAL',
  'PANCREAS',
  'CAVIDADE ABDOMINAL',
  'CONSIDERAÇÕES'
];

const FRASES_NORMALIDADE_PADRAO_VETARO = {
  'BEXIGA': 'Em topografia habitual com formato preservado e repleção líquida adequada, paredes normoespessas e regulares, conteúdo anecogênico homogêneo, sem evidências de sedimentos ou cálculos.',
  'RIM ESQUERDO': 'Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas, medindo aproximadamente X,XX cm. Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litiase ou hidronefrose.',
  'RIM DIREITO': 'Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas, medindo aproximadamente X,XX cm. Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litiase ou hidronefrose.',
  'RINS': 'Localizados em topografia habitual, com contornos regulares, superfície lisa e dimensões preservadas (RE: X,XX cm; RD: X,XX cm). Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litíase ou hidronefrose.',
  'BACO': 'Localizado em topografia habitual, com contornos regulares, bem definidos, com dimensões preservadas, parênquima com ecogenicidade usual e ecotextura homogênea.',
  'ESTOMAGO': 'Localizado em topografia habitual, paredes normoespessas, medindo X,XX cm, mucosas com pregueamento usual e estratificação parietal preservada.',
  'FIGADO': 'Localizado em topografia habitual, apresenta-se, na porção visível, com dimensões aparentemente preservadas e contornos regulares, parênquima com ecogenicidade usual e ecotextura homogênea.',
  'VESICULA BILIAR': 'Paredes normoespessas, margem interna regular, conteúdo homogêneo e anecogênico límpido.',
  'ALCAS INTESTINAIS': 'Segmentos parcialmente visibilizados, paredes normoespessas em duodeno (X,XX cm), jejuno (X,XX cm) e colon descendente (X,XX cm). Preenchidas por conteúdo gasoso/mucoide e conteúdo fecal em colon. Estratificação parietal preservada e peristaltismo evolutivo, sem evidências de processo obstrutivo parcial ou total.',
  'GLANDULA ADRENAL': 'Não visualizadas.',
  'ADRENAIS': 'Não visualizadas.',
  'PANCREAS': 'Sem alteração em topografia de pâncreas.',
  'CAVIDADE ABDOMINAL': 'Ausência de líquido livre, sem alterações evidentes em linfonodos abdominais.',
  'CONSIDERACOES': 'Sugere-se acompanhamento ultrassonográfico conforme indicação clínica. Associar a exames complementares.'
};

/**
 * Define o modo do pipeline de análise de ultrassom.
 * Default: 'duas_etapas' (Etapa 1 Auditoria Visual Pura -> Backend Determinístico -> Etapa 2 Redação).
 * Rollback seguro: definir US_PIPELINE_MODO=legado no ambiente (ou opcoes.modoPipeline='legado').
 */
function obterModoPipelineUltrassom(opcoes = {}) {
  const bruto = String(opcoes?.modoPipeline || process.env.US_PIPELINE_MODO || 'duas_etapas').trim().toLowerCase();
  if (bruto === 'legado' || bruto === 'single_pass' || bruto === '1_etapa') {
    return 'legado';
  }
  return 'duas_etapas';
}

function normalizarChaveOrgao(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function somarResumosTokens(resumoVisao, resumoRedacao, resumoAudio = null) {
  const lista = [resumoVisao, resumoRedacao, resumoAudio].filter(Boolean);
  if (lista.length === 0) return null;
  if (lista.length === 1 && !resumoAudio) {
    const unico = lista[0];
    return {
      ...unico,
      etapas: { visao: resumoVisao || null, redacao: resumoRedacao || null }
    };
  }
  const base = resumoVisao || resumoRedacao || resumoAudio;
  const promptTokens = lista.reduce((acc, r) => acc + Number(r.promptTokens || 0), 0);
  const candidatesTokens = lista.reduce((acc, r) => acc + Number(r.candidatesTokens || 0), 0);
  const thoughtsTokens = lista.reduce((acc, r) => acc + Number(r.thoughtsTokens || 0), 0);
  const outputTokens = lista.reduce((acc, r) => acc + Number(r.outputTokens || 0), 0);
  const totalTokens = lista.reduce((acc, r) => acc + Number(r.totalTokens || 0), 0);
  const custoEstimadoUsd = Number(
    lista.reduce((acc, r) => acc + Number(r.custoEstimadoUsd || 0), 0).toFixed(5)
  );
  return {
    modelo: base.modelo,
    chave: base.chave,
    imagensQtd: resumoVisao ? resumoVisao.imagensQtd : base.imagensQtd,
    promptTokens,
    candidatesTokens,
    thoughtsTokens,
    outputTokens,
    totalTokens,
    custoEstimadoUsd,
    ...(base.thinkingLevel ? { thinkingLevel: base.thinkingLevel } : {}),
    etapas: {
      visao: resumoVisao || null,
      redacao: resumoRedacao || null,
      ...(resumoAudio ? { audio: resumoAudio } : {})
    }
  };
}

/**
 * ETAPA 1B (EXTRAÇÃO CLÍNICA DE ÁUDIO PÓS-EXAME):
 * Prompt dedicado para transcrever e estruturar o resumo de voz do veterinário
 * (achados dinâmicos, Doppler, órgãos sem captura, suspeita clínica e dados do paciente).
 */
function construirPromptExtracaoAudio() {
  return `Você é um assistente clínico veterinário especialista em ultrassonografia abdominal.
Ouça atentamente o áudio gravado pelo médico veterinário logo após o exame ultrassonográfico e extraia SOMENTE o que foi efetivamente falado.

### REGRAS OBRIGATÓRIAS:
1. FIDELIDADE ABSOLUTA: Nunca invente medidas, órgãos, nomes ou achados que não tenham sido mencionados no áudio.
2. ACHADOS DINÂMICOS E CLÍNICOS: Preserve fielmente detalhes que não aparecem bem em fotos estáticas (ex.: peristaltismo, mobilidade de lama biliar/sedimento, vascularização ao Doppler, dor à palpação/transdutor, quantidade estimada de líquido livre, interposição gasosa, histórico de castração/cirurgia).
3. STATUS POR ÓRGÃO: Para cada órgão citado no áudio, classifique "statusAudio" como:
   - "ALTERADO": quando o veterinário descrever alteração, lesão, espessamento, aumento, sedimento, litíase, líquido livre, dor focal ou suspeita.
   - "NORMAL": quando o veterinário afirmar explicitamente que o órgão está normal/preservado.
   - "NAO_VISUALIZADO": quando relatar que não conseguiu visualizar/avaliar o órgão (ex.: interposição gasosa).
4. QUALIDADE DO ÁUDIO: Classifique "qualidadeAudio" como "BOA", "PARCIAL" (ruído/trechos abafados) ou "INAUDIVEL" (sem fala compreensível).

### RETORNE EXCLUSIVAMENTE JSON VÁLIDO (SEM MARKDOWN):
{
  "transcricaoCompleta": "Transcrição limpa e fiel do áudio em português",
  "qualidadeAudio": "BOA | PARCIAL | INAUDIVEL",
  "paciente": {
    "nome": "",
    "especie": "",
    "raca": "",
    "sexo": "",
    "idade": "",
    "tutor": "",
    "historicoCastracao": ""
  },
  "suspeitaClinica": "Queixa principal, sinais clínicos ou suspeita diagnóstica mencionada (ou vazio)",
  "observacoesPorOrgao": [
    {
      "orgao": "Nome canônico do órgão (ex.: BEXIGA, RIM ESQUERDO, RIM DIREITO, FÍGADO, VESÍCULA BILIAR, BAÇO, ESTÔMAGO, ALÇAS INTESTINAIS, PÂNCREAS, GLÂNDULA ADRENAL, CAVIDADE ABDOMINAL, LINFONODOS, ÚTERO, OVÁRIOS, PRÓSTATA)",
      "sigla": "Sigla opcional (BEX, RE, RD, FIG, VB, BACO, EST, DUO, JJ, PANC, AE, AD, LL)",
      "statusAudio": "ALTERADO | NORMAL | NAO_VISUALIZADO",
      "achadosFalados": "Descrição clínica fiel do que foi falado para este órgão",
      "medidasFaladas": ["0,34 cm"]
    }
  ],
  "observacoesGerais": "Recomendações, exames complementares sugeridos ou observações gerais de conclusão (ou vazio)"
}`;
}

/**
 * Executa a Etapa 1B (extração de áudio) com degradação graciosa:
 * se o áudio falhar ou estiver inaudível, o laudo continua normalmente usando apenas as imagens.
 */
async function extrairObservacoesDeAudio(caminhoAudio, executarComFallbackChavesFn, opcoes = {}) {
  const validacao = validarArquivoAudio(caminhoAudio, { mimeFallback: opcoes.mimeAudio || '' });
  if (!validacao.valido) {
    return {
      sucesso: false,
      dadosAudio: null,
      resumoTokens: null,
      aviso: validacao.erro
    };
  }
  try {
    const parteAudio = audioParaGenerativePart(caminhoAudio, opcoes.mimeAudio || '', validacao);
    const promptAudio = construirPromptExtracaoAudio();
    const { jsonParsed, resumoTokens } = await executarComFallbackChavesFn(
      [promptAudio, parteAudio],
      'ETAPA 1B - ÁUDIO',
      0,
      {
        preferirModeloRapido: true,
        validarSchema: (parsed) => {
          if (!parsed || typeof parsed !== 'object') return 'payload de áudio não é objeto';
          if (typeof parsed.transcricaoCompleta !== 'string') return 'transcricaoCompleta ausente';
          return null;
        }
      }
    );

    const qualidade = String(jsonParsed?.qualidadeAudio || 'BOA').toUpperCase();
    const transcricao = String(jsonParsed?.transcricaoCompleta || '').trim();
    if (qualidade === 'INAUDIVEL' || !transcricao) {
      return {
        sucesso: false,
        dadosAudio: null,
        resumoTokens: resumoTokens || null,
        aviso: 'Áudio sem fala compreensível; laudo gerado apenas a partir das imagens.'
      };
    }

    return {
      sucesso: true,
      dadosAudio: jsonParsed,
      resumoTokens: resumoTokens || null,
      aviso: qualidade === 'PARCIAL'
        ? 'Alguns trechos do áudio estavam abafados ou com ruído; confira os achados destacados.'
        : null
    };
  } catch (err) {
    console.warn(`⚠️ [ETAPA 1B - ÁUDIO] Falha ao processar áudio (${err?.message || err}). Prosseguindo apenas com imagens.`);
    return {
      sucesso: false,
      dadosAudio: null,
      resumoTokens: null,
      aviso: 'Não foi possível processar o áudio neste momento; o laudo foi gerado com base nas imagens.'
    };
  }
}

function ehCampoPacienteVazioOuGenerico(valor) {
  const v = String(valor || '').trim().toLowerCase();
  return !v || v === 'não identificado' || v === 'nao identificado' || v === 'paciente' || v === 'não informado' || v === 'nao informado' || v === 'srd';
}

/**
 * Funde de forma determinística (0 tokens) os dados extraídos do áudio (Etapa 1B)
 * com a auditoria visual pura (Etapa 1A) e as observações por foto.
 *
 * Regras clínicas:
 * 1. Paciente: preenche apenas lacunas vazias/genéricas sem sobrescrever OCR válido do aparelho.
 * 2. Órgão com foto + áudio: mescla os achados e detecta conflito explícito (ex.: áudio diz NORMAL
 *    mas imagem está ALTERADO, ou vice-versa) sem NUNCA apagar o achado visual.
 * 3. Órgão citado apenas no áudio (sem foto): gera observação estruturada para forçar a Etapa 2
 *    a redigir aquele órgão no lugar de deixá-lo como normalidade estática ou não visualizado.
 */
function fundirAudioComAuditoriaVisual({
  classificacaoImagens = [],
  pacienteBruto = {},
  observacoesVeterinario = [],
  dadosAudio = null,
  avisoAudio = null
}) {
  const pacienteFundido = { ...(pacienteBruto || {}) };
  const observacoesFundidas = Array.isArray(observacoesVeterinario) ? [...observacoesVeterinario] : [];
  const origemPorOrgao = {};
  const orgaosComConflito = [];

  if (!dadosAudio || typeof dadosAudio !== 'object') {
    return {
      pacienteFundido,
      observacoesFundidas,
      contextoClinicoAudio: null,
      metadadosAudio: avisoAudio
        ? {
            utilizado: false,
            transcricao: '',
            suspeitaClinica: '',
            observacoesGerais: '',
            qualidadeAudio: 'ERRO',
            aviso: avisoAudio,
            origemPorOrgao: {},
            orgaosComConflito: []
          }
        : null
    };
  }

  // 1. Preenchimento de lacunas do paciente (sem sobrescrever dados já lidos das imagens)
  const pacAudio = dadosAudio.paciente && typeof dadosAudio.paciente === 'object' ? dadosAudio.paciente : {};
  ['nome', 'especie', 'raca', 'sexo', 'idade', 'tutor', 'historicoCastracao'].forEach((campo) => {
    const valAudio = String(pacAudio[campo] || '').trim();
    if (valAudio && ehCampoPacienteVazioOuGenerico(pacienteFundido[campo])) {
      pacienteFundido[campo] = valAudio;
    }
  });

  // 2. Cruzamento órgão a órgão (Áudio x Auditoria Visual)
  const obsAudioLista = Array.isArray(dadosAudio.observacoesPorOrgao) ? dadosAudio.observacoesPorOrgao : [];
  obsAudioLista.forEach((itemAudio) => {
    const orgaoAudio = String(itemAudio?.orgao || '').trim();
    const siglaAudio = String(itemAudio?.sigla || '').trim();
    const achadosFalados = String(itemAudio?.achadosFalados || '').trim();
    const medidasFaladas = Array.isArray(itemAudio?.medidasFaladas)
      ? itemAudio.medidasFaladas.map((m) => String(m || '').trim()).filter(Boolean)
      : [];
    const statusAudio = String(itemAudio?.statusAudio || 'ALTERADO').toUpperCase();

    if (!orgaoAudio || (!achadosFalados && medidasFaladas.length === 0)) return;

    const textoMedidas = medidasFaladas.length > 0 ? ` (medidas faladas: ${medidasFaladas.join(', ')})` : '';
    const resumoAudio = `${achadosFalados}${textoMedidas}`.trim();

    const imagensCorrespondentes = classificacaoImagens.filter((cls) =>
      imagemPertenceAoOrgao(cls, orgaoAudio, { temTopicoLinfonodos: true }) ||
      imagemPertenceAoOrgao({ orgao: orgaoAudio, sigla: siglaAudio }, cls?.orgao || '', { temTopicoLinfonodos: true })
    );

    const chaveDisplay = orgaoAudio.toUpperCase();

    if (imagensCorrespondentes.length > 0) {
      const statusesVisuais = imagensCorrespondentes.map((i) => String(i?.statusVisual || 'NORMAL').toUpperCase());
      const imagemAlterada = statusesVisuais.includes('ALTERADO');
      const imagemNormal = !imagemAlterada && !statusesVisuais.includes('SUSPEITO') && statusesVisuais.includes('NORMAL');

      const conflitoAudioNormalVsImgAlterada = statusAudio === 'NORMAL' && imagemAlterada;
      const conflitoAudioAlteradoVsImgNormal = statusAudio === 'ALTERADO' && imagemNormal;
      const temConflito = conflitoAudioNormalVsImgAlterada || conflitoAudioAlteradoVsImgNormal;

      if (temConflito) {
        const motivoConflito = conflitoAudioNormalVsImgAlterada
          ? `Áudio relatou aspecto normal ("${resumoAudio}"), mas a imagem sugere alteração visual. Revisar antes de assinar.`
          : `Áudio relatou alteração clínica ("${resumoAudio}"), enquanto a captura estática pareceu normal.`;
        orgaosComConflito.push({
          orgao: chaveDisplay,
          statusAudio,
          statusVisual: imagemAlterada ? 'ALTERADO' : 'NORMAL',
          resumoAudio,
          motivo: motivoConflito
        });
      }

      const indicePrimeiraImg = Number.isInteger(Number(imagensCorrespondentes[0]?.indice))
        ? Number(imagensCorrespondentes[0].indice)
        : undefined;

      // Nunca apaga o achado visual: quando áudio diz NORMAL mas imagem está ALTERADO,
      // sinaliza explicitamente para a Etapa 2 manter o achado visual e mencionar correlação.
      const prefixoObs = conflitoAudioNormalVsImgAlterada
        ? '[Áudio pós-exame — possível divergência com imagem; NÃO apagar achado visual] '
        : '[Áudio pós-exame] ';

      observacoesFundidas.push({
        ...(indicePrimeiraImg !== undefined ? { index: indicePrimeiraImg } : {}),
        orgao: orgaoAudio,
        sigla: siglaAudio || imagensCorrespondentes[0]?.sigla || '',
        observacao: `${prefixoObs}${resumoAudio}`,
        origem: 'audio',
        statusAudio
      });

      origemPorOrgao[chaveDisplay] = {
        origem: 'audio_imagem',
        conflito: temConflito,
        resumoAudio,
        statusAudio,
        sigla: siglaAudio || imagensCorrespondentes[0]?.sigla || ''
      };
    } else {
      // Órgão citado SOMENTE no áudio (sem foto correspondente)
      observacoesFundidas.push({
        orgao: orgaoAudio,
        sigla: siglaAudio,
        observacao: `[Relato em áudio pós-exame — sem captura estática] ${resumoAudio}`,
        origem: 'audio',
        statusAudio
      });

      origemPorOrgao[chaveDisplay] = {
        origem: 'somente_audio',
        conflito: false,
        resumoAudio,
        statusAudio,
        sigla: siglaAudio || ''
      };
    }
  });

  const suspeitaClinica = String(dadosAudio.suspeitaClinica || '').trim();
  const observacoesGerais = String(dadosAudio.observacoesGerais || '').trim();
  const transcricao = String(dadosAudio.transcricaoCompleta || '').trim();
  const qualidadeAudio = String(dadosAudio.qualidadeAudio || 'BOA').toUpperCase();

  const contextoClinicoAudio = (suspeitaClinica || observacoesGerais || orgaosComConflito.length > 0)
    ? {
        suspeitaClinica,
        observacoesGerais,
        conflitosAudioImagem: orgaosComConflito
      }
    : null;

  return {
    pacienteFundido,
    observacoesFundidas,
    contextoClinicoAudio,
    metadadosAudio: {
      utilizado: true,
      transcricao,
      suspeitaClinica,
      observacoesGerais,
      qualidadeAudio,
      aviso: avisoAudio || null,
      origemPorOrgao,
      orgaosComConflito
    }
  };
}

/**
 * Mapeia os órgãos citados no áudio para os nomes canônicos exatos da ordemEfetiva do laudo
 * usando a mesma heurística oficial imagemPertenceAoOrgao (evita divergência de badges no frontend
 * para sinônimos como "GLÂNDULA ADRENAL" -> "ADRENAL ESQUERDA/DIREITA" ou "BEXIGA" -> "VESÍCULA URINÁRIA").
 */
function enriquecerOrigemAudioParaOrdemEfetiva(metadadosAudio, ordemEfetiva = [], opcoesMatch = {}) {
  if (!metadadosAudio || !metadadosAudio.origemPorOrgao || !Array.isArray(ordemEfetiva) || ordemEfetiva.length === 0) {
    return metadadosAudio;
  }
  const mapaOriginal = metadadosAudio.origemPorOrgao;
  const entradas = Object.entries(mapaOriginal);
  if (entradas.length === 0) return metadadosAudio;

  const mapaEnriquecido = { ...mapaOriginal };
  for (const nomeOrgaoLaudo of ordemEfetiva) {
    if (!nomeOrgaoLaudo || mapaEnriquecido[nomeOrgaoLaudo]) continue;
    const match = entradas.find(([orgaoAudio, info]) =>
      imagemPertenceAoOrgao({ orgao: orgaoAudio, sigla: info?.sigla || '' }, nomeOrgaoLaudo, opcoesMatch) ||
      imagemPertenceAoOrgao({ orgao: nomeOrgaoLaudo, sigla: '' }, orgaoAudio, opcoesMatch)
    );
    if (match) {
      mapaEnriquecido[nomeOrgaoLaudo] = { ...match[1] };
    }
  }

  return {
    ...metadadosAudio,
    origemPorOrgao: mapaEnriquecido
  };
}

/**
 * ETAPA 1 (AUDITORIA VISUAL PURA):
 * Prompt focado exclusivamente em inspeção visual de alta sensibilidade.
 * NÃO contém frases prontas de normalidade do médico ou do padrão Vetaro,
 * eliminando o viés de ancoragem em normalidade.
 */
function construirPromptAuditoriaVisual(blocoObservacoesVet = '', totalImagens = 0) {
  const instrucaoTotal = Number.isInteger(totalImagens) && totalImagens > 0
    ? `Você recebeu exatamente ${totalImagens} imagem(ns), numeradas de 0 a ${totalImagens - 1}. Retorne OBRIGATORIAMENTE um objeto em "classificacaoImagens" para CADA imagem de 0 a ${totalImagens - 1}, usando o índice exato de [IMAGEM X].`
    : 'Retorne OBRIGATORIAMENTE um objeto em "classificacaoImagens" para CADA imagem enviada (de 0 a N-1), usando o índice exato de [IMAGEM X].';

  return `Você é um médico veterinário especialista em diagnóstico por imagem (ultrassonografia abdominal de cães e gatos).
Sua única tarefa nesta etapa é realizar uma AUDITORIA VISUAL MINUCIOSA de cada imagem de ultrassom enviada, extrair os dados do paciente e registrar objetivamente todos os achados visuais e medidas de calipers.

### 1. REGRA DE OURO (PRECISÃO VISUAL E ALTA SENSIBILIDADE CLÍNICA)
- Inspecione cada imagem do zero sem assumir normalidade por padrão: avalie parênquima, ecogenicidade, ecotextura, diferenciação córticomedular, contornos, paredes/estratificação (mesmo sem caliper), conteúdo luminal, sombra/reforço acústico, relações topográficas e TODOS os calipers.
- Baseie-se EXCLUSIVAMENTE no que é visível na imagem: NÃO invente alterações (como esteatite peripancreática, pancreatite ou espessamento moderado) apenas porque existe um caliper no órgão.
- Use "ALTERADO" para achados visuais concretos e inequívocos; use "SUSPEITO" para alterações visuais discretas ou limítrofes que mereçam revisão do veterinário — não marque "ALTERADO" para variações fisiológicas mínimas com arquitetura/estratificação totalmente preservadas.
- Preencha os campos objetivos ("ecogenicidadeEcotextura", "contornosParedes", "conteudoLesoes", "achadosVisuais") ANTES de decidir "statusVisual".
- ${instrucaoTotal}
- Use siglas canônicas quando aplicável (ex: BEX, SED, RE, RD, BACO, EST, FIG, VB, DUO, JJ, CD, OE, OD, UTERO, CUE, CUD, TE, TD, PTT, AE, AD, PANC, LL, LN). Se o operador repetir a sigla "RE" ou "RD" em duas imagens de rins distintos (medidas diferentes), já desambigue em "classificacaoImagens" atribuindo uma a "RIM ESQUERDO" ("RE") e a contralateral a "RIM DIREITO" ("RD").

### 2. DADOS DO PACIENTE, ESPÉCIE E PORTE
- Extraia Nome, Tutor, Sexo, Data, Idade, Raça e indicações de castração ("CASTRAD", "CASTRADA", "OSH", "ORQ") do cabeçalho na tela do aparelho.
- Defina Espécie e Porte prioritariamente pelo cabeçalho/raça. Só use medidas renais como apoio secundário se o cabeçalho não informar — lembrando que nefropatia ou nefromegalia alteram o tamanho renal.
${obterGuiaSemiologiaUltrassom()}${blocoObservacoesVet}

### FORMATO DE SAÍDA (EXCLUSIVAMENTE JSON VÁLIDO, SEM MARKDOWN):
{
  "paciente": {
    "nome": "string",
    "especie": "Canina ou Felina",
    "raca": "string ou 'SRD'",
    "idade": "string ou 'Não informada'",
    "tutor": "string",
    "requisitante": "string",
    "sexo": "Macho ou Fêmea",
    "data": "DD/MM/AAAA",
    "historicoCastracao": "string vazia ou descrição do cabeçalho (ex: 'Castrada / OSH')"
  },
  "classificacaoImagens": [
    {
      "indice": 0,
      "sigla": "BEX",
      "orgao": "BEXIGA",
      "medidasLidas": ["1 D 0,34 cm"],
      "ecogenicidadeEcotextura": "descrição objetiva observada na imagem",
      "contornosParedes": "contornos, espessura/estratificação ou grau de repleção",
      "conteudoLesoes": "conteúdo luminal, sedimentos, cálculos, nódulos, líquido livre ou 'nenhum'",
      "achadosVisuais": "síntese clínica objetiva dos achados desta imagem",
      "suspeitasDiagnosticas": "diagnósticos diferenciais em CAIXA ALTA se ALTERADO/SUSPEITO, ou string vazia se NORMAL",
      "statusVisual": "NORMAL | SUSPEITO | ALTERADO | NAO_VISUALIZADO"
    }
  ]
}
`;
}

const ORGAOS_EXCLUSAO_SEM_FOTO_REGEX = /ADRENAL|PANCREAS|CAVIDADE/;

function obterGruposCanonicosPorNome(nomeOrgao) {
  const norm = normalizarChaveOrgao(nomeOrgao);
  if (!norm) return [];
  const encontrados = [];
  for (const grp of GRUPOS_SIGLAS_CANONICOS) {
    if (grp.match.test(norm) || grp.chaves.some((c) => normalizarChaveOrgao(c) === norm)) {
      encontrados.push(grp);
    }
  }
  return encontrados;
}

function extrairTokensSigla(siglaNorm) {
  if (!siglaNorm) return [];
  const tokens = [siglaNorm];
  if (/[\/,+]/.test(siglaNorm)) {
    siglaNorm
      .split(/[\s/,+]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => {
        if (!tokens.includes(t)) tokens.push(t);
      });
  }
  return tokens;
}

function imagemPertenceAoOrgao(cls, nomeOrgao, opcoesMatch = {}) {
  const normAlvo = normalizarChaveOrgao(nomeOrgao);
  const normImgOrg = normalizarChaveOrgao(cls?.orgao || '');
  const normImgSig = normalizarChaveOrgao(cls?.sigla || '');
  const tokensSigla = extrairTokensSigla(normImgSig);

  if (!normAlvo) return false;
  if (normImgOrg && normImgOrg === normAlvo) return true;
  if (tokensSigla.includes(normAlvo)) return true;

  const casaChaves = (listaChaves) => {
    const normLista = listaChaves.map(normalizarChaveOrgao);
    return tokensSigla.some((t) => normLista.includes(t)) ||
      (normImgOrg && normLista.includes(normImgOrg));
  };

  // Proteção explícita: VESÍCULA URINÁRIA (bexiga) vs VESÍCULA BILIAR e cálculos renais/biliares (UROLITO RD/RE, CALC VB)
  const alvoEhBexiga = /BEXIGA|VESICA|VESICULA\s+URIN/.test(normAlvo);
  const alvoEhVesiculaBiliar = !alvoEhBexiga && (/VESICULA\s+BILIAR|^VESICULA$|^VB$|BILIAR|COLEDOCO/.test(normAlvo));
  const imgEhVesiculaUrinaria = /VESICULA\s+URIN/.test(normImgOrg) || /BEXIGA/.test(normImgOrg);
  const imgEhVesiculaBiliar = /VESICULA\s+BILIAR|COLEDOCO|VIAS\s+BILIARES/.test(normImgOrg) ||
    tokensSigla.includes('VB') || /\bVB\b/.test(normImgSig);
  const imgEhRim = /\b(RE|RD|RIME|RIMD)\b|RIM\s+(ESQUERD|DIREIT)|\bRINS\b/.test(normImgOrg) ||
    tokensSigla.some((t) => ['RE', 'RD', 'RIME', 'RIMD'].includes(t)) ||
    /\b(RE|RD)\b/.test(normImgSig);

  if (alvoEhBexiga) {
    if ((imgEhVesiculaBiliar || imgEhRim) && !imgEhVesiculaUrinaria && !tokensSigla.includes('BEX') && !/\bBEX\b/.test(normImgSig)) {
      return false;
    }
    return casaChaves(['BEX', 'BEXIGA', 'VESICULA URINARIA', 'SED', 'SEDIMENTO', 'UROLITO', 'CALC', 'CALCULO', 'URETER']) ||
      /BEXIGA|VESICULA\s+URIN/.test(normImgOrg);
  }
  if (alvoEhVesiculaBiliar) {
    if (imgEhVesiculaUrinaria && !imgEhVesiculaBiliar) return false;
    return casaChaves(['VB', 'VESICULA BILIAR', 'VESICULA', 'COLEDOCO', 'DUCTO COLEDOCO', 'VIAS BILIARES']) ||
      /\bVB\b/.test(normImgSig) ||
      /VESICULA\s+BILIAR|COLEDOCO|VIAS\s+BILIARES/.test(normImgOrg);
  }

  // Tratamento específico para RINS vs RIM ESQUERDO / RIM DIREITO
  if (/^RIM\s+ESQUERDO$/.test(normAlvo)) {
    return casaChaves(['RE', 'RIM ESQUERDO', 'RIME', 'RIM E', 'R.E']) || /\bRE\b/.test(normImgSig);
  }
  if (/^RIM\s+DIREITO$/.test(normAlvo)) {
    return casaChaves(['RD', 'RIM DIREITO', 'RIMD', 'RIM D', 'R.D']) || /\bRD\b/.test(normImgSig);
  }
  if (/^RINS$/.test(normAlvo)) {
    return casaChaves(['RE', 'RIM ESQUERDO', 'RIME', 'RIM E', 'R.E', 'RD', 'RIM DIREITO', 'RIMD', 'RIM D', 'R.D', 'RINS']) ||
      /\b(RE|RD)\b/.test(normImgSig);
  }

  // Tratamento específico para órgãos pareados quando separados no perfil do médico
  if (/ADRENAL.*ESQUERD|^AE$|^ADRE$/.test(normAlvo)) {
    return casaChaves(['AE', 'ADRENAL ESQUERDA', 'ADRE', 'ADR E', 'GLANDULA ADRENAL ESQUERDA']) ||
      (/ADRENAL/.test(normImgOrg) && /ESQ/.test(normImgOrg));
  }
  if (/ADRENAL.*DIREIT|^AD$|^ADRD$/.test(normAlvo)) {
    return casaChaves(['AD', 'ADRENAL DIREITA', 'ADRD', 'ADR D', 'GLANDULA ADRENAL DIREITA']) ||
      (/ADRENAL/.test(normImgOrg) && /DIR/.test(normImgOrg));
  }
  if (/TESTICULO.*ESQUERD|^TE$/.test(normAlvo)) {
    return casaChaves(['TE', 'TESTICULO ESQUERDO', 'TEST E', 'TESTE']) ||
      (/TESTICUL/.test(normImgOrg) && /ESQ/.test(normImgOrg));
  }
  if (/TESTICULO.*DIREIT|^TD$/.test(normAlvo)) {
    return casaChaves(['TD', 'TESTICULO DIREITO', 'TEST D', 'TESTD']) ||
      (/TESTICUL/.test(normImgOrg) && /DIR/.test(normImgOrg));
  }
  if (/OVARIO.*ESQUERD|^OE$/.test(normAlvo)) {
    return casaChaves(['OE', 'OVARIO ESQUERDO', 'TOP OE', 'OV E']) ||
      (/OVAR/.test(normImgOrg) && /ESQ/.test(normImgOrg));
  }
  if (/OVARIO.*DIREIT|^OD$/.test(normAlvo)) {
    return casaChaves(['OD', 'OVARIO DIREITO', 'TOP OD', 'OV D']) ||
      (/OVAR/.test(normImgOrg) && /DIR/.test(normImgOrg));
  }

  // Segmentos intestinais quando separados no perfil do médico
  if (/^DUODENO$/.test(normAlvo)) {
    return casaChaves(['DUO', 'DUODENO']) || /DUODEN/.test(normImgOrg);
  }
  if (/^JEJUNO$/.test(normAlvo)) {
    return casaChaves(['JJ', 'JEJUNO']) || /JEJUN/.test(normImgOrg);
  }
  if (/^ILEO$/.test(normAlvo)) {
    return casaChaves(['ILEO', 'IL']) || /ILEO/.test(normImgOrg);
  }
  if (/^COLON(\s+DESCENDENTE)?$/.test(normAlvo)) {
    return casaChaves(['CD', 'COLON', 'COLON DESCENDENTE']) || /COLON/.test(normImgOrg);
  }

  // Tópico dedicado de LINFONODOS vs CAVIDADE ABDOMINAL
  if (/^LINFONOD/.test(normAlvo)) {
    return casaChaves(['LN', 'LINFONODO', 'LINFONODOS', 'LINFONODO MESENTERICO', 'LINFONODO ILIACO']) ||
      /LINFONOD/.test(normImgOrg);
  }
  if (/CAVIDADE/.test(normAlvo) && opcoesMatch.temTopicoLinfonodos) {
    if ((tokensSigla.includes('LN') || /LINFONOD/.test(normImgOrg)) && !/LIQUIDO|CAVIDADE|LL/.test(normImgOrg)) {
      return false;
    }
  }

  // Suporta tópicos compostos (ex.: "ÚTERO / OVÁRIOS" casa tanto com OVARIO quanto com UTERO)
  const gruposAlvo = obterGruposCanonicosPorNome(normAlvo);
  if (gruposAlvo.length === 0) return false;
  return gruposAlvo.some((grpAlvo) => {
    const chavesNorm = grpAlvo.chaves.map(normalizarChaveOrgao);
    return tokensSigla.some((t) => chavesNorm.includes(t)) ||
      (normImgOrg && (chavesNorm.includes(normImgOrg) || grpAlvo.match.test(normImgOrg)));
  });
}

function obterTextoNormalidadeUsuario(nomeOrgao, frasesNormalidade = {}, sequenciaOriginal = []) {
  const norm = normalizarChaveOrgao(nomeOrgao);
  const itemOriginal = Array.isArray(sequenciaOriginal)
    ? sequenciaOriginal.find((o) => normalizarChaveOrgao(o?.orgao) === norm)
    : null;

  let textoFraseCustom = '';
  if (frasesNormalidade && typeof frasesNormalidade === 'object') {
    if (frasesNormalidade[nomeOrgao]) {
      textoFraseCustom = frasesNormalidade[nomeOrgao];
    } else if (frasesNormalidade[norm]) {
      textoFraseCustom = frasesNormalidade[norm];
    } else {
      const chaveMatch = Object.keys(frasesNormalidade).find((k) => normalizarChaveOrgao(k) === norm);
      if (chaveMatch) {
        textoFraseCustom = frasesNormalidade[chaveMatch];
      } else {
        let chavesGrupo = [];
        if (norm === 'RIM ESQUERDO' || norm === 'RIM DIREITO') {
          chavesGrupo = ['RINS'];
        } else if (norm === 'ADRENAL ESQUERDA' || norm === 'ADRENAL DIREITA' || norm === 'GLANDULA ADRENAL' || norm === 'GLANDULAS ADRENAIS') {
          chavesGrupo = ['ADRENAIS', 'GLANDULA ADRENAL'];
        } else if (norm === 'ADRENAIS') {
          chavesGrupo = ['GLANDULA ADRENAL', 'ADRENAL ESQUERDA', 'ADRENAL DIREITA'];
        } else if (/^UTERO\b/.test(norm)) {
          chavesGrupo = ['UTERO', 'UTERO / OVARIOS'];
        }
        if (chavesGrupo.length > 0) {
          const chaveGrupoMatch = Object.keys(frasesNormalidade).find((k) => chavesGrupo.includes(normalizarChaveOrgao(k)));
          if (chaveGrupoMatch) textoFraseCustom = frasesNormalidade[chaveGrupoMatch];
        }
      }
    }
  }

  const textoPadraoNormal = String(
    textoFraseCustom ||
    itemOriginal?.textoPadraoNormal ||
    FRASES_NORMALIDADE_PADRAO_VETARO[norm] ||
    ''
  ).trim();

  const textoQuandoNaoVisualizada = String(itemOriginal?.textoQuandoNaoVisualizada || '').trim();

  return { textoPadraoNormal, textoQuandoNaoVisualizada };
}

function ehFraseExclusaoOuNaoVisualizacao(texto = '') {
  const txt = String(texto || '').trim();
  if (!txt) return false;
  const indicaExclusao = /(n[aã]o\s+visualiz|n[aã]o\s+visibiliz|aus[eê]ncia\s+de|sem\s+altera[çc](?:[ãa]o|[õo]es)\s+em\s+topografia|sem\s+evid[eê]ncia)/i.test(txt);
  const descreveMorfologiaVisualizada = /(dimens[õo]es\s+(e\s+formato\s+)?(anat[ôo]micos?\s+)?preservad|formato\s+(anat[ôo]mico\s+)?preservad|contornos\s+regulares|par[eê]nquima\s+homog[eê]neo|normoecog[eê]nic|ecotextura\s+homog)/i.test(txt);
  return indicaExclusao && !descreveMorfologiaVisualizada;
}

function tentarResolverNormalComMedidaUnica(textoPadraoNormal = '', imagensDoOrgao = [], nomeOrgao = '') {
  const base = String(textoPadraoNormal || '').trim();
  if (!base) return null;
  // Não aplica se houver escolhas dinâmicas entre colchetes ([pouca / adequada / cheia])
  if (/\[[^\]]+\/[^\]]+\]/.test(base)) return null;
  // Não aplica para bexiga com repleção atípica
  const normOrg = normalizarChaveOrgao(nomeOrgao);
  if (/BEXIGA|VESICA|VESICULA\s+URIN/.test(normOrg)) {
    const descBex = (imagensDoOrgao || [])
      .map((i) => `${i?.contornosParedes || ''} ${i?.achadosVisuais || ''}`)
      .join(' ');
    if (/(pouca\s+reple|pouco\s+replet|discreta\s+reple|reple[çc][aã]o\s+(pouca|discreta|reduzida|baixa|acentuada|elevada|intensa|cheia)|vazia|muito\s+replet|distendid)/i.test(descBex)) {
      return null;
    }
  }

  const regexSlot = /X[,.]X+\s*(?:cm|mm)|_+\s*(?:cm|mm)|\b\d+[,.]\d+\s*(?:cm|mm)\b/gi;
  const slots = base.match(regexSlot) || [];
  if (slots.length !== 1) return null;

  const medidasReais = extrairMedidasReais(imagensDoOrgao);
  const valoresExtraidos = [];
  for (const m of medidasReais) {
    const match = m.match(/\d+[,.]\d+\s*(?:cm|mm)/i);
    if (match) {
      const normalizado = match[0].replace('.', ',').replace(/\s+/g, ' ').trim();
      if (!valoresExtraidos.includes(normalizado)) {
        valoresExtraidos.push(normalizado);
      }
    }
  }
  if (valoresExtraidos.length !== 1) return null;

  return base.replace(regexSlot, valoresExtraidos[0]);
}

function extrairMedidasReais(imagensDoOrgao = []) {
  if (!Array.isArray(imagensDoOrgao)) return [];
  const medidas = [];
  for (const img of imagensDoOrgao) {
    if (!Array.isArray(img?.medidasLidas)) continue;
    for (const m of img.medidasLidas) {
      const s = String(m || '').trim();
      if (s && /\d/.test(s) && !/^(nenhum[a]?|n\/a|nao\s+aferid[ao]|-)$/i.test(s)) {
        medidas.push(s);
      }
    }
  }
  return medidas;
}

function textoExigeMedidasOuDinamico(textoNormal = '', imagensDoOrgao = [], nomeOrgao = '') {
  const txt = String(textoNormal || '');
  // Placeholders de medida ou escolha dinâmica no template (ex: X,XX cm, X,X cm, ___ cm, [pouca / adequada / cheia])
  if (/X[,.]X+|_+\s*(?:cm|mm)|\[[^\]]+\/[^\]]+\]/i.test(txt)) return true;
  // Medidas numéricas antigas extraídas de um PDF clonado (ex: 4,12 cm / 0.25 cm / 12 mm)
  if (/\b\d+[,.]\d+\s*(?:cm|mm)\b/i.test(txt)) return true;
  // Se o exame atual trouxe calipers reais com dígitos para este órgão, precisa refletir a medida real
  if (extrairMedidasReais(imagensDoOrgao).length > 0) return true;
  // Para bexiga normal sem caliper, se a imagem indicar grau de repleção distinto de "adequada", envia à Etapa 2
  const normOrg = normalizarChaveOrgao(nomeOrgao);
  if (/BEXIGA|VESICA|VESICULA\s+URIN/.test(normOrg) && Array.isArray(imagensDoOrgao) && imagensDoOrgao.length > 0) {
    const descBex = imagensDoOrgao
      .map((i) => `${i?.contornosParedes || ''} ${i?.achadosVisuais || ''}`)
      .join(' ');
    if (/(pouca\s+reple|pouco\s+replet|discreta\s+reple|reple[çc][aã]o\s+(pouca|discreta|reduzida|baixa|acentuada|elevada|intensa|cheia)|vazia|muito\s+replet|distendid)/i.test(descBex)) {
      return true;
    }
  }
  return false;
}

function inserirAntesDeConsideracoes(lista, novosItens = []) {
  const resultado = [...lista];
  const jaExistem = new Set(resultado.map((o) => normalizarChaveOrgao(o)));
  const paraInserir = novosItens.filter((item) => {
    const k = normalizarChaveOrgao(item);
    if (!k || jaExistem.has(k)) return false;
    jaExistem.add(k);
    return true;
  });
  if (paraInserir.length === 0) return resultado;

  const idxCons = resultado.findIndex((o) => /CONSIDERACOES|CONCLUSAO|IMPRESSAO/.test(normalizarChaveOrgao(o)));
  if (idxCons !== -1) {
    resultado.splice(idxCons, 0, ...paraInserir);
  } else {
    resultado.push(...paraInserir);
  }
  return resultado;
}

function construirOrdemEfetivaComReprodutivo(ordemOrgaos, paciente, estiloClinico, classificacaoImagens = [], observacoesVeterinario = []) {
  const baseOriginal = (Array.isArray(ordemOrgaos) && ordemOrgaos.length > 0)
    ? [...ordemOrgaos]
    : (Array.isArray(estiloClinico?.sequenciaOrgaos) && estiloClinico.sequenciaOrgaos.length > 0)
      ? estiloClinico.sequenciaOrgaos.map((o) => o.orgao)
      : [...ORDEM_ORGAOS_PADRAO_VETARO];

  const omitirSexoOposto = estiloClinico?.omitirOrgaosSexoOposto !== false;
  const sexoNorm = normalizarChaveOrgao(paciente?.sexo || '');
  const ehFemea = /FEMEA/.test(sexoNorm);
  const ehMacho = /MACHO/.test(sexoNorm);
  const historicoCastracao = String(paciente?.historicoCastracao || '').trim();

  let lista = [...baseOriginal];
  if (omitirSexoOposto && ehFemea) {
    lista = lista.filter((o) => !/PROSTATA|TESTICULO/.test(normalizarChaveOrgao(o)));
  } else if (omitirSexoOposto && ehMacho) {
    lista = lista.filter((o) => !/OVARIO|UTERO/.test(normalizarChaveOrgao(o)));
  }

  // Garante inclusão automática de órgãos reprodutivos quando há imagens, observações do veterinário ou histórico de castração
  const fontes = [
    ...(Array.isArray(classificacaoImagens) ? classificacaoImagens : []),
    ...(Array.isArray(observacoesVeterinario) ? observacoesVeterinario : [])
  ];

  const reprodutivosParaAdicionar = [];
  const temAlgum = (regex) => lista.some((o) => regex.test(normalizarChaveOrgao(o)));
  const fonteCasa = (alvo) => fontes.some((f) => imagemPertenceAoOrgao(f, alvo));

  if (!ehMacho) {
    if (!temAlgum(/OVARIO/) && (fonteCasa('OVÁRIOS') || (ehFemea && historicoCastracao))) {
      reprodutivosParaAdicionar.push('OVÁRIOS');
    }
    if (!temAlgum(/UTERO/) && (fonteCasa('ÚTERO') || (ehFemea && historicoCastracao))) {
      reprodutivosParaAdicionar.push('ÚTERO');
    }
  }
  if (!ehFemea) {
    const temTE = fonteCasa('TESTICULO ESQUERDO');
    const temTD = fonteCasa('TESTICULO DIREITO');
    const temTestGenerico = !temTE && !temTD && fonteCasa('TESTICULOS');
    if (!temAlgum(/TESTICULO.*ESQUERD|^TESTICULOS$/) && (temTE || temTestGenerico || (ehMacho && historicoCastracao))) {
      reprodutivosParaAdicionar.push('TESTICULO ESQUERDO');
    }
    if (!temAlgum(/TESTICULO.*DIREIT|^TESTICULOS$/) && (temTD || temTestGenerico || (ehMacho && historicoCastracao))) {
      reprodutivosParaAdicionar.push('TESTICULO DIREITO');
    }
    if (!temAlgum(/PROSTATA/) && (fonteCasa('PROSTATA') || (ehMacho && historicoCastracao))) {
      reprodutivosParaAdicionar.push('PROSTATA');
    }
  }

  if (reprodutivosParaAdicionar.length > 0) {
    lista = inserirAntesDeConsideracoes(lista, reprodutivosParaAdicionar);
  }

  return lista;
}

function observacaoVeterinarioIndicaNormalidade(texto = '') {
  const norm = normalizarChaveOrgao(texto);
  if (!norm) return false;
  const temTermoNormal = /\b(NORMAL|NORMOESPESS|PRESERVAD|SEM ALTERAC|SEM SEDIMENT|SEM CALCUL|ARTEFATO|REVERBERAC|HABITUAL)\b/.test(norm);
  const temTermoPatologico = /\b(NODUL|MASSA|CALCUL|UROLIT|SEDIMENT|ESPESS|ALTERAD|IRREGULAR|CISTO|LIQUIDO LIVRE|LAMA|DILATAC|PIELECTAS|HIDRONEFROS|HIPERECOGEN|HIPOECOGEN|HETEROGEN|AUMENTAD|DIMINUID|LESAO|SUSPEIT|INFLAM|NEOPLAS|PIOMETR|MUCOMETR|HIPERPLAS|COLECIST|PANCREAT|GASTRIT|ENTEROPAT|LINFADEN)\b/.test(norm);
  return temTermoNormal && !temTermoPatologico;
}

/**
 * CAMADA DETERMINÍSTICA NO BACKEND:
 * Cruza os achados da Etapa 1 com o padrão do usuário e decide quais órgãos já podem ser
 * preenchidos deterministicamente com a frase exata de normalidade do médico (0 tokens)
 * e quais precisam seguir para a Etapa 2 (alterados, suspeitos, com medidas ou considerações).
 */
function classificarOrgaosParaRedacao({
  classificacaoImagens = [],
  paciente = {},
  ordemOrgaos = [],
  estiloClinico = null,
  frasesNormalidade = {},
  observacoesVeterinario = []
}) {
  const sequenciaOriginal = Array.isArray(estiloClinico?.sequenciaOrgaos) ? estiloClinico.sequenciaOrgaos : [];
  let ordemEfetiva = construirOrdemEfetivaComReprodutivo(
    ordemOrgaos,
    paciente,
    estiloClinico,
    classificacaoImagens,
    observacoesVeterinario
  );
  const historicoCastracao = String(paciente?.historicoCastracao || '').trim();
  const temTopicoLinfonodos = ordemEfetiva.some((o) => /^LINFONOD/.test(normalizarChaveOrgao(o)));
  const opcoesMatch = { temTopicoLinfonodos };

  const orgaosResolvidosBackend = [];
  const orgaosParaRedigir = [];
  const resumoAlteracoesExame = [];

  const posicoesImagensAssociadas = new Set();
  const indicesObsAssociadas = new Set();
  const obsAssociadas = new Set();

  for (const nomeOrgao of ordemEfetiva) {
    const norm = normalizarChaveOrgao(nomeOrgao);
    const ehConsideracoes = /CONSIDERACOES|CONCLUSAO|IMPRESSAO/.test(norm);
    const ehReprodutivo = /OVARIO|UTERO|TESTICULO|PROSTATA/.test(norm);

    const imagensDoOrgao = [];
    classificacaoImagens.forEach((cls, pos) => {
      if (imagemPertenceAoOrgao(cls, nomeOrgao, opcoesMatch)) {
        imagensDoOrgao.push(cls);
        posicoesImagensAssociadas.add(pos);
      }
    });

    const obsDoOrgao = observacoesVeterinario.filter((obs) => {
      const idxObs = Number(obs?.index);
      const casou = imagemPertenceAoOrgao({ orgao: obs.orgao, sigla: obs.sigla }, nomeOrgao, opcoesMatch) ||
        imagensDoOrgao.some((img) => {
          const idxImg = Number(img?.indice);
          return Number.isInteger(idxImg) && Number.isInteger(idxObs) && idxImg === idxObs;
        });
      if (casou) {
        obsAssociadas.add(obs);
        if (Number.isInteger(idxObs)) {
          indicesObsAssociadas.add(idxObs);
        }
      }
      return casou;
    });

    const { textoPadraoNormal, textoQuandoNaoVisualizada } = obterTextoNormalidadeUsuario(
      nomeOrgao,
      frasesNormalidade,
      sequenciaOriginal
    );

    const statuses = imagensDoOrgao.map((i) => String(i?.statusVisual || 'NORMAL').toUpperCase());
    const temObsVet = obsDoOrgao.length > 0;
    const temObsAudioNaoVisualizado = obsDoOrgao.some(
      (o) => o?.origem === 'audio' && String(o?.statusAudio || '').toUpperCase() === 'NAO_VISUALIZADO'
    );
    const temObsAlteracao = obsDoOrgao.some((o) => {
      if (o?.origem === 'audio' && o?.statusAudio) {
        return String(o.statusAudio).toUpperCase() === 'ALTERADO';
      }
      return !observacaoVeterinarioIndicaNormalidade(o.observacao);
    });
    const temAlterado = statuses.includes('ALTERADO') || temObsAlteracao;
    const temSuspeito = !temAlterado && statuses.includes('SUSPEITO');
    const temNormal = statuses.includes('NORMAL');
    const temImagemNaoVisualizada = statuses.includes('NAO_VISUALIZADO');
    const statusConsolidado = temAlterado
      ? 'ALTERADO'
      : temSuspeito
        ? 'SUSPEITO'
        : temNormal
          ? 'NORMAL'
          : 'NAO_VISUALIZADO';

    if (temAlterado || temSuspeito) {
      const achadosResumo = [
        ...imagensDoOrgao.map((i) => i.achadosVisuais).filter(Boolean),
        ...obsDoOrgao.map((o) => o.observacao ? `Obs. veterinário: ${o.observacao}` : '').filter(Boolean)
      ];
      resumoAlteracoesExame.push({
        orgao: nomeOrgao,
        status: statusConsolidado,
        achados: achadosResumo
      });
    }

    if (ehConsideracoes) {
      orgaosParaRedigir.push({
        orgao: nomeOrgao,
        motivo: 'consideracoes',
        statusConsolidado,
        imagensDoOrgao,
        obsDoOrgao,
        textoPadraoNormal,
        textoQuandoNaoVisualizada
      });
      continue;
    }

    if (temAlterado || temSuspeito) {
      orgaosParaRedigir.push({
        orgao: nomeOrgao,
        motivo: 'alterado_ou_suspeito',
        statusConsolidado,
        imagensDoOrgao,
        obsDoOrgao,
        textoPadraoNormal,
        textoQuandoNaoVisualizada
      });
      continue;
    }

    if (temObsVet) {
      orgaosParaRedigir.push({
        orgao: nomeOrgao,
        motivo: (temObsAudioNaoVisualizado && !temNormal) ? 'nao_visualizado' : 'observacao_veterinario',
        statusConsolidado,
        imagensDoOrgao,
        obsDoOrgao,
        textoPadraoNormal,
        textoQuandoNaoVisualizada
      });
      continue;
    }

    if (ehReprodutivo && historicoCastracao) {
      orgaosParaRedigir.push({
        orgao: nomeOrgao,
        motivo: 'historico_castracao',
        statusConsolidado,
        imagensDoOrgao,
        obsDoOrgao,
        textoPadraoNormal,
        textoQuandoNaoVisualizada
      });
      continue;
    }

    if (statusConsolidado === 'NAO_VISUALIZADO') {
      if (textoQuandoNaoVisualizada) {
        orgaosResolvidosBackend.push({
          orgao: nomeOrgao,
          texto: textoQuandoNaoVisualizada,
          diagDif: '',
          origem: 'backend_nao_visualizado'
        });
      } else if (!temImagemNaoVisualizada && ORGAOS_EXCLUSAO_SEM_FOTO_REGEX.test(norm)) {
        if (
          textoPadraoNormal &&
          ehFraseExclusaoOuNaoVisualizacao(textoPadraoNormal) &&
          !textoExigeMedidasOuDinamico(textoPadraoNormal, [], nomeOrgao)
        ) {
          orgaosResolvidosBackend.push({
            orgao: nomeOrgao,
            texto: textoPadraoNormal,
            diagDif: '',
            origem: 'backend_normal_sem_foto'
          });
        } else if (/ADRENAL/.test(norm)) {
          // Nunca alucina adrenal visualizada quando não houve foto de adrenal no exame
          orgaosResolvidosBackend.push({
            orgao: nomeOrgao,
            texto: 'Não visualizadas.',
            diagDif: '',
            origem: 'backend_nao_visualizado'
          });
        } else {
          orgaosParaRedigir.push({
            orgao: nomeOrgao,
            motivo: 'nao_visualizado',
            statusConsolidado,
            imagensDoOrgao,
            obsDoOrgao,
            textoPadraoNormal,
            textoQuandoNaoVisualizada
          });
        }
      } else {
        orgaosParaRedigir.push({
          orgao: nomeOrgao,
          motivo: 'nao_visualizado',
          statusConsolidado,
          imagensDoOrgao,
          obsDoOrgao,
          textoPadraoNormal,
          textoQuandoNaoVisualizada
        });
      }
      continue;
    }

    // statusConsolidado === 'NORMAL'
    if (textoPadraoNormal && !textoExigeMedidasOuDinamico(textoPadraoNormal, imagensDoOrgao, nomeOrgao)) {
      orgaosResolvidosBackend.push({
        orgao: nomeOrgao,
        texto: textoPadraoNormal,
        diagDif: '',
        origem: 'backend_normal_estatico'
      });
    } else {
      const textoMedidaUnica = tentarResolverNormalComMedidaUnica(textoPadraoNormal, imagensDoOrgao, nomeOrgao);
      if (textoMedidaUnica) {
        orgaosResolvidosBackend.push({
          orgao: nomeOrgao,
          texto: textoMedidaUnica,
          diagDif: '',
          origem: 'backend_normal_medida_unica'
        });
      } else {
        orgaosParaRedigir.push({
          orgao: nomeOrgao,
          motivo: 'normal_com_medidas',
          statusConsolidado,
          imagensDoOrgao,
          obsDoOrgao,
          textoPadraoNormal,
          textoQuandoNaoVisualizada
        });
      }
    }
  }

  // Captura de segurança para imagens "órfãs" relevantes (ex: linfonodos, massas, estruturas extras com alteração/caliper/obs)
  const gruposOrfaos = new Map();
  classificacaoImagens.forEach((cls, pos) => {
    if (posicoesImagensAssociadas.has(pos)) return;
    const st = String(cls?.statusVisual || 'NORMAL').toUpperCase();
    const idxCls = Number(cls?.indice);
    const obsVinculada = observacoesVeterinario.filter((o) => Number.isInteger(idxCls) && Number(o?.index) === idxCls);
    const relevante = st === 'ALTERADO' || st === 'SUSPEITO' || extrairMedidasReais([cls]).length > 0 || obsVinculada.length > 0;
    if (!relevante) return;

    const nomeBruto = String(cls?.orgao || cls?.sigla || 'ACHADOS ADICIONAIS').trim().toUpperCase();
    const chaveOrfao = normalizarChaveOrgao(nomeBruto) || 'ACHADOS ADICIONAIS';
    if (!gruposOrfaos.has(chaveOrfao)) {
      gruposOrfaos.set(chaveOrfao, { nome: nomeBruto || 'ACHADOS ADICIONAIS', imagens: [], obs: [] });
    }
    const g = gruposOrfaos.get(chaveOrfao);
    g.imagens.push(cls);
    obsVinculada.forEach((o) => {
      if (!g.obs.includes(o)) g.obs.push(o);
      obsAssociadas.add(o);
      if (Number.isInteger(Number(o?.index))) indicesObsAssociadas.add(Number(o.index));
    });
  });

  // Observações do veterinário que não casaram com nenhum órgão nem com nenhuma imagem da Etapa 1
  observacoesVeterinario.forEach((obs) => {
    if (obsAssociadas.has(obs)) return;
    const idxObs = Number(obs?.index);
    if (Number.isInteger(idxObs) && indicesObsAssociadas.has(idxObs)) return;
    const nomeBruto = (obs?.orgao && !/sem identifica/i.test(obs.orgao))
      ? String(obs.orgao).trim().toUpperCase()
      : 'ACHADOS ADICIONAIS';
    const chaveOrfao = normalizarChaveOrgao(nomeBruto) || 'ACHADOS ADICIONAIS';
    if (!gruposOrfaos.has(chaveOrfao)) {
      gruposOrfaos.set(chaveOrfao, { nome: nomeBruto, imagens: [], obs: [] });
    }
    gruposOrfaos.get(chaveOrfao).obs.push(obs);
  });

  if (gruposOrfaos.size > 0) {
    const nomesOrfaos = [];
    for (const [, grupo] of gruposOrfaos.entries()) {
      const sts = grupo.imagens.map((i) => String(i?.statusVisual || 'NORMAL').toUpperCase());
      const temObsAudioNaoVis = grupo.obs.some(
        (o) => o?.origem === 'audio' && String(o?.statusAudio || '').toUpperCase() === 'NAO_VISUALIZADO'
      );
      const temObsAlt = grupo.obs.some((o) => {
        if (o?.origem === 'audio' && o?.statusAudio) {
          return String(o.statusAudio).toUpperCase() === 'ALTERADO';
        }
        return !observacaoVeterinarioIndicaNormalidade(o.observacao);
      });
      const ehAlt = sts.includes('ALTERADO') || temObsAlt;
      const ehSusp = !ehAlt && sts.includes('SUSPEITO');
      const ehNorm = sts.includes('NORMAL');
      const statusCons = ehAlt
        ? 'ALTERADO'
        : ehSusp
          ? 'SUSPEITO'
          : (temObsAudioNaoVis && !ehNorm)
            ? 'NAO_VISUALIZADO'
            : 'NORMAL';
      const motivo = (ehAlt || ehSusp)
        ? 'alterado_ou_suspeito'
        : (temObsAudioNaoVis && !ehNorm)
          ? 'nao_visualizado'
          : (grupo.obs.length > 0 ? 'observacao_veterinario' : 'normal_com_medidas');

      nomesOrfaos.push(grupo.nome);
      orgaosParaRedigir.push({
        orgao: grupo.nome,
        motivo,
        statusConsolidado: statusCons,
        imagensDoOrgao: grupo.imagens,
        obsDoOrgao: grupo.obs,
        textoPadraoNormal: '',
        textoQuandoNaoVisualizada: ''
      });
      if (ehAlt || ehSusp) {
        resumoAlteracoesExame.push({
          orgao: grupo.nome,
          status: statusCons,
          achados: [
            ...grupo.imagens.map((i) => i.achadosVisuais).filter(Boolean),
            ...grupo.obs.map((o) => o.observacao ? `Obs. veterinário: ${o.observacao}` : '').filter(Boolean)
          ]
        });
      }
    }
    ordemEfetiva = inserirAntesDeConsideracoes(ordemEfetiva, nomesOrfaos);
  }

  return {
    ordemEfetiva,
    orgaosResolvidosBackend,
    orgaosParaRedigir,
    resumoAlteracoesExame,
    historicoCastracao
  };
}

/**
 * ETAPA 2 (REDAÇÃO SOMENTE TEXTO NO ESTILO DO MÉDICO):
 * Recebe apenas os órgãos que precisam de redação (alterados, suspeitos, normais com medidas
 * dinâmicas e considerações) — sem imagens — e redige no estilo fiel do usuário.
 */
function construirPromptRedacaoLaudo({
  paciente = {},
  orgaosParaRedigir = [],
  resumoAlteracoesExame = [],
  nomeClinica = 'Vetaro',
  identificacaoProfissional = 'Médico(a) Veterinário(a)',
  usarEstiloClonado = false,
  estiloClinico = null,
  contextoClinicoAudio = null,
  preferenciasAprendidas = []
}) {
  const blocoPreferencias = construirBlocoPreferenciasAprendidas(preferenciasAprendidas, {
    orgaosAlvo: orgaosParaRedigir.map((o) => o.orgao)
  });
  const regraSubitens = estiloClinico?.usarSubitensComTraco
    ? '- PRESERVE AS QUEBRAS DE LINHA E OS TRAÇOS ("\\n- ") nos órgãos cujo modelo padrão utiliza sub-itens.'
    : '';
  const regraObsItalico = estiloClinico?.usarObsItalico
    ? '- Se o texto padrão do órgão terminar com "\\nObs.: ...", mantenha essa linha quando aplicável.'
    : '';
  const regraDiagDif = estiloClinico?.usarDiagDifSeparado === false
    ? '- NÃO utilize o campo "diagDif" (retorne sempre "diagDif": ""). NÃO escreva "DIAG DIF.:" no texto. Incorpore eventuais suspeitas diagnósticas naturalmente no texto ("compatível com...", "sugestivo de...").'
    : '- Para órgãos com status "ALTERADO" ou "SUSPEITO", preencha "diagDif" com diagnósticos diferenciais em CAIXA ALTA (NUNCA escreva "DIAG DIF.:" dentro de "texto"). Para órgãos "NORMAL" ou "NAO_VISUALIZADO", retorne "diagDif": "".';

  const itensPayload = orgaosParaRedigir.map((item) => {
    const incluirRefNormal = item.motivo !== 'alterado_ou_suspeito' || Boolean(estiloClinico?.usarSubitensComTraco);
    return {
      orgao: item.orgao,
      motivo: item.motivo,
      statusConsolidado: item.statusConsolidado,
      medidasLidas: extrairMedidasReais(item.imagensDoOrgao),
      achadosImagens: item.imagensDoOrgao.map((i) => ({
        sigla: i.sigla,
        medidasLidas: i.medidasLidas || [],
        ecogenicidadeEcotextura: i.ecogenicidadeEcotextura || '',
        contornosParedes: i.contornosParedes || '',
        conteudoLesoes: i.conteudoLesoes || '',
        achadosVisuais: i.achadosVisuais || '',
        ...(i.suspeitasDiagnosticas ? { suspeitasDiagnosticas: i.suspeitasDiagnosticas } : {}),
        statusVisual: i.statusVisual
      })),
      observacoesVeterinario: item.obsDoOrgao.map((o) => o.observacao),
      ...(incluirRefNormal && item.textoPadraoNormal ? { textoReferenciaNormalMedico: item.textoPadraoNormal } : {})
    };
  });

  return `Você é um médico veterinário redator de laudos ultrassonográficos para ${nomeClinica} (${identificacaoProfissional})${usarEstiloClonado ? ' reproduzindo FIELMENTE o estilo de escrita do médico' : ' no Padrão Vetaro'}.

### REGRAS OBRIGATÓRIAS DE REDAÇÃO:
1. PROIBIÇÃO ABSOLUTA DE REGRESSÃO À NORMALIDADE:
   - Para qualquer órgão com motivo "alterado_ou_suspeito" (status "ALTERADO" ou "SUSPEITO"), é TERMINANTEMENTE PROIBIDO escrever frase de normalidade ou copiar "textoReferenciaNormalMedico".
   - Redija uma descrição técnica fiel a TODOS os achados de "achadosImagens", "medidasLidas" e "observacoesVeterinario", mantendo o vocabulário e o tom do médico.
   - Para status "SUSPEITO", use formulação clínica cautelosa (ex.: "discreta alteração...", "sugerindo...", "a correlacionar clinicamente").
2. ÓRGÃOS NORMAIS COM MEDIDAS (motivo "normal_com_medidas"):
   - Mantenha FIELMENTE a frase e o vocabulário em "textoReferenciaNormalMedico" (sem parafrasear nem inventar expressões como "em seu maior eixo longitudinal").
   - Se "textoReferenciaNormalMedico" tiver placeholder (X,XX cm, [repleção]) ou medida antiga, substitua-o pelas "medidasLidas" reais deste exame.
   - OBRIGATÓRIO INCLUIR MEDIDAS: se "textoReferenciaNormalMedico" NÃO tiver placeholder nem medida antiga, mas "medidasLidas" trouxer medidas reais dos calipers, INSIRA OBRIGATORIAMENTE todas as medidas reais de forma natural na frase do médico (ex.: "dimensões preservadas, medindo aproximadamente 4,34 cm"; "paredes normoespessas, medindo aproximadamente 0,08 cm"; "medindo aproximadamente 0,22 cm em duodeno e 0,09 cm em cólon descendente"). NUNCA omita uma medida presente em "medidasLidas".
   - Nunca invente medidas que não estejam em "medidasLidas". Se "medidasLidas" estiver vazio, remova o trecho "medindo X,XX cm" sem inventar valores. Para GLÂNDULA ADRENAL, se houver foto de apenas um lado (AE ou AD), informe também que a contralateral não foi visualizada.
3. OBSERVAÇÃO DO VETERINÁRIO EM ÓRGÃO NORMAL (motivo "observacao_veterinario"):
   - Integre fielmente "observacoesVeterinario" ao texto do órgão. Só preencha "diagDif" se a observação ou a imagem indicar alteração clínica real.
4. ÓRGÃOS NÃO VISUALIZADOS / HISTÓRICO DE CASTRAÇÃO:
   - Se motivo for "historico_castracao", informe de forma objetiva conforme "paciente.historicoCastracao".
   - Se motivo for "nao_visualizado", informe objetivamente que não foi visualizado/avaliado (mencionando o motivo se constar em "achadosImagens", ex.: interposição gasosa), sem inventar medidas ou declarar normalidade.
5. CONSIDERAÇÕES (motivo "consideracoes"):
   - Redija uma conclusão/conduta coerente com "resumoAlteracoesExame". Se "contextoClinicoAudio" informar "suspeitaClinica" ou "observacoesGerais" ditadas pelo veterinário, correlacione os achados com a suspeita clínica e inclua recomendações pertinentes. Se não houver alterações, use formulação sucinta de acompanhamento conforme indicação clínica.
   - Se uma observação em "observacoesVeterinario" trouxer o aviso de possível divergência entre áudio e imagem, NÃO apague o achado visual; mantenha a descrição visual objetiva e redija de forma técnica e cautelosa.
6. FORMATAÇÃO, ESTILO CLÍNICO E DIAGNÓSTICOS DIFERENCIAIS:
   - Use EXATAMENTE o mesmo nome de "orgao" fornecido na entrada (respeitando maiúsculas/minúsculas).
   - INÍCIO DE FRASE E FLUIDEZ: Comece SEMPRE o campo "texto" com letra MAIÚSCULA em frase completa e autônoma (ex.: "Em topografia habitual...", "Localizado em topografia habitual...", "Segmentos parcialmente visibilizados..."). NUNCA comece com minúscula (proibido "urinária com...", "apresentando..."), NUNCA complete sintaticamente o título do órgão e NUNCA repita o nome do órgão no início da frase (proibido "Estômago apresentando..." sob o tópico ESTOMAGO).
   - PROIBIÇÃO DE VALORES DE REFERÊNCIA: NUNCA escreva valores de referência ou limites fisiológicos entre parênteses no texto do laudo (proibido "(valor de referência para felinos de até 0,36 cm)", "(limite fisiológico de até 0,26 cm)"). Relate apenas a medida aferida e a interpretação clínica objetiva.
   ${regraDiagDif}
   ${regraSubitens}
   ${regraObsItalico}
${blocoPreferencias ? `\n${blocoPreferencias}\n` : ''}
### DADOS DO EXAME:
${JSON.stringify({ paciente, resumoAlteracoesExame, ...(contextoClinicoAudio ? { contextoClinicoAudio } : {}), orgaosParaRedigir: itensPayload }, null, 2)}

### RETORNE EXCLUSIVAMENTE JSON VÁLIDO (SEM MARKDOWN):
{
  "laudo": [
    {
      "orgao": "Nome exato do Órgão",
      "texto": "Descrição técnica final...",
      "diagDif": "DIAGNÓSTICOS DIFERENCIAIS EM CAIXA ALTA ou string vazia"
    }
  ]
}
`;
}

function normalizarTextoComparacao(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b\d+[,.]\d+\s*(?:cm|mm)\b/g, ' ')
    .replace(/\bx[,.]x+\s*(?:cm|mm)?\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function contemTermoClinicoAlteracao(texto = '') {
  const norm = normalizarChaveOrgao(texto);
  return /(ESPESSAD|SEDIMENT|UROLIT|CALCULO|LITI|HIPERECOGEN|HIPOECOGEN|HETEROGEN|NODUL|MASSA|CISTO|LAMA BILIAR|MUCOCEL|HIDRONEFROS|PIELECTAS|DILATAC|IRREGULAR|PERDA DA DIFERENCIAC|SINAL DA MEDULAR|AUMENTAD|ESPLENOMEGAL|HEPATOMEGAL|NEFROMEGAL|MICRO HEPAT|DIMINUID|LIQUIDO LIVRE|EFUSAO|PIOMETR|MUCOMETR|HIPERPLAS|LINFADEN|REATIVIDAD|EDEMA|ALTERAC|DISCRET[AO]\s+ALTERAC|SUGESTIV|COMPATIVEL|CORRELACIONAR|SUSPEIT|CONGEST|INFARTO|FIBROS|MINERALIZ|CORRUG|CORPO ESTRANHO)/.test(norm);
}

function detectarRegressaoParaNormalidade(textoRedigido, textoPadraoNormal) {
  const red = String(textoRedigido || '').trim();
  if (!red) return true;
  const normPadrao = normalizarTextoComparacao(textoPadraoNormal);
  if (normPadrao.length <= 20) return false;
  const normRedigido = normalizarTextoComparacao(red);
  if (normRedigido === normPadrao) return true;

  // Se o texto redigido não contém nenhum termo de alteração e tem alta sobreposição lexical com o texto normal padrão
  if (!contemTermoClinicoAlteracao(red)) {
    const tokensPadrao = new Set(normPadrao.split(' ').filter((w) => w.length > 2));
    const tokensRedigido = new Set(normRedigido.split(' ').filter((w) => w.length > 2));
    if (tokensPadrao.size >= 5 && tokensRedigido.size >= 5) {
      let intersecao = 0;
      for (const w of tokensRedigido) {
        if (tokensPadrao.has(w)) intersecao++;
      }
      const uniao = new Set([...tokensPadrao, ...tokensRedigido]).size;
      const jaccard = uniao > 0 ? intersecao / uniao : 0;
      if (jaccard >= 0.8) return true;
    }
  }
  return false;
}

function extrairDiagDifFallbackEtapa1(infoOrgao) {
  const suspeitas = (infoOrgao?.imagensDoOrgao || [])
    .map((i) => String(i?.suspeitasDiagnosticas || '').trim())
    .filter(Boolean);
  return [...new Set(suspeitas)].join('; ');
}

function sintetizarFallbackAchadoEtapa1(infoOrgao) {
  const partes = [];
  for (const img of (infoOrgao.imagensDoOrgao || [])) {
    const medidasReais = extrairMedidasReais([img]);
    const medidas = medidasReais.length > 0
      ? ` (medidas: ${medidasReais.join(', ')})`
      : '';
    const desc = [img.achadosVisuais, img.ecogenicidadeEcotextura, img.contornosParedes, img.conteudoLesoes]
      .filter((s) => s && !/^nenhum[a]?$/i.test(String(s).trim()))
      .slice(0, 2)
      .join('. ');
    if (desc) partes.push(`${desc}${medidas}`);
  }
  for (const obs of (infoOrgao.obsDoOrgao || [])) {
    if (obs.observacao) partes.push(`Observação do examinador: ${obs.observacao}`);
  }
  if (partes.length === 0) {
    return 'Alteração visual sinalizada na auditoria das imagens; correlacionar clinicamente.';
  }
  return partes.join(' ').replace(/\s+/g, ' ').trim();
}

function sintetizarFallbackNormalComMedidas(infoOrgao) {
  const base = String(infoOrgao?.textoPadraoNormal || '').trim();
  const medidasReais = extrairMedidasReais(infoOrgao?.imagensDoOrgao || []);
  const primeiraMedida = medidasReais.length > 0
    ? (medidasReais[0].match(/\d+[,.]\d+\s*(?:cm|mm)/i)?.[0] || medidasReais[0]).replace('.', ',')
    : null;

  if (!base) {
    return sintetizarFallbackAchadoEtapa1(infoOrgao);
  }

  let texto = base;
  // Remove opções entre colchetes do template (ex: [pouca / adequada / cheia] -> adequada)
  texto = texto.replace(/\[[^\]]+\/[^\]]+\]/g, 'adequada');

  const regexMedidaTemplate = /X[,.]X+\s*(?:cm|mm)|_+\s*(?:cm|mm)|\b\d+[,.]\d+\s*(?:cm|mm)\b/gi;
  const matchesTemplate = texto.match(regexMedidaTemplate) || [];

  if (matchesTemplate.length === 1 && primeiraMedida) {
    texto = texto.replace(regexMedidaTemplate, primeiraMedida);
  } else if (matchesTemplate.length > 0) {
    // Nunca vaza "X,XX cm" ou medidas antigas de PDF clonado
    texto = texto
      .replace(/,?\s*medindo\s+(?:aproximadamente\s+)?(?:X[,.]X+|_+|\d+[,.]\d+)\s*(?:cm|mm)/gi, '')
      .replace(/\s*\([^)]*(?:X[,.]X+|_+|\d+[,.]\d+\s*(?:cm|mm))[^)]*\)/gi, '')
      .replace(regexMedidaTemplate, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([.,;])/g, '$1')
      .trim();
    if (medidasReais.length > 0) {
      texto = `${texto} (Medidas aferidas: ${medidasReais.join('; ')}.)`.replace(/\.\s*\(/, ' (');
    }
  } else if (medidasReais.length > 0) {
    texto = `${texto} (Medidas aferidas: ${medidasReais.join('; ')}.)`;
  }

  return texto.trim();
}

function sintetizarFallbackNaoVisualizado(infoOrgao) {
  if (infoOrgao?.textoQuandoNaoVisualizada) {
    return infoOrgao.textoQuandoNaoVisualizada;
  }
  const motivoImg = (infoOrgao?.imagensDoOrgao || [])
    .map((i) => String(i?.achadosVisuais || '').trim())
    .filter(Boolean)
    .join(' ');
  return motivoImg
    ? `Estrutura não adequadamente visualizada nesta avaliação (${motivoImg}).`
    : 'Estrutura não visualizada nesta avaliação.';
}

function sanitizarTextoRedacaoLaudo(texto = '', nomeOrgao = '') {
  let out = String(texto || '').trim();
  if (!out) return '';

  // 1. Remove vazamentos de valores de referência/limites fisiológicos entre parênteses
  out = out.replace(
    /\s*\((?:valor(?:es)?\s+de\s+refer[êe]ncia|limite\s+(?:fisiol[óo]gico|superior|normal)|refer[êe]ncia\s+(?:para\s+)?(?:felinos|caninos|c[ãa]es|gatos|normal))[^)]*\)/gi,
    ''
  );

  // 2. Corrige início quebrado completando o título (ex.: "BEXIGA: urinária com...")
  const normOrg = normalizarChaveOrgao(nomeOrgao);
  if (/^BEXIGA$/.test(normOrg) && /^urin[áa]ria\b/i.test(out)) {
    out = out.replace(/^urin[áa]ria[\s,]+/i, 'Em topografia habitual, ');
  }

  // 3. Remove repetição redundante do nome do órgão no início da frase (ex.: "ESTOMAGO: Estômago apresentando...")
  const regexNomeOrg = new RegExp(`^(?:o\\s+|a\\s+|os\\s+|as\\s+)?${nomeOrgao.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s,:]+`, 'i');
  const normSemAcentoInicio = normalizarChaveOrgao(out.slice(0, Math.min(out.length, normOrg.length + 12)));
  if (normOrg.length >= 4 && normSemAcentoInicio.startsWith(`${normOrg} `) && !/^\s*-/.test(out)) {
    // Remove o prefixo repetido preservando a continuação
    const palavrasOrg = normOrg.split(' ').length;
    const palavrasOut = out.split(/\s+/);
    if (palavrasOut.length > palavrasOrg) {
      out = palavrasOut.slice(palavrasOrg).join(' ').replace(/^[,:\-–—\s]+/, '');
    }
  } else if (regexNomeOrg.test(out) && !/^\s*-/.test(out)) {
    out = out.replace(regexNomeOrg, '');
  }

  // 4. Garante letra inicial maiúscula (preservando linhas iniciadas por "-")
  if (out && !/^\s*-/.test(out)) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }

  return out.replace(/\s+([.,;:])/g, '$1').replace(/ {2,}/g, ' ').trim();
}

const ROTULO_SIGLA_MEDIDA = {
  DUO: 'duodeno',
  JJ: 'jejuno',
  CD: 'cólon descendente',
  ILEO: 'íleo',
  RE: 'RE',
  RD: 'RD',
  OE: 'OE',
  OD: 'OD',
  AE: 'AE',
  AD: 'AD',
  CUE: 'CUE',
  CUD: 'CUD'
};

function garantirMedidasNoTextoNormal(texto, infoOrgao) {
  let out = String(texto || '').trim();
  if (!out || !infoOrgao || infoOrgao.motivo !== 'normal_com_medidas') return out;

  const itensMedidas = [];
  for (const img of (infoOrgao.imagensDoOrgao || [])) {
    const siglaNorm = normalizarChaveOrgao(img?.sigla || '');
    for (const m of extrairMedidasReais([img])) {
      const match = m.match(/(\d+[,.]\d+)\s*(cm|mm)/i);
      if (!match) continue;
      const numBr = match[1].replace('.', ',');
      const unid = match[2].toLowerCase();
      const valorFmt = `${numBr} ${unid}`;
      const numPonto = numBr.replace(',', '.');
      if (!out.includes(numBr) && !out.includes(numPonto)) {
        const chaveDedup = `${siglaNorm}:${valorFmt}`;
        if (!itensMedidas.some((x) => x.chave === chaveDedup)) {
          itensMedidas.push({
            chave: chaveDedup,
            valorFmt,
            rotulo: ROTULO_SIGLA_MEDIDA[siglaNorm] || ''
          });
        }
      }
    }
  }

  if (itensMedidas.length === 0) return out;

  let trechoMedida = '';
  if (itensMedidas.length === 1) {
    const unico = itensMedidas[0];
    trechoMedida = unico.rotulo && /duodeno|jejuno|c[óo]lon|íleo/i.test(unico.rotulo)
      ? `medindo aproximadamente ${unico.valorFmt} em ${unico.rotulo}`
      : `medindo aproximadamente ${unico.valorFmt}`;
  } else {
    const temSegmentoTgi = itensMedidas.some((x) => /duodeno|jejuno|c[óo]lon|íleo/i.test(x.rotulo));
    if (temSegmentoTgi) {
      const partes = itensMedidas.map((x) => (x.rotulo ? `${x.valorFmt} em ${x.rotulo}` : x.valorFmt));
      trechoMedida = `medindo aproximadamente ${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
    } else {
      const partes = itensMedidas.map((x) => (x.rotulo ? `${x.rotulo}: ${x.valorFmt}` : x.valorFmt));
      trechoMedida = `medindo aproximadamente ${partes.join('; ')}`;
    }
  }

  // Insere naturalmente no ponto anatômico adequado da frase do médico
  if (/(dimens[õo]es\s+preservadas)(?!\s*,?\s*medindo)/i.test(out)) {
    return out.replace(/(dimens[õo]es\s+preservadas)/i, `$1, ${trechoMedida}`);
  }
  if (/(paredes\s+normoespess(?:as|adas))(?!\s*,?\s*medindo)/i.test(out)) {
    return out.replace(/(paredes\s+normoespess(?:as|adas))/i, `$1, ${trechoMedida}`);
  }
  if (out.endsWith('.')) {
    return `${out.slice(0, -1)} (${trechoMedida}).`;
  }
  return `${out} (${trechoMedida})`;
}

/**
 * Mescla os órgãos resolvidos deterministicamente no Backend com os redigidos na Etapa 2,
 * aplicando guarda anti-regressão para impedir que qualquer alteração da Etapa 1 seja
 * sobrescrita por frase de normalidade.
 */
function mesclarLaudoComNormalidadeBackend(classificacaoOrgaos, laudoEtapa2 = []) {
  const {
    ordemEfetiva,
    orgaosResolvidosBackend,
    orgaosParaRedigir,
    resumoAlteracoesExame = [],
    historicoCastracao = ''
  } = classificacaoOrgaos;

  const mapaBackend = new Map();
  for (const item of orgaosResolvidosBackend) {
    mapaBackend.set(normalizarChaveOrgao(item.orgao), item);
  }

  const mapaRedigirInfo = new Map();
  for (const info of orgaosParaRedigir) {
    mapaRedigirInfo.set(normalizarChaveOrgao(info.orgao), info);
  }

  const mapaEtapa2 = new Map();
  if (Array.isArray(laudoEtapa2)) {
    for (const item of laudoEtapa2) {
      if (item && item.orgao) {
        mapaEtapa2.set(normalizarChaveOrgao(item.orgao), item);
      }
    }
  }

  const laudoFinal = [];

  for (const nomeOrgao of ordemEfetiva) {
    const chave = normalizarChaveOrgao(nomeOrgao);

    if (mapaBackend.has(chave)) {
      const resolvido = mapaBackend.get(chave);
      laudoFinal.push({
        orgao: nomeOrgao,
        texto: resolvido.texto,
        diagDif: resolvido.diagDif || ''
      });
      continue;
    }

    const info = mapaRedigirInfo.get(chave);
    const redigido = mapaEtapa2.get(chave);

    if (info && info.motivo === 'alterado_ou_suspeito') {
      const textoBrutoEtapa2 = String(redigido?.texto || '').trim();
      const regrediuParaNormal = detectarRegressaoParaNormalidade(textoBrutoEtapa2, info.textoPadraoNormal);

      if (regrediuParaNormal) {
        console.warn(`🛡️ [ANTI-REGRESSÃO] Órgão "${nomeOrgao}" (${info.statusConsolidado}) regrediu para texto normal na Etapa 2. Preservando achados da Etapa 1.`);
        laudoFinal.push({
          orgao: nomeOrgao,
          texto: sintetizarFallbackAchadoEtapa1(info),
          diagDif: String(redigido?.diagDif || '').trim() || extrairDiagDifFallbackEtapa1(info)
        });
      } else {
        laudoFinal.push({
          orgao: nomeOrgao,
          texto: sanitizarTextoRedacaoLaudo(textoBrutoEtapa2, nomeOrgao),
          diagDif: String(redigido?.diagDif || '').trim()
        });
      }
      continue;
    }

    if (redigido && String(redigido.texto || '').trim()) {
      let textoFinalItem = sanitizarTextoRedacaoLaudo(redigido.texto, nomeOrgao);
      if (info && info.motivo === 'normal_com_medidas') {
        textoFinalItem = garantirMedidasNoTextoNormal(textoFinalItem, info);
      }
      laudoFinal.push({
        orgao: nomeOrgao,
        texto: textoFinalItem,
        diagDif: String(redigido.diagDif || '').trim()
      });
    } else if (info) {
      let textoFallback = '';
      if (info.motivo === 'normal_com_medidas') {
        textoFallback = sintetizarFallbackNormalComMedidas(info);
      } else if (info.motivo === 'historico_castracao') {
        textoFallback = historicoCastracao
          ? `Estrutura não visualizada; paciente com histórico de castração (${historicoCastracao}).`
          : 'Estrutura não visualizada (histórico de castração).';
      } else if (info.motivo === 'nao_visualizado') {
        textoFallback = sintetizarFallbackNaoVisualizado(info);
      } else if (info.motivo === 'consideracoes') {
        textoFallback = resumoAlteracoesExame.length > 0
          ? 'Sugere-se acompanhamento ultrassonográfico das alterações visibilizadas e correlação com achados clínicos e exames complementares.'
          : (info.textoPadraoNormal || 'Sugere-se acompanhamento ultrassonográfico conforme indicação clínica.');
      } else if (info.motivo === 'observacao_veterinario') {
        textoFallback = sintetizarFallbackAchadoEtapa1(info);
      } else {
        textoFallback = info.textoQuandoNaoVisualizada || info.textoPadraoNormal || sintetizarFallbackAchadoEtapa1(info);
      }
      laudoFinal.push({
        orgao: nomeOrgao,
        texto: textoFallback,
        diagDif: ''
      });
    }
  }

  // Preserva eventuais órgãos extras retornados pela Etapa 2, inserindo antes de CONSIDERAÇÕES
  const chavesJaIncluidas = new Set(laudoFinal.map((it) => normalizarChaveOrgao(it.orgao)));
  if (Array.isArray(laudoEtapa2)) {
    for (const item of laudoEtapa2) {
      const ch = normalizarChaveOrgao(item?.orgao);
      if (ch && !chavesJaIncluidas.has(ch) && String(item?.texto || '').trim()) {
        const novoItem = {
          orgao: String(item.orgao).trim(),
          texto: String(item.texto).trim(),
          diagDif: String(item.diagDif || '').trim()
        };
        const idxCons = laudoFinal.findIndex((it) => /CONSIDERACOES|CONCLUSAO|IMPRESSAO/.test(normalizarChaveOrgao(it.orgao)));
        if (idxCons !== -1) {
          laudoFinal.splice(idxCons, 0, novoItem);
        } else {
          laudoFinal.push(novoItem);
        }
        chavesJaIncluidas.add(ch);
      }
    }
  }

  return laudoFinal;
}

async function analisarExameComIA(caminhoImagens, apiKey, opcoes = {}) {
  if (opcoes?.usarMockLocal === true && isAmbienteLocalSeguro(opcoes.req || null)) {
    console.log('🧪 [MODO LOCAL - 0 TOKENS] Gerando laudo de ultrassom simulado sem chamar API Gemini.');
    return gerarAnaliseUltrassomMock(caminhoImagens, opcoes);
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  const modelosCandidatos = [
    'gemini-3.8-flash'
  ];

  const usuario = opcoes.usuario || null;
  let layout = opcoes.layout || null;
  if (!layout && usuario?.id) {
    try {
      layout = await obterLayout(usuario.id);
    } catch (_) {}
  }

  const nomeClinica = usuario?.nomeClinica || 'Vetaro';
  const identificacaoProfissional = usuario?.nome
    ? `${usuario.nome}${usuario.crmv ? ' - ' + usuario.crmv : ''}`
    : 'Médico(a) Veterinário(a)';

  const perfilLaudo = opcoes.perfilLaudo || null;
  const preferenciasAprendidas = Array.isArray(opcoes.preferenciasAprendidas)
    ? opcoes.preferenciasAprendidas
    : [];
  const frasesNormalidadeBase = {
    ...(perfilLaudo?.frasesNormalidade && typeof perfilLaudo.frasesNormalidade === 'object' ? perfilLaudo.frasesNormalidade : {}),
    ...(opcoes.frasesNormalidadePadraoIa && typeof opcoes.frasesNormalidadePadraoIa === 'object' ? opcoes.frasesNormalidadePadraoIa : {})
  };
  const frasesNormalidadeEfetivas = mesclarFrasesNormalidadeComAprendizado(
    frasesNormalidadeBase,
    preferenciasAprendidas
  );
  if (preferenciasAprendidas.length > 0) {
    console.log(`🧠 [APRENDIZADO CONTÍNUO] Aplicando ${preferenciasAprendidas.length} preferência(s) aprendida(s) ativa(s) nas instruções deste laudo.`);
  }

  const ordemOrgaos = (Array.isArray(opcoes.ordemOrgaos) && opcoes.ordemOrgaos.length > 0)
    ? opcoes.ordemOrgaos
    : (Array.isArray(perfilLaudo?.ordemOrgaos) && perfilLaudo.ordemOrgaos.length > 0)
      ? perfilLaudo.ordemOrgaos
      : (Array.isArray(layout?.writing_style_json?.sequenciaOrgaos) ? layout.writing_style_json.sequenciaOrgaos.map(o => o.orgao) : null) ||
        [];

  const usarEstiloClonado = Boolean(
    layout &&
    layout.modo_template === 'clonado_pdf' &&
    layout.writing_style_json &&
    Array.isArray(layout.writing_style_json.sequenciaOrgaos)
  );

  const opcoesOrgaos = {
    ordemOrgaos,
    frasesNormalidade: frasesNormalidadeEfetivas,
    preferenciasAprendidas
  };

  const observacoesVeterinario = normalizarObservacoesImagens(opcoes.observacoesImagens, caminhoImagens.length);
  const blocoObservacoesVet = construirBlocoObservacoesVeterinario(observacoesVeterinario);
  const blocoObservacoesVetEtapa1 = construirBlocoObservacoesVeterinario(observacoesVeterinario, { somenteAuditoriaVisual: true });
  const mapaObservacoesPorIndice = new Map(observacoesVeterinario.map((o) => [o.index, o]));

  const NIVEIS_THINKING_VALIDOS = new Set(['MINIMAL', 'LOW', 'MEDIUM', 'HIGH', 'XHIGH']);
  const obterGenerationConfig = (nomeModelo, { nivelThinkingOverride = null, ativarThinkingVisao = false } = {}) => {
    if (/hydrogen/i.test(nomeModelo || '')) {
      const nivelEnv = String(nivelThinkingOverride || process.env.GEMINI_HYDROGEN_THINKING_LEVEL || 'HIGH').trim().toUpperCase();
      const thinkingLevel = NIVEIS_THINKING_VALIDOS.has(nivelEnv) ? nivelEnv : 'HIGH';
      return {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel }
      };
    }
    const baseCfg = {
      temperature: 0.15,
      topP: 0.9,
      responseMimeType: 'application/json'
    };
    if (ativarThinkingVisao) {
      const nivelVisaoEnv = String(process.env.GEMINI_VISION_THINKING_LEVEL || 'MEDIUM').trim().toUpperCase();
      if (nivelVisaoEnv && nivelVisaoEnv !== 'OFF' && nivelVisaoEnv !== 'NONE' && NIVEIS_THINKING_VALIDOS.has(nivelVisaoEnv)) {
        baseCfg.thinkingConfig = { thinkingLevel: nivelVisaoEnv };
      }
    }
    return baseCfg;
  };

  const apiKeyLimpa = String(apiKey || '').trim();
  const paidApiKey = String(
    opcoes.paidApiKey ||
    process.env.GEMINI_API_KEY_PAID ||
    process.env.GEMINI_PAID_API_KEY ||
    ''
  ).trim();
  let chaveFreeFalhouNestaRequisicao = false;

  const executarComFallbackChaves = async (conteudoEnvio, rotuloEtapa, imagensQtdLog, opcoesEtapa = {}) => {
    let ultimoErroEtapa = null;
    const {
      preferirModeloRapido = false,
      ativarThinkingVisao = false,
      validarSchema = null
    } = opcoesEtapa;

    const tentarNoCliente = async (client, nomeModelo, rotuloChave, maxTentativas = 2) => {
      let generationConfig = obterGenerationConfig(nomeModelo, {
        nivelThinkingOverride: preferirModeloRapido ? 'LOW' : null,
        ativarThinkingVisao
      });
      for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
        const nivelThinkingAtivo = generationConfig?.thinkingConfig?.thinkingLevel || null;
        try {
          console.log(`🤖 [${rotuloEtapa} | ${rotuloChave}] Chamando modelo ${nomeModelo}${nivelThinkingAtivo ? ` [thinking: ${nivelThinkingAtivo}]` : ''} (tentativa ${tentativa}/${maxTentativas})...`);
          const model = client.getGenerativeModel({ model: nomeModelo, generationConfig });
          const result = await model.generateContent(conteudoEnvio);
          const responseText = result.response.text().trim();
          const jsonClean = responseText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
          const jsonParsed = JSON.parse(jsonClean);
          if (typeof validarSchema === 'function') {
            const erroSchema = validarSchema(jsonParsed);
            if (erroSchema) {
              const errVal = new Error(`Resposta JSON inválida (${erroSchema})`);
              errVal.ehSchemaInvalido = true;
              throw errVal;
            }
          }
          const resumoTokens = calcularResumoTokens(
            result?.response?.usageMetadata,
            nomeModelo,
            rotuloChave,
            imagensQtdLog
          );
          if (resumoTokens && nivelThinkingAtivo) {
            resumoTokens.thinkingLevel = nivelThinkingAtivo;
          }
          return { jsonParsed, resumoTokens };
        } catch (err) {
          const msgErr = String(err?.message || '');
          // Fallback automático caso o modelo/endpoint não aceite thinkingConfig
          if (generationConfig?.thinkingConfig && /400|invalid|unknown|thinkingConfig|thinkingLevel/i.test(msgErr)) {
            console.warn(`⚠️ [${rotuloEtapa} | ${rotuloChave}] ${nomeModelo} rejeitou thinkingConfig; repetindo sem thinking.`);
            const { thinkingConfig, ...cfgSemThinking } = generationConfig;
            generationConfig = cfgSemThinking;
            tentativa--;
            continue;
          }
          const status = err?.status || err?.response?.status || '';
          const ehTransitorio = status === 503 || status === 429 || /503|429|high demand|overloaded|temporarily/i.test(msgErr);
          const ehJsonOuSchema = err instanceof SyntaxError || Boolean(err?.ehSchemaInvalido);
          console.warn(`⚠️ [${rotuloEtapa} | ${rotuloChave}] Tentativa ${tentativa}/${maxTentativas} com ${nomeModelo} falhou: ${err.message}${err.cause ? ' (Detalhe: ' + (err.cause.code || err.cause.message) + ')' : ''}.`);
          ultimoErroEtapa = err;
          if (tentativa < maxTentativas && (ehTransitorio || ehJsonOuSchema)) {
            await new Promise(res => setTimeout(res, ehJsonOuSchema ? 500 : 3000));
            continue;
          }
          break;
        }
      }
      return null;
    };

    // FASE 1: Chave Principal / Free Tier (pula se já esgotou na Etapa 1 desta mesma requisição)
    if (!chaveFreeFalhouNestaRequisicao) {
      for (const nomeModelo of modelosCandidatos) {
        const resFree = await tentarNoCliente(genAI, nomeModelo, 'CHAVE FREE', 2);
        if (resFree) return resFree;
      }
      chaveFreeFalhouNestaRequisicao = true;
    } else {
      console.log(`⏭️ [ANALISADOR IA | ${rotuloEtapa}] Pulando CHAVE FREE (já falhou na etapa anterior) e usando CHAVE PAGA diretamente.`);
    }

    // FASE 2: Fallback para Chave Paga
    if (paidApiKey && paidApiKey !== apiKeyLimpa) {
      const { usarHydrogenPago } = obterConfigIaRuntime();
      // Na Etapa 2 (redação somente texto), prioriza flash rápido sem thinking pesado
      const modelosPagos = preferirModeloRapido
        ? (usarHydrogenPago ? ['gemini-3.8-flash', 'gemini-4-hydrogen'] : ['gemini-3.8-flash'])
        : (usarHydrogenPago ? ['gemini-4-hydrogen', 'gemini-3.8-flash'] : ['gemini-3.8-flash']);
      console.log(`💳 [ANALISADOR IA | ${rotuloEtapa}] Acionando fallback para CHAVE PAGA (fila: ${modelosPagos.join(' -> ')})...`);
      const genAIPaid = new GoogleGenerativeAI(paidApiKey);

      for (const nomeModeloPago of modelosPagos) {
        const resPago = await tentarNoCliente(genAIPaid, nomeModeloPago, 'CHAVE PAGA', 2);
        if (resPago) return resPago;
      }
    } else if (!paidApiKey) {
      console.warn(`⚠️ [ANALISADOR IA | ${rotuloEtapa}] Fallback pago NÃO acionado: GEMINI_API_KEY_PAID (ou GEMINI_PAID_API_KEY) não está definida no ambiente.`);
    } else {
      console.warn(`⚠️ [ANALISADOR IA | ${rotuloEtapa}] Fallback pago ignorado: GEMINI_API_KEY_PAID é idêntica à GEMINI_API_KEY principal.`);
    }

    throw ultimoErroEtapa;
  };

  const montarPartesImagens = (promptInicial) => {
    const partes = [promptInicial];
    caminhoImagens.forEach((p, idx) => {
      const ext = path.extname(p).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const obsImg = mapaObservacoesPorIndice.get(idx);
      const trechoObs = obsImg
        ? ` | Órgão informado: ${obsImg.orgao}${obsImg.sigla ? ` (${obsImg.sigla})` : ''} | OBSERVAÇÃO DO VETERINÁRIO: "${obsImg.observacao}"`
        : '';
      partes.push(`\n--- [IMAGEM ${idx} | Arquivo: ${path.basename(p)}${trechoObs}] ---\n`);
      partes.push(fileToGenerativePart(p, mime));
    });
    return partes;
  };

  const modoPipeline = obterModoPipelineUltrassom(opcoes);

  // =========================================================================
  // MODO LEGADO (ROLLBACK SEGURO VIA US_PIPELINE_MODO=legado)
  // =========================================================================
  if (modoPipeline === 'legado') {
    console.log('↩️ [ANALISADOR IA] Executando pipeline LEGADO (chamada única) por configuração US_PIPELINE_MODO=legado.');
    const blocoRegras = usarEstiloClonado
      ? construirPromptClonado(layout.writing_style_json, nomeClinica, identificacaoProfissional, opcoesOrgaos)
      : construirPromptPadraoVetaro(nomeClinica, identificacaoProfissional, opcoesOrgaos);

    const promptLegado = `${blocoRegras}${blocoObservacoesVet}

---

PASSO OBRIGATÓRIO DE RACIOCÍNIO CLÍNICO (SIGA ESTA ORDEM EXATA NO JSON):
1) PRIMEIRO preencha "classificacaoImagens" para CADA imagem de 0 a N-1: identifique "sigla" (ex: BEX, SED, RE, RD, BACO, EST, FIG, VB, DUO, JJ, CD, OE, OD, UTERO, TE, TD, PTT, AE, AD, PANC, LL), "orgao", todas as medidas dos calipers ("medidasLidas"), os "achadosVisuais" objetivos e "statusVisual" ("NORMAL", "SUSPEITO", "ALTERADO" ou "NAO_VISUALIZADO").
2) SOMENTE DEPOIS preencha "laudo", garantindo 100% de coerência: todo órgão com qualquer imagem "ALTERADO" ou "SUSPEITO" (ou medida fora da referência) DEVE descrever a alteração em "texto" (e preencher "diagDif" se o estilo usar), sendo PROIBIDO copiar frase de normalidade.

RETORNE EXCLUSIVAMENTE JSON VÁLIDO (sem markdown):
{
  "paciente": {
    "nome": "string",
    "especie": "Canina ou Felina",
    "raca": "string ou 'SRD'",
    "idade": "string ou 'Não informada'",
    "tutor": "string",
    "requisitante": "string",
    "sexo": "Macho ou Fêmea",
    "data": "DD/MM/AAAA"
  },
  "classificacaoImagens": [
    {
      "indice": 0,
      "sigla": "BEX",
      "orgao": "BEXIGA",
      "medidasLidas": ["1 D 0,34 cm"],
      "achadosVisuais": "achados objetivos da imagem (paredes, parênquima, conteúdo, sombra acústica, nódulos, contornos)",
      "statusVisual": "NORMAL | SUSPEITO | ALTERADO | NAO_VISUALIZADO"
    }
  ],
  "laudo": [
    {
      "orgao": "Nome do Órgão",
      "texto": "Descrição técnica fiel aos achados visuais observados nas imagens...",
      "diagDif": "DIAGNÓSTICOS DIFERENCIAIS EM CAIXA ALTA (ou vazio se normal ou se o médico não usar DIAG DIF.)"
    }
  ]
}
`;

    const { jsonParsed, resumoTokens } = await executarComFallbackChaves(
      montarPartesImagens(promptLegado),
      'LEGADO',
      caminhoImagens.length
    );

    if (resumoTokens) {
      jsonParsed.usoTokens = resumoTokens;
      console.log(
        `📊 [TOKENS LAUDO | LEGADO] Modelo: ${resumoTokens.modelo} (${resumoTokens.chave}) | Imagens: ${resumoTokens.imagensQtd} | Entrada: ${resumoTokens.promptTokens} | Saída: ${resumoTokens.outputTokens} | Total: ${resumoTokens.totalTokens} tokens | Custo est.: US$ ${resumoTokens.custoEstimadoUsd}`
      );
    }

    jsonParsed.paciente = sanitizarDadosPaciente(jsonParsed.paciente, nomeClinica);
    jsonParsed.laudo = reconciliarLaudoComOrdemOrgaos(
      jsonParsed.laudo,
      ordemOrgaos,
      frasesNormalidadeEfetivas
    );
    const {
      classificacaoEnriquecida: clsLegadoEnriq,
      alertasBiometricos: bioLegado
    } = validarBiometriaExame({
      classificacaoImagens: Array.isArray(jsonParsed.classificacaoImagens) ? jsonParsed.classificacaoImagens : [],
      paciente: jsonParsed.paciente
    });
    const { laudoAuditado: laudoLegadoAuditado, auditoriaCoerencia: audLegado } = auditarCoerenciaLaudo({
      laudo: jsonParsed.laudo,
      classificacaoImagens: clsLegadoEnriq,
      paciente: jsonParsed.paciente,
      alertasBiometricos: bioLegado
    });
    jsonParsed.laudo = laudoLegadoAuditado;
    jsonParsed.auditoriaCoerencia = audLegado;
    const mapaPrioridadesEfetivo = construirMapaPrioridades(ordemOrgaos);
    jsonParsed.caminhosOrdenados = ordenarImagensCanonicamente(
      caminhoImagens,
      jsonParsed.classificacaoImagens,
      jsonParsed.nomesArquivosOrdenados,
      mapaPrioridadesEfetivo
    );
    if (opcoes.caminhoAudio) {
      console.warn('⚠️ [MODO LEGADO] Áudio clínico auxiliar não é processado com USAR_PIPELINE_2_ETAPAS=false.');
      jsonParsed.metadadosAudio = {
        utilizado: false,
        transcricao: '',
        suspeitaClinica: '',
        observacoesGerais: '',
        qualidadeAudio: 'ERRO',
        aviso: 'Áudio clínico auxiliar disponível apenas no pipeline padrão de 2 etapas; laudo gerado apenas com as imagens.',
        origemPorOrgao: {},
        orgaosComConflito: []
      };
    }
    return jsonParsed;
  }

  // =========================================================================
  // MODO DEFAULT: PIPELINE EM 2 ETAPAS (VISÃO PURA + ÁUDIO PARALELO -> BACKEND -> REDAÇÃO)
  // =========================================================================
  const promptVisao = construirPromptAuditoriaVisual(blocoObservacoesVetEtapa1, caminhoImagens.length);
  const promessaVisao = executarComFallbackChaves(
    montarPartesImagens(promptVisao),
    'ETAPA 1 - VISÃO',
    caminhoImagens.length,
    {
      preferirModeloRapido: false,
      ativarThinkingVisao: true,
      validarSchema: (parsed) => {
        if (!parsed || typeof parsed !== 'object') return 'payload não é objeto';
        if (!Array.isArray(parsed.classificacaoImagens)) return 'classificacaoImagens ausente';
        if (caminhoImagens.length > 0 && parsed.classificacaoImagens.length === 0) {
          return 'classificacaoImagens vazio para exame com imagens';
        }
        return null;
      }
    }
  );

  const promessaAudio = opcoes.caminhoAudio
    ? extrairObservacoesDeAudio(opcoes.caminhoAudio, executarComFallbackChaves, {
        mimeAudio: opcoes.mimeAudio || ''
      })
    : Promise.resolve(null);

  const [resVisao, resAudio] = await Promise.all([promessaVisao, promessaAudio]);
  const { jsonParsed: resultadoEtapa1, resumoTokens: resumoTokensVisao } = resVisao;
  const resumoTokensAudio = resAudio?.resumoTokens || null;

  const classificacaoImagens = Array.isArray(resultadoEtapa1?.classificacaoImagens)
    ? resultadoEtapa1.classificacaoImagens
    : [];
  const pacienteVisao = resultadoEtapa1?.paciente || {};

  const {
    pacienteFundido: pacienteBruto,
    observacoesFundidas: observacoesComAudio,
    contextoClinicoAudio,
    metadadosAudio
  } = fundirAudioComAuditoriaVisual({
    classificacaoImagens,
    pacienteBruto: pacienteVisao,
    observacoesVeterinario,
    dadosAudio: resAudio?.sucesso ? resAudio.dadosAudio : null,
    avisoAudio: resAudio?.aviso || null
  });

  if (metadadosAudio?.utilizado) {
    console.log(
      `🎙️ [ETAPA 1B - ÁUDIO] Transcrição integrada (${Object.keys(metadadosAudio.origemPorOrgao || {}).length} órgão(s) citado(s), ${(metadadosAudio.orgaosComConflito || []).length} conflito(s) sinalizado(s)).`
    );
  }

  // Validador biométrico determinístico (0 tokens): promove NORMAL -> SUSPEITO se caliper extrapolar referência
  // Roda após fundirAudioComAuditoriaVisual para aproveitar eventual espécie preenchida pelo áudio
  const {
    classificacaoEnriquecida,
    alertasBiometricos,
    orgaosPromovidos
  } = validarBiometriaExame({
    classificacaoImagens,
    paciente: pacienteBruto
  });
  if (orgaosPromovidos.length > 0) {
    console.log(
      `📏 [BIOMETRIA LAUDO] Órgão(s) promovido(s) de NORMAL para SUSPEITO por extrapolação de caliper: ${orgaosPromovidos.join(', ')}`
    );
  }

  const classificacaoOrgaos = classificarOrgaosParaRedacao({
    classificacaoImagens: classificacaoEnriquecida,
    paciente: pacienteBruto,
    ordemOrgaos,
    estiloClinico: usarEstiloClonado ? layout.writing_style_json : null,
    frasesNormalidade: opcoesOrgaos.frasesNormalidade,
    observacoesVeterinario: observacoesComAudio
  });

  console.log(
    `🧩 [BACKEND LAUDO] Normais estáticos resolvidos no Backend: ${classificacaoOrgaos.orgaosResolvidosBackend.length} | Enviados para Etapa 2 (redação): ${classificacaoOrgaos.orgaosParaRedigir.length} | Alterados/Suspeitos: ${classificacaoOrgaos.resumoAlteracoesExame.length}`
  );

  let laudoEtapa2 = [];
  let resumoTokensRedacao = null;

  if (classificacaoOrgaos.orgaosParaRedigir.length > 0) {
    const promptRedacao = construirPromptRedacaoLaudo({
      paciente: pacienteBruto,
      orgaosParaRedigir: classificacaoOrgaos.orgaosParaRedigir,
      resumoAlteracoesExame: classificacaoOrgaos.resumoAlteracoesExame,
      nomeClinica,
      identificacaoProfissional,
      usarEstiloClonado,
      estiloClinico: usarEstiloClonado ? layout.writing_style_json : null,
      contextoClinicoAudio,
      preferenciasAprendidas
    });

    try {
      const resEtapa2 = await executarComFallbackChaves(
        [promptRedacao],
        'ETAPA 2 - REDAÇÃO',
        0,
        {
          preferirModeloRapido: true,
          validarSchema: (parsed) => {
            if (!parsed || !Array.isArray(parsed.laudo)) return 'array laudo ausente na Etapa 2';
            return null;
          }
        }
      );
      laudoEtapa2 = Array.isArray(resEtapa2?.jsonParsed?.laudo) ? resEtapa2.jsonParsed.laudo : [];
      resumoTokensRedacao = resEtapa2?.resumoTokens || null;
    } catch (errEtapa2) {
      console.warn(`⚠️ [ETAPA 2 - REDAÇÃO] Falhou após retries (${errEtapa2?.message || errEtapa2}). Acionando fallback determinístico com achados da Etapa 1.`);
      laudoEtapa2 = [];
    }
  }

  const laudoMesclado = mesclarLaudoComNormalidadeBackend(classificacaoOrgaos, laudoEtapa2);
  const resumoTokensTotal = somarResumosTokens(resumoTokensVisao, resumoTokensRedacao, resumoTokensAudio);

  const temTopicoLinfonodosEfetivo = (classificacaoOrgaos.ordemEfetiva || []).some(
    (o) => /^LINFONOD/.test(normalizarChaveOrgao(o))
  );
  const metadadosAudioFinal = enriquecerOrigemAudioParaOrdemEfetiva(
    metadadosAudio,
    classificacaoOrgaos.ordemEfetiva,
    { temTopicoLinfonodos: temTopicoLinfonodosEfetivo }
  );

  const pacienteSanitizado = sanitizarDadosPaciente(pacienteBruto, nomeClinica);
  const laudoReconciliado = reconciliarLaudoComOrdemOrgaos(
    laudoMesclado,
    classificacaoOrgaos.ordemEfetiva,
    frasesNormalidadeEfetivas
  );

  // Auditoria automática de coerência interna (0 tokens): sexo/castração, lateralidade RE×RD e cobertura da conclusão
  const { laudoAuditado, auditoriaCoerencia } = auditarCoerenciaLaudo({
    laudo: laudoReconciliado,
    classificacaoImagens: classificacaoEnriquecida,
    paciente: pacienteSanitizado,
    alertasBiometricos
  });
  if (auditoriaCoerencia.totalAlertas > 0 || auditoriaCoerencia.correcoesAutomaticas.length > 0) {
    console.log(
      `🛡️ [COERÊNCIA LAUDO] Score: ${auditoriaCoerencia.score}/100 | Alertas: ${auditoriaCoerencia.totalAlertas} | Auto-correções: ${auditoriaCoerencia.correcoesAutomaticas.length}`
    );
  }

  const jsonFinal = {
    paciente: pacienteSanitizado,
    classificacaoImagens: classificacaoEnriquecida,
    laudo: laudoAuditado,
    auditoriaCoerencia,
    ...(metadadosAudioFinal ? { metadadosAudio: metadadosAudioFinal } : {})
  };

  if (resumoTokensTotal) {
    jsonFinal.usoTokens = resumoTokensTotal;
    console.log(
      `📊 [TOKENS LAUDO | 2 ETAPAS] Modelo: ${resumoTokensTotal.modelo} (${resumoTokensTotal.chave}) | Imagens: ${resumoTokensTotal.imagensQtd} | Visão: ${resumoTokensVisao?.totalTokens || 0} + Redação: ${resumoTokensRedacao?.totalTokens || 0} | Total: ${resumoTokensTotal.totalTokens} tokens | Custo est.: US$ ${resumoTokensTotal.custoEstimadoUsd}`
    );
  }

  const mapaPrioridadesEfetivo = construirMapaPrioridades(ordemOrgaos);
  jsonFinal.caminhosOrdenados = ordenarImagensCanonicamente(
    caminhoImagens,
    jsonFinal.classificacaoImagens,
    resultadoEtapa1?.nomesArquivosOrdenados,
    mapaPrioridadesEfetivo
  );

  return jsonFinal;
}

const MAPA_ORDEM_CANONICA = {
  'BEX': 1, 'BEXIGA': 1, 'SED': 1, 'SEDIMENTO': 1, 'UROLITO': 1, 'CALC': 1, 'CALCULO': 1, 'URETER': 1,
  'RE': 2, 'RIM ESQUERDO': 2, 'RIME': 2, 'RIM E': 2, 'R.E': 2,
  'RD': 3, 'RIM DIREITO': 3, 'RIMD': 3, 'RIM D': 3, 'R.D': 3,
  'BACO': 4, 'BAÇO': 4, 'B': 4, 'ESPLEN': 4, 'ESPLENO': 4,
  'EST': 5, 'ESTOMAGO': 5, 'ESTÔMAGO': 5,
  'FIG': 6, 'FIGADO': 6, 'FÍGADO': 6, 'HEP': 6,
  'VB': 7, 'VESICULA BILIAR': 7, 'VESÍCULA BILIAR': 7, 'VESICULA': 7, 'VESÍCULA': 7,
  'DUO': 8, 'DUODENO': 8,
  'JJ': 9, 'JEJUNO': 9,
  'CD': 10, 'COLON': 10, 'CÓLON': 10, 'COLON DESCENDENTE': 10, 'CÓLON DESCENDENTE': 10,
  'OE': 11, 'OVARIO ESQUERDO': 11, 'OVÁRIO ESQUERDO': 11, 'TOP OE': 11,
  'OD': 12, 'OVARIO DIREITO': 12, 'OVÁRIO DIREITO': 12, 'TOP OD': 12,
  'UTERO': 13, 'ÚTERO': 13, 'CUE': 13, 'CUD': 13, 'CORPO UTERINO': 13,
  'TE': 14, 'TESTICULO ESQUERDO': 14, 'TESTÍCULO ESQUERDO': 14,
  'TD': 15, 'TESTICULO DIREITO': 15, 'TESTÍCULO DIREITO': 15,
  'PTT': 16, 'PROSTATA': 16, 'PRÓSTATA': 16, 'PROST': 16,
  'AE': 17, 'ADRENAL ESQUERDA': 17, 'ADRE': 17,
  'AD': 18, 'ADRENAL DIREITA': 18, 'ADRD': 18,
  'PANC': 19, 'PANCREAS': 19, 'PÂNCREAS': 19,
  'LL': 20, 'LIQUIDO LIVRE': 20, 'LÍQUIDO LIVRE': 20, 'CAVIDADE': 20
};

function normalizarTexto(texto) {
  return (texto || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

const GRUPOS_SIGLAS_CANONICOS = [
  { match: /BEXIGA|VESICA|VESICULA\s+URIN/i, chaves: ['BEX', 'BEXIGA', 'VESICULA URINARIA', 'VESÍCULA URINÁRIA', 'SED', 'SEDIMENTO', 'UROLITO', 'CALC', 'CALCULO', 'URETER'] },
  { match: /RIM\s*ESQUERDO|^RE$/i, chaves: ['RE', 'RIM ESQUERDO', 'RIME', 'RIM E', 'R.E'] },
  { match: /RIM\s*DIREITO|^RD$/i, chaves: ['RD', 'RIM DIREITO', 'RIMD', 'RIM D', 'R.D'] },
  { match: /^RINS$/i, chaves: ['RE', 'RIM ESQUERDO', 'RIME', 'RIM E', 'R.E', 'RD', 'RIM DIREITO', 'RIMD', 'RIM D', 'R.D'] },
  { match: /BACO|ESPLEN/i, chaves: ['BACO', 'BAÇO', 'B', 'ESPLEN', 'ESPLENO'] },
  { match: /ESTOMAGO|GASTR/i, chaves: ['EST', 'ESTOMAGO', 'ESTÔMAGO'] },
  { match: /FIGADO|HEPAT/i, chaves: ['FIG', 'FIGADO', 'FÍGADO', 'HEP'] },
  { match: /VESICULA\s+BILIAR|^VESICULA$|^VB$|BILIAR|COLEDOCO/i, chaves: ['VB', 'VESICULA BILIAR', 'VESÍCULA BILIAR', 'VESICULA', 'VESÍCULA', 'COLEDOCO', 'DUCTO COLEDOCO', 'VIAS BILIARES'] },
  { match: /ALCAS|INTESTIN|DUODENO|JEJUNO|COLON/i, chaves: ['DUO', 'DUODENO', 'JJ', 'JEJUNO', 'CD', 'COLON', 'CÓLON', 'COLON DESCENDENTE', 'CÓLON DESCENDENTE', 'ILEO', 'ÍLEO'] },
  { match: /OVARIO/i, chaves: ['OE', 'OVARIO ESQUERDO', 'OVÁRIO ESQUERDO', 'TOP OE', 'OD', 'OVARIO DIREITO', 'OVÁRIO DIREITO', 'TOP OD'] },
  { match: /UTERO/i, chaves: ['UTERO', 'ÚTERO', 'CUE', 'CUD', 'CORPO UTERINO'] },
  { match: /TESTICULO/i, chaves: ['TE', 'TESTICULO ESQUERDO', 'TESTÍCULO ESQUERDO', 'TD', 'TESTICULO DIREITO', 'TESTÍCULO DIREITO'] },
  { match: /PROSTATA/i, chaves: ['PTT', 'PROSTATA', 'PRÓSTATA', 'PROST'] },
  { match: /ADRENAL/i, chaves: ['AE', 'ADRENAL ESQUERDA', 'ADRE', 'AD', 'ADRENAL DIREITA', 'ADRD'] },
  { match: /PANCREAS/i, chaves: ['PANC', 'PANCREAS', 'PÂNCREAS'] },
  { match: /CAVIDADE|LIQUIDO\s*LIVRE|LINFONOD|MESENTER/i, chaves: ['LL', 'LIQUIDO LIVRE', 'LÍQUIDO LIVRE', 'CAVIDADE', 'CAVIDADE ABDOMINAL', 'LN', 'LINFONODO', 'LINFONODOS', 'MESENTERIO'] }
];

function construirMapaPrioridades(ordemOrgaos = []) {
  if (!Array.isArray(ordemOrgaos) || ordemOrgaos.length === 0) {
    return MAPA_ORDEM_CANONICA;
  }
  // Escala por 10 para manter sub-ordem estável (ex: DUO antes de JJ antes de CD; AE antes de AD)
  const novoMapa = {};
  for (const [chave, pBase] of Object.entries(MAPA_ORDEM_CANONICA)) {
    novoMapa[normalizarTexto(chave)] = 500 + pBase;
  }
  ordemOrgaos.forEach((org, idx) => {
    const basePrio = (idx + 1) * 10;
    const orgNorm = normalizarTexto(org);
    novoMapa[orgNorm] = basePrio;
    for (const grupo of GRUPOS_SIGLAS_CANONICOS) {
      if (grupo.match.test(orgNorm)) {
        grupo.chaves.forEach((ch, subIdx) => {
          const chNorm = normalizarTexto(ch);
          // Preserva prioridade mais cedo se um grupo cobrir dois tópicos (ex: UTERO / OVARIOS)
          const cand = basePrio + (subIdx * 0.1);
          if (novoMapa[chNorm] === undefined || novoMapa[chNorm] >= 500) {
            novoMapa[chNorm] = cand;
          }
        });
      }
    }
  });
  return novoMapa;
}

const SIGLAS_PATOLOGIA_GENERICAS = new Set(['UROLITO', 'CALC', 'CALCULO', 'SED', 'SEDIMENTO', 'NODULO', 'MASSA', 'CISTO']);

function calcularPrioridadeOrgao(item, mapa = MAPA_ORDEM_CANONICA) {
  if (item && typeof item.prioridade === 'number' && item.prioridade >= 1 && item.prioridade <= 20) {
    return item.prioridade;
  }
  const sigla = normalizarTexto(item ? item.sigla : '');
  const orgao = normalizarTexto(item ? item.orgao : '');
  const tokensSigla = sigla ? sigla.split(/[\s/,+-]+/).filter(Boolean) : [];
  const siglaEhPatologiaGenerica = Boolean(
    sigla && (SIGLAS_PATOLOGIA_GENERICAS.has(sigla) || SIGLAS_PATOLOGIA_GENERICAS.has(tokensSigla[0]))
  );

  // Para siglas de patologia associadas a um órgão específico (ex.: "UROLITO RD", "CALC VB"),
  // prioriza o órgão anatômico antes da patologia genérica (que tem fallback na bexiga)
  if (siglaEhPatologiaGenerica) {
    for (const tok of tokensSigla) {
      if (!SIGLAS_PATOLOGIA_GENERICAS.has(tok) && mapa[tok] !== undefined) {
        return mapa[tok];
      }
    }
    if (orgao && mapa[orgao] !== undefined) return mapa[orgao];
    for (const grupo of GRUPOS_SIGLAS_CANONICOS) {
      if (orgao && grupo.match.test(orgao)) {
        for (const ch of grupo.chaves) {
          const chNorm = normalizarTexto(ch);
          if (mapa[chNorm] !== undefined) return mapa[chNorm];
        }
      }
    }
  }

  // 1. Correspondência exata por sigla (ex: "RE", "EST", "B", "DUO", "AD")
  if (sigla && mapa[sigla] !== undefined) return mapa[sigla];
  // Sigla composta (ex: "B / R" ou "BACO / BEX") -> pega o primeiro token
  if (tokensSigla.length > 0 && mapa[tokensSigla[0]] !== undefined) {
    return mapa[tokensSigla[0]];
  }
  // 2. Correspondência exata por nome do órgão
  if (orgao && mapa[orgao] !== undefined) return mapa[orgao];
  // 3. Correspondência por grupo anatômico (sem jamais fazer includes de siglas curtas como "RE" em "ADRENAL")
  for (const grupo of GRUPOS_SIGLAS_CANONICOS) {
    if (orgao && grupo.match.test(orgao)) {
      for (const ch of grupo.chaves) {
        const chNorm = normalizarTexto(ch);
        if (mapa[chNorm] !== undefined) return mapa[chNorm];
      }
    }
  }
  return 999;
}

function ordenarImagensCanonicamente(caminhoImagens, classificacaoImagens, nomesArquivosOrdenados, mapaPrioridades = MAPA_ORDEM_CANONICA) {
  if (!Array.isArray(caminhoImagens) || caminhoImagens.length === 0) return [];

  const mapa = mapaPrioridades || MAPA_ORDEM_CANONICA;

  const itens = caminhoImagens.map((caminho, idx) => {
    const nomeBase = path.basename(caminho).toLowerCase();
    let classif = null;

    if (Array.isArray(classificacaoImagens)) {
      classif = classificacaoImagens.find(c => c.indice === idx) ||
                classificacaoImagens.find(c => c.nomeArquivo && c.nomeArquivo.toLowerCase() === nomeBase);
    }

    let prioridade = calcularPrioridadeOrgao(classif, mapa);

    if (prioridade === 999) {
      prioridade = calcularPrioridadeOrgao({ orgao: path.parse(nomeBase).name }, mapa);
    }

    if (prioridade === 999 && Array.isArray(nomesArquivosOrdenados)) {
      const pos = nomesArquivosOrdenados.findIndex(n => typeof n === 'string' && n.toLowerCase() === nomeBase);
      if (pos !== -1) {
        prioridade = 50 + pos;
      }
    }

    return { caminho, idx, prioridade, classif };
  });

  itens.sort((a, b) => {
    if (a.prioridade !== b.prioridade) {
      return a.prioridade - b.prioridade;
    }
    return a.idx - b.idx;
  });

  return itens.map(i => i.caminho);
}

/**
 * Garante que o array `laudo` gerado pela IA obedeça estritamente à divisão/unificação dos rins
 * e à ordem exata configurada pelo médico veterinário no perfil/layout.
 */
function reconciliarLaudoComOrdemOrgaos(laudoArray = [], ordemDesejada = [], frasesNormalidade = {}) {
  if (!Array.isArray(laudoArray) || laudoArray.length === 0) return [];
  if (!Array.isArray(ordemDesejada) || ordemDesejada.length === 0) return laudoArray;

  const itens = JSON.parse(JSON.stringify(laudoArray));
  const querRinsSeparados = ordemDesejada.some(o => /RIM\s+ESQUERDO/i.test(o)) && ordemDesejada.some(o => /RIM\s+DIREITO/i.test(o));
  const querRinsUnificados = ordemDesejada.some(o => /^RINS$/i.test(String(o).trim()));

  const idxRins = itens.findIndex(it => /^RINS$/i.test((it.orgao || '').trim()));
  const idxRE = itens.findIndex(it => /^(RIM\s+ESQUERDO|RE)$/i.test((it.orgao || '').trim()));
  const idxRD = itens.findIndex(it => /^(RIM\s+DIREITO|RD)$/i.test((it.orgao || '').trim()));

  // Caso 1: Usuário quer RINS SEPARADOS (RIM ESQUERDO e RIM DIREITO), mas a IA devolveu RINS unificado
  if (querRinsSeparados && idxRins !== -1 && (idxRE === -1 || idxRD === -1)) {
    const itemRins = itens[idxRins];
    const textoRins = itemRins.texto || '';

    // Extrai medidas de RE e RD do texto de RINS se presentes (ex: "RE: 4,13 cm; RD: 5,01 cm" ou "RE: 4.13 cm")
    const matchRE = textoRins.match(/RE:\s*([\d,.]+)\s*cm/i);
    const matchRD = textoRins.match(/RD:\s*([\d,.]+)\s*cm/i);
    const medidaRE = matchRE ? matchRE[1].replace('.', ',') : null;
    const medidaRD = matchRD ? matchRD[1].replace('.', ',') : null;

    // Remove referências a RE e RD unificados do texto base
    let textoBase = textoRins
      .replace(/\(RE:\s*[\d,.]+\s*cm[;,]\s*RD:\s*[\d,.]+\s*cm\)/gi, '')
      .replace(/\bLocalizados\b/gi, 'Localizado')
      .trim();

    const temAlteracaoRins = Boolean(
      (itemRins.diagDif && String(itemRins.diagDif).trim()) ||
      /(perda\s+da\s+diferencia|sinal\s+da\s+medular|depress[aã]o\s+cortical|infarto|fibrose|esclerose|atrofia|nefromegalia|hiperecogen|hipoecogen|heterog[eê]ne|lit[ií]ase|c[aá]lculo|hidronefrose|pielectasia|dilata[çc][aã]o|cisto|n[oó]dulo|massa|irregulares|aumentad|diminu[ií]d|alterad|nefropatia|mineraliza)/i.test(textoRins)
    );

    function adaptarTextoRim(base, medida, fraseCustom) {
      // NUNCA sobrescreve com frase de normalidade se a IA detectou alteração real!
      if (!temAlteracaoRins && fraseCustom) {
        let fc = fraseCustom;
        if (medida && /X[,.]XX\s*cm/i.test(fc)) {
          fc = fc.replace(/X[,.]XX\s*cm/i, `${medida} cm`);
        }
        return fc;
      }
      if (!base) {
        return medida
          ? `Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas, medindo aproximadamente ${medida} cm. Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litiase ou hidronefrose.`
          : 'Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas. Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litiase ou hidronefrose.';
      }
      let t = base;
      if (medida) {
        if (/medindo\s+aproximadamente\s*[\d,.]*\s*cm/i.test(t)) {
          t = t.replace(/medindo\s+aproximadamente\s*[\d,.]*\s*cm/i, `medindo aproximadamente ${medida} cm`);
        } else if (/dimensões\s+preservadas/i.test(t)) {
          t = t.replace(/(dimensões\s+preservadas)/i, `$1, medindo aproximadamente ${medida} cm`);
        } else if (!t.includes(medida)) {
          t = `${t} (medindo aproximadamente ${medida} cm)`;
        }
      }
      return t;
    }

    const frasePadraoRE = adaptarTextoRim(textoBase, medidaRE, frasesNormalidade['RIM ESQUERDO']);
    const frasePadraoRD = adaptarTextoRim(textoBase, medidaRD, frasesNormalidade['RIM DIREITO']);

    const itemRE = {
      orgao: 'RIM ESQUERDO',
      texto: frasePadraoRE,
      diagDif: itemRins.diagDif || ''
    };
    const itemRD = {
      orgao: 'RIM DIREITO',
      texto: frasePadraoRD,
      diagDif: itemRins.diagDif || ''
    };

    itens.splice(idxRins, 1, itemRE, itemRD);
  }

  // Caso 2: Usuário quer RINS UNIFICADO, mas a IA devolveu RIM ESQUERDO e RIM DIREITO separados
  if (querRinsUnificados && idxRins === -1 && idxRE !== -1 && idxRD !== -1) {
    const itemRE = itens[idxRE];
    const itemRD = itens[idxRD];
    const matchRE = (itemRE.texto || '').match(/([\d,.]+)\s*cm/);
    const matchRD = (itemRD.texto || '').match(/([\d,.]+)\s*cm/);
    const reStr = matchRE ? matchRE[1].replace('.', ',') : 'X,XX';
    const rdStr = matchRD ? matchRD[1].replace('.', ',') : 'X,XX';

    const diagCombinado = [...new Set([itemRE.diagDif, itemRD.diagDif].filter(Boolean))].join(', ');
    const regexAltRim = /(perda\s+da\s+diferencia|sinal\s+da\s+medular|depress[aã]o\s+cortical|infarto|fibrose|esclerose|atrofia|nefromegalia|hiperecogen|hipoecogen|heterog[eê]ne|lit[ií]ase|c[aá]lculo|hidronefrose|pielectasia|dilata[çc][aã]o|cisto|n[oó]dulo|massa|irregulares|aumentad|diminu[ií]d|alterad|nefropatia|mineraliza)/i;
    const houveAlteracao = Boolean(
      diagCombinado ||
      regexAltRim.test(itemRE.texto || '') ||
      regexAltRim.test(itemRD.texto || '')
    );
    // Se houve qualquer alteração em RE ou RD, preserva integralmente as descrições da IA
    const textoUnificado = houveAlteracao
      ? `Rim esquerdo: ${itemRE.texto || ''}
Rim direito: ${itemRD.texto || ''}`.trim()
      : `Localizados em topografia habitual, com contornos regulares, superfície lisa e dimensões preservadas (RE: ${reStr} cm; RD: ${rdStr} cm). Parênquima com ecogenicidade cortical e ecotextura homogênea. Observa-se diferenciação córticomedular. Não há evidências de litíase ou hidronefrose.`;
    const itemRinsUnificado = {
      orgao: 'RINS',
      texto: textoUnificado,
      diagDif: diagCombinado
    };

    const menorIdx = Math.min(idxRE, idxRD);
    const maiorIdx = Math.max(idxRE, idxRD);
    itens.splice(maiorIdx, 1);
    itens.splice(menorIdx, 1, itemRinsUnificado);
  }

  // Ordenação final canônica: Reordena os tópicos estritamente pela sequência de ordemDesejada (insensível a acentos)
  const mapaOrdem = new Map();
  ordemDesejada.forEach((org, pos) => {
    mapaOrdem.set(normalizarChaveOrgao(org), pos);
  });

  itens.sort((a, b) => {
    const chA = normalizarChaveOrgao(a.orgao);
    const chB = normalizarChaveOrgao(b.orgao);
    const posA = mapaOrdem.has(chA) ? mapaOrdem.get(chA) : 999;
    const posB = mapaOrdem.has(chB) ? mapaOrdem.get(chB) : 999;
    return posA - posB;
  });

  return itens;
}


const ORGAOS_TRIAGEM_CANONICOS = [
  'Fígado',
  'Vesícula Biliar',
  'Baço',
  'Rim Esquerdo',
  'Rim Direito',
  'Bexiga',
  'Estômago',
  'Alças Intestinais',
  'Adrenal Esquerda',
  'Adrenal Direita',
  'Pâncreas',
  'Próstata / Útero',
  'Sem identificação'
];

function inferirTriagemPorNomeArquivo(nomeArquivo = '', idx = 0) {
  const upper = String(nomeArquivo || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ');

  let orgao = 'Sem identificação';
  let sigla = 'IMG';
  if (/\b(FIG|FIGADO|LIVER)\b|FIG/.test(upper)) { orgao = 'Fígado'; sigla = 'FIG'; }
  else if (/\b(VB|VESICULA)\b|VES_BIL/.test(upper)) { orgao = 'Vesícula Biliar'; sigla = 'VB'; }
  else if (/\b(BACO|SPLEEN)\b|BAC/.test(upper)) { orgao = 'Baço'; sigla = 'BACO'; }
  else if (/\b(RE|RIM_E|RIM_ESQ)\b/.test(upper)) { orgao = 'Rim Esquerdo'; sigla = 'RE'; }
  else if (/\b(RD|RIM_D|RIM_DIR)\b/.test(upper)) { orgao = 'Rim Direito'; sigla = 'RD'; }
  else if (/\b(BEX|BEXIGA|URIN)\b/.test(upper)) { orgao = 'Bexiga'; sigla = 'BEX'; }
  else if (/\b(EST|ESTOMAGO)\b/.test(upper)) { orgao = 'Estômago'; sigla = 'EST'; }
  else if (/\b(DUO|JJ|CD|INTEST|ALCA)\b/.test(upper)) { orgao = 'Alças Intestinais'; sigla = 'DUO'; }
  else if (/\b(AE|ADR_E|ADRENAL_E)\b/.test(upper)) { orgao = 'Adrenal Esquerda'; sigla = 'AE'; }
  else if (/\b(AD|ADR_D|ADRENAL_D)\b/.test(upper)) { orgao = 'Adrenal Direita'; sigla = 'AD'; }
  else if (/\b(PANC|PANCREAS)\b/.test(upper)) { orgao = 'Pâncreas'; sigla = 'PANC'; }
  else if (/\b(PROST|UTERO|OE|OD|TE|TD|PTT)\b/.test(upper)) { orgao = 'Próstata / Útero'; sigla = 'PROST'; }

  let qualidade = 'ok';
  if (/BORR|BLUR|RUIM|ARTEF/.test(upper)) qualidade = 'borrada';
  else if (/DUP|REP|COPIA/.test(upper)) qualidade = 'duplicada';

  return {
    index: idx,
    sigla,
    orgao,
    qualidade,
    medida: ''
  };
}

function normalizarOrgaoTriagem(valor = '', sigla = '') {
  const txt = String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  const s = String(sigla || '').toUpperCase().trim();

  if (s === 'FIG' || txt.includes('FIGAD')) return 'Fígado';
  if (s === 'VB' || txt.includes('BILIAR') || (txt.includes('VESICULA') && !txt.includes('URIN'))) return 'Vesícula Biliar';
  if (s === 'BACO' || txt.includes('BACO')) return 'Baço';
  if (s === 'RE' || (txt.includes('RIM') && txt.includes('ESQ'))) return 'Rim Esquerdo';
  if (s === 'RD' || (txt.includes('RIM') && txt.includes('DIR'))) return 'Rim Direito';
  if (s === 'BEX' || s === 'SED' || txt.includes('BEXIG') || txt.includes('URINAR')) return 'Bexiga';
  if (s === 'EST' || txt.includes('ESTOMAG')) return 'Estômago';
  if (['DUO', 'JJ', 'CD', 'ILEO'].includes(s) || txt.includes('INTEST') || txt.includes('DUODEN') || txt.includes('JEJUN') || txt.includes('COLON') || txt.includes('ALCA')) return 'Alças Intestinais';
  if (s === 'AE' || (txt.includes('ADRENAL') && txt.includes('ESQ'))) return 'Adrenal Esquerda';
  if (s === 'AD' || (txt.includes('ADRENAL') && txt.includes('DIR'))) return 'Adrenal Direita';
  if (s === 'PANC' || txt.includes('PANCREA')) return 'Pâncreas';
  if (['PROST', 'UTERO', 'OE', 'OD', 'TE', 'TD', 'PTT'].includes(s) || txt.includes('PROSTAT') || txt.includes('UTER') || txt.includes('OVAR') || txt.includes('TESTIC')) return 'Próstata / Útero';

  const exato = ORGAOS_TRIAGEM_CANONICOS.find(
    (item) => item.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase() === txt
  );
  return exato || 'Sem identificação';
}

/**
 * Triagem leve de miniaturas (384x384 px) para a tela de Pré-Seleção de Imagens.
 * Usa gemini-2.5-flash-lite (sem thinking) para classificar órgão, sigla, medida visível e qualidade
 * com custo mínimo (~258 tokens/miniatura), registrando log detalhado de tokens gastos.
 */
async function triarImagensUltrassom(caminhosArquivos = [], opcoes = {}) {
  const lista = Array.isArray(caminhosArquivos) ? caminhosArquivos : [];
  const nomesOriginais = Array.isArray(opcoes.nomesOriginais) ? opcoes.nomesOriginais : [];

  if (lista.length === 0) {
    return {
      itens: [],
      tokens: {
        modelo: 'nenhum',
        chave: 'vazio',
        imagensQtd: 0,
        promptTokens: 0,
        candidatesTokens: 0,
        thoughtsTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        custoEstimadoUsd: 0
      },
      modoSimulacao: false,
      fallback: false
    };
  }

  // Respeita a trava dupla fail-closed do modo simulação local (0 tokens)
  if (deveUsarMockLocal(opcoes.req || null)) {
    const itensMock = lista.map((caminho, idx) =>
      inferirTriagemPorNomeArquivo(nomesOriginais[idx] || path.basename(caminho), idx)
    );
    const tokensMock = {
      modelo: 'mock-local',
      chave: 'local-0-tokens',
      imagensQtd: lista.length,
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      custoEstimadoUsd: 0
    };
    console.log(
      `🧪 [TOKENS TRIAGEM] Modo simulação local ativo (0 tokens) | Imagens: ${lista.length}`
    );
    return { itens: itensMock, tokens: tokensMock, modoSimulacao: true, fallback: false };
  }

  const chavePrincipal = String(process.env.GEMINI_API_KEY || '').trim();
  const chavePaga = String(
    process.env.GEMINI_API_KEY_PAID ||
    process.env.GEMINI_PAID_API_KEY ||
    process.env.GEMINI_API_KEY_PAGA ||
    ''
  ).trim();
  const chavesDisponiveis = [];
  if (chavePrincipal) chavesDisponiveis.push({ key: chavePrincipal, rotulo: 'CHAVE FREE' });
  if (chavePaga && chavePaga !== chavePrincipal) chavesDisponiveis.push({ key: chavePaga, rotulo: 'CHAVE PAGA' });

  const modelosTriagem = Array.from(
    new Set([
      String(process.env.GEMINI_TRIAGE_MODEL || 'gemini-3.5-flash-lite').trim(),
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash'
    ].filter(Boolean))
  );

  const promptTriagem = `Você é um classificador rápido de capturas de ultrassonografia abdominal veterinária (Mindray e similares).
Recebeu ${lista.length} imagens numeradas de 0 a ${lista.length - 1}.
Para CADA imagem, identifique:
- "index": número de 0 a ${lista.length - 1}
- "sigla": sigla visível na tela (ex: FIG, VB, BACO, RE, RD, BEX, EST, DUO, AE, AD, PANC, PROST) ou "" se não houver
- "orgao": escolha EXATAMENTE uma opção desta lista: ${ORGAOS_TRIAGEM_CANONICOS.join(', ')}
- "qualidade": "ok", "borrada" (artefato/sem foco/sombra que impede leitura) ou "duplicada" (praticamente idêntica a outra imagem já listada do mesmo órgão)
- "medida": medida principal dos calipers se legível (ex: "4.82 cm") ou ""

Responda EXCLUSIVAMENTE em JSON válido neste formato:
{"imagens":[{"index":0,"sigla":"FIG","orgao":"Fígado","qualidade":"ok","medida":""}]}`;

  const partesMultimodais = [{ text: promptTriagem }];
  lista.forEach((caminho, idx) => {
    const ext = path.extname(caminho).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    partesMultimodais.push({ text: `Imagem ${idx}:` });
    partesMultimodais.push(fileToGenerativePart(caminho, mime));
  });

  for (const { key, rotulo } of chavesDisponiveis) {
    const client = new GoogleGenerativeAI(key);
    for (const modeloTriagem of modelosTriagem) {
      try {
        console.log(`🤖 [TRIAGEM - ${rotulo}] Classificando ${lista.length} miniatura(s) com ${modeloTriagem}...`);
        const genConfigEconomico = {
          responseMimeType: 'application/json',
          mediaResolution: 'MEDIA_RESOLUTION_LOW',
          thinkingConfig: { thinkingLevel: 'MINIMAL' }
        };
        let result;
        try {
          const modelEco = client.getGenerativeModel({
            model: modeloTriagem,
            generationConfig: genConfigEconomico
          });
          result = await modelEco.generateContent(partesMultimodais);
        } catch (errCfg) {
          if (/400|invalid|unknown|mediaResolution|thinkingConfig|temperature/i.test(String(errCfg?.message || ''))) {
            const modelBase = client.getGenerativeModel({
              model: modeloTriagem,
              generationConfig: { responseMimeType: 'application/json' }
            });
            result = await modelBase.generateContent(partesMultimodais);
          } else {
            throw errCfg;
          }
        }
        const texto = result?.response?.text?.() || '';
        const resumoTokens = calcularResumoTokens(
          result?.response?.usageMetadata,
          modeloTriagem,
          rotulo,
          lista.length
        );

      if (resumoTokens) {
        console.log(
          `📊 [TOKENS TRIAGEM] Modelo: ${resumoTokens.modelo} (${resumoTokens.chave}) | Imagens: ${resumoTokens.imagensQtd} | Entrada: ${resumoTokens.promptTokens} | Saída: ${resumoTokens.outputTokens}${resumoTokens.thoughtsTokens ? ` (thinking: ${resumoTokens.thoughtsTokens})` : ''} | Total: ${resumoTokens.totalTokens} tokens | Custo est.: US$ ${resumoTokens.custoEstimadoUsd}`
        );
      }

      const limpo = texto.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(limpo);
      const arr = Array.isArray(parsed?.imagens) ? parsed.imagens : Array.isArray(parsed) ? parsed : [];

      const mapaPorIndice = new Map();
      arr.forEach((item, pos) => {
        const idx = Number.isInteger(item?.index) ? item.index : pos;
        if (idx >= 0 && idx < lista.length) {
          const sigla = String(item?.sigla || '').trim().slice(0, 16);
          const orgao = normalizarOrgaoTriagem(item?.orgao, sigla);
          const qRaw = String(item?.qualidade || 'ok').toLowerCase().trim();
          const qualidade = qRaw === 'borrada' || qRaw === 'duplicada' ? qRaw : 'ok';
          const medida = String(item?.medida || '').trim().slice(0, 32);
          mapaPorIndice.set(idx, { index: idx, sigla, orgao, qualidade, medida });
        }
      });

      const itens = lista.map((caminho, idx) =>
        mapaPorIndice.get(idx) || inferirTriagemPorNomeArquivo(nomesOriginais[idx] || path.basename(caminho), idx)
      );

        return {
          itens,
          tokens: resumoTokens,
          modoSimulacao: false,
          fallback: false
        };
      } catch (err) {
        console.warn(`⚠️ [TRIAGEM IA] Falha na ${rotulo} (${modeloTriagem}): ${err.message}`);
      }
    }
  }

  // Fallback seguro: nunca trava o fluxo do veterinário se a triagem falhar
  const itensFallback = lista.map((caminho, idx) =>
    inferirTriagemPorNomeArquivo(nomesOriginais[idx] || path.basename(caminho), idx)
  );
  console.log(`⚠️ [TOKENS TRIAGEM] Fallback local aplicado (0 tokens) | Imagens: ${lista.length}`);
  return {
    itens: itensFallback,
    tokens: {
      modelo: 'fallback-local',
      chave: 'sem-ia',
      imagensQtd: lista.length,
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      custoEstimadoUsd: 0
    },
    modoSimulacao: false,
    fallback: true
  };
}

/**
 * Normaliza e sanitiza as observações clínicas por imagem enviadas pela tela de pré-seleção.
 */
function normalizarObservacoesImagens(observacoesRaw, totalImagens = 25) {
  if (!Array.isArray(observacoesRaw) || observacoesRaw.length === 0) return [];
  const maxIdx = Math.max(0, Number(totalImagens) || 0);
  const porIndice = new Map();

  for (const item of observacoesRaw) {
    if (!item || typeof item !== 'object') continue;
    const idx = Number(item.index);
    if (!Number.isInteger(idx) || idx < 0 || (maxIdx > 0 && idx >= maxIdx)) continue;
    const observacao = String(item.observacao || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 500);
    if (!observacao) continue;
    const orgao = String(item.orgao || 'Sem identificação').trim().slice(0, 60) || 'Sem identificação';
    const sigla = String(item.sigla || '').trim().slice(0, 16);
    porIndice.set(idx, { index: idx, orgao, sigla, observacao });
  }

  return Array.from(porIndice.values()).sort((a, b) => a.index - b.index);
}

/**
 * Constrói o bloco de prioridade máxima para o prompt quando o veterinário examinador
 * registrou observações clínicas em uma ou mais capturas.
 */
function construirBlocoObservacoesVeterinario(observacoesNormalizadas = [], opcoes = {}) {
  if (!Array.isArray(observacoesNormalizadas) || observacoesNormalizadas.length === 0) {
    return '';
  }
  const somenteAuditoriaVisual = Boolean(opcoes?.somenteAuditoriaVisual);
  const linhas = observacoesNormalizadas.map(
    (o) => `- Imagem #${o.index} (${o.orgao}${o.sigla ? ` / ${o.sigla}` : ''}): "${o.observacao}"`
  );
  if (somenteAuditoriaVisual) {
    return `

---

OBSERVAÇÕES CLÍNICAS DO VETERINÁRIO EXAMINADOR (PRIORIDADE MÁXIMA):
O médico veterinário que realizou o exame dinâmico em tempo real registrou as observações abaixo sobre capturas específicas.
Regras obrigatórias para estas observações:
1) Em "classificacaoImagens", incorpore o achado apontado em "achadosVisuais" da imagem correspondente e marque "statusVisual": "ALTERADO" sempre que a observação descrever alteração, irregularidade, espessamento, lesão, sedimento, litíase, dilatação ou suspeita clínica.
2) É ESTRITAMENTE PROIBIDO ignorar uma observação do veterinário examinador ou descartá-la como normal.
${linhas.join('\n')}`;
  }
  return `

---

OBSERVAÇÕES CLÍNICAS DO VETERINÁRIO EXAMINADOR (PRIORIDADE MÁXIMA):
O médico veterinário que realizou o exame dinâmico em tempo real registrou as observações abaixo sobre capturas específicas.
Regras obrigatórias para estas observações:
1) Em "classificacaoImagens", incorpore o achado apontado em "achadosVisuais" da imagem correspondente e marque "statusVisual": "ALTERADO" sempre que a observação descrever alteração, irregularidade, espessamento, lesão, sedimento, litíase, dilatação ou suspeita clínica.
2) Na seção correspondente do array "laudo", redija o achado em terminologia técnica ultrassonográfica formal integrando-o com as demais características observadas na imagem (e preencha "diagDif" quando clinicamente pertinente e compatível com o estilo).
3) É ESTRITAMENTE PROIBIDO ignorar uma observação do veterinário examinador ou substituí-la por frase de normalidade.
${linhas.join('\n')}`;
}

module.exports = {
  analisarExameComIA,
  triarImagensUltrassom,
  normalizarObservacoesImagens,
  construirBlocoObservacoesVeterinario,
  calcularResumoTokens,
  ORGAOS_TRIAGEM_CANONICOS,
  obterConfigIaRuntime,
  salvarConfigIaRuntime,
  isAmbienteLocalSeguro,
  deveUsarMockLocal,
  gerarAnaliseUltrassomMock,
  construirPromptClonado,
  construirPromptPadraoVetaro,
  obterGuiaSemiologiaUltrassom,
  obterModoPipelineUltrassom,
  construirPromptAuditoriaVisual,
  classificarOrgaosParaRedacao,
  construirPromptRedacaoLaudo,
  mesclarLaudoComNormalidadeBackend,
  imagemPertenceAoOrgao,
  detectarRegressaoParaNormalidade,
  ehFraseExclusaoOuNaoVisualizacao,
  sanitizarTextoRedacaoLaudo,
  garantirMedidasNoTextoNormal,
  formatarNomeProprioSeCaixaAlta,
  somarResumosTokens,
  construirPromptExtracaoAudio,
  extrairObservacoesDeAudio,
  fundirAudioComAuditoriaVisual,
  enriquecerOrigemAudioParaOrdemEfetiva,
  obterMimeTypeAudio,
  validarBiometriaExame,
  auditarCoerenciaLaudo,
  ORDEM_ORGAOS_PADRAO_VETARO,
  FRASES_NORMALIDADE_PADRAO_VETARO,
  ordenarImagensCanonicamente,
  construirMapaPrioridades,
  sanitizarDadosPaciente,
  reconciliarLaudoComOrdemOrgaos,
  MAPA_ORDEM_CANONICA
};
