/**
 * Validador Biométrico Determinístico de Ultrassonografia Veterinária (0 tokens).
 *
 * Cruza espécie (canina/felina) + órgão/sigla + medidas reais lidas dos calipers
 * contra referências semiológicas conservadoras (com margem anti-falso-positivo)
 * para promover órgãos limítrofes/alterados de NORMAL -> SUSPEITO antes da Etapa 2.
 */

function normalizarTextoBio(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function identificarEspecieCanonico(especie = '') {
  const norm = normalizarTextoBio(especie);
  if (/FELIN|GATO|GATA/.test(norm)) return 'felina';
  return 'canina';
}

function converterParaCm(num, unidade) {
  const u = String(unidade || 'cm').toLowerCase();
  return u === 'mm' ? Number((num / 10).toFixed(3)) : Number(num.toFixed(3));
}

/**
 * Extrai valores numéricos lineares em centímetros (cm) de strings de caliper como:
 * "1 D 0,34 cm", "0.42cm", "4,8 mm", "Dist 4.85 cm", "0,42 x 1,15 cm".
 * Ignora unidades de área/volume (cm², cm2, cm³, mm², ml).
 */
function extrairValoresNumericosCm(medidasLidas = []) {
  if (!Array.isArray(medidasLidas)) return [];
  const valores = [];

  for (const item of medidasLidas) {
    const str = String(item || '').trim();
    if (!str) continue;

    // 1. Primeiro extrai padrões compostos com multiplicador e unidade no final (ex.: "0,42 x 1,15 cm" ou "4,2 x 11,5 mm")
    const regexComposto = /(\d+(?:[.,]\d+)?(?:\s*[x×]\s*\d+(?:[.,]\d+)?)+)\s*(mm|cm)(?![a-zA-Z²³23])/gi;
    let achouComUnidade = false;
    let restante = str;

    for (const match of str.matchAll(regexComposto)) {
      achouComUnidade = true;
      const unidade = match[2];
      const partes = match[1].split(/\s*[x×]\s*/);
      for (const parte of partes) {
        const num = parseFloat(parte.replace(',', '.'));
        if (Number.isFinite(num) && num > 0) {
          valores.push({ cm: converterParaCm(num, unidade), textoOriginal: str });
        }
      }
      restante = restante.replace(match[0], ' ');
    }

    // 2. Extrai medidas lineares individuais com unidade explícita (ignorando cm², cm2, cm³, mm², ml)
    const regexUnitario = /(\d+(?:[.,]\d+)?)\s*(mm|cm)(?![a-zA-Z²³23])/gi;
    for (const match of restante.matchAll(regexUnitario)) {
      achouComUnidade = true;
      const num = parseFloat(match[1].replace(',', '.'));
      if (Number.isFinite(num) && num > 0) {
        valores.push({ cm: converterParaCm(num, match[2]), textoOriginal: str });
      }
    }

    // Se a string tinha explicitamente unidade de área/volume (cm², cm2, cm³, mm², ml), não aplica fallback numérico
    const temUnidadeAreaOuVolume = /(?:cm|mm)\s*[²³23](?![a-zA-Z0-9])|\b(?:ml)\b/i.test(str);

    // 3. Fallback para strings numéricas decimais sem unidade explícita (ex.: "0,34") assumindo cm se <= 25
    if (!achouComUnidade && !temUnidadeAreaOuVolume) {
      const mSimples = str.match(/(?:^|\s)(\d+[.,]\d+)(?:\s|$)/);
      if (mSimples) {
        const num = parseFloat(mSimples[1].replace(',', '.'));
        if (Number.isFinite(num) && num > 0 && num <= 25) {
          valores.push({ cm: Number(num.toFixed(3)), textoOriginal: str });
        }
      }
    }
  }
  return valores;
}

/**
 * Limites superiores conservadores (em cm) com margem anti-falso-positivo
 * e faixa máxima de sanidade (maxValidoCm) para não confundir diâmetro luminal/cálculo
 * com espessura parietal.
 */
const REFERENCIAS_BIOMETRICAS = {
  BEXIGA_PAREDE: {
    rotulo: 'Parede vesical',
    canina: { maxCm: 0.28, maxValidoCm: 1.4 },
    felina: { maxCm: 0.18, maxValidoCm: 1.0 }
  },
  VESICULA_BILIAR_PAREDE: {
    rotulo: 'Parede da vesícula biliar',
    canina: { maxCm: 0.17, maxValidoCm: 0.7 },
    felina: { maxCm: 0.12, maxValidoCm: 0.5 }
  },
  ESTOMAGO_PAREDE: {
    rotulo: 'Parede gástrica',
    canina: { maxCm: 0.55, maxValidoCm: 2.0 },
    felina: { maxCm: 0.43, maxValidoCm: 1.5 }
  },
  DUODENO_PAREDE: {
    rotulo: 'Parede duodenal',
    canina: { maxCm: 0.62, maxValidoCm: 1.8 },
    felina: { maxCm: 0.33, maxValidoCm: 1.2 }
  },
  JEJUNO_PAREDE: {
    rotulo: 'Parede jejunal',
    canina: { maxCm: 0.44, maxValidoCm: 1.5 },
    felina: { maxCm: 0.31, maxValidoCm: 1.2 }
  },
  COLON_PAREDE: {
    rotulo: 'Parede colônica',
    canina: { maxCm: 0.28, maxValidoCm: 1.2 },
    felina: { maxCm: 0.20, maxValidoCm: 1.0 }
  },
  ADRENAL_ESPESSURA: {
    rotulo: 'Espessura adrenal',
    canina: { maxCm: 0.75, maxValidoCm: 1.8, corteComprimentoUnicoCm: 1.0 },
    felina: { maxCm: 0.50, maxValidoCm: 1.4, corteComprimentoUnicoCm: 0.75 }
  },
  ASSIMETRIA_RENAL: {
    canina: { diffMaxCm: 1.0 },
    felina: { diffMaxCm: 0.5 }
  }
};

function pareceMedidaNaoParietal(cls = {}) {
  const sigla = normalizarTextoBio(cls.sigla || '');
  const desc = normalizarTextoBio(`${cls.contornosParedes || ''} ${cls.achadosVisuais || ''}`);

  // Se a própria sigla indica lesão/estrutura focal em vez de parede
  if (/\b(CALC|CALCULO|UROLIT|UROLITO|NODUL|NODULO|MASSA|POLIP|POLIPO|COLEDOC|COLEDOCO|CISTO|CE|CORPO ESTRANHO)\b/.test(sigla)) {
    return true;
  }

  // Se a descrição cita cálculo/nódulo/massa/pólipo/colédoco/corpo estranho SEM mencionar parede/camada/espessura parietal
  const mencionaEstruturaFocal = /\b(CALCUL|UROLIT|COLELIT|NODUL|MASSA|POLIP|COLEDOC|CORPO ESTRANHO|COAGUL|LAMA BILIAR|SEDIMENT)/.test(desc);
  const mencionaParede = /\b(PAREDE|PARIETAL|ESPESSAD|ESPESSURA|MUCOSA|MUSCULAR|ESTRATIFICAC)/.test(desc);
  if (mencionaEstruturaFocal && !mencionaParede) {
    return true;
  }

  return false;
}

function resolverRegraParietalOuAdrenal(cls = {}) {
  const orgao = normalizarTextoBio(cls.orgao || '');
  const sigla = normalizarTextoBio(cls.sigla || '');
  const comb = `${sigla} ${orgao}`.trim();

  if (/\b(AE|AD|ADRE|ADRD|ADRENAL|GLANDULA ADRENAL|GLANDULAS ADRENAIS)\b/.test(comb)) {
    return { chave: 'ADRENAL_ESPESSURA', ...REFERENCIAS_BIOMETRICAS.ADRENAL_ESPESSURA, usarMenorEixo: true };
  }

  // Para regras parietais, ignora se o caliper estiver claramente medindo cálculo, nódulo, massa ou colédoco
  if (pareceMedidaNaoParietal(cls)) {
    return null;
  }

  if (/\b(BEX|BEXIGA|VESICULA URINARIA)\b/.test(comb) && !/BILIAR/.test(comb)) {
    // Guarda anti-falso-positivo: bexiga pouco repleta ou vazia tem parede fisiologicamente mais espessa
    const desc = normalizarTextoBio(`${cls.contornosParedes || ''} ${cls.achadosVisuais || ''}`);
    if (/(POUCA REPLE|POUCO REPLET|DISCRETA REPLE|VAZIA|PREGUEAD|REPLECAO REDUZIDA)/.test(desc)) {
      return null;
    }
    return { chave: 'BEXIGA_PAREDE', ...REFERENCIAS_BIOMETRICAS.BEXIGA_PAREDE };
  }
  if (/\b(VB|VESICULA BILIAR)\b/.test(comb)) {
    return { chave: 'VESICULA_BILIAR_PAREDE', ...REFERENCIAS_BIOMETRICAS.VESICULA_BILIAR_PAREDE };
  }
  if (/\b(EST|ESTOMAGO)\b/.test(comb)) {
    return { chave: 'ESTOMAGO_PAREDE', ...REFERENCIAS_BIOMETRICAS.ESTOMAGO_PAREDE };
  }
  if (/\b(DUO|DUODENO)\b/.test(comb)) {
    return { chave: 'DUODENO_PAREDE', ...REFERENCIAS_BIOMETRICAS.DUODENO_PAREDE };
  }
  if (/\b(JJ|JEJUNO)\b/.test(comb)) {
    return { chave: 'JEJUNO_PAREDE', ...REFERENCIAS_BIOMETRICAS.JEJUNO_PAREDE };
  }
  if (/\b(CD|COLON)\b/.test(comb)) {
    return { chave: 'COLON_PAREDE', ...REFERENCIAS_BIOMETRICAS.COLON_PAREDE };
  }
  return null;
}

function formatarCmBr(valor) {
  return `${Number(valor).toFixed(2).replace('.', ',')} cm`;
}

const REGEX_RIM_ESQUERDO = /(?:^|[^A-Z0-9])(RE|R\.E|RIM ESQUERDO|RIME|RIM E)(?:$|[^A-Z0-9])/;
const REGEX_RIM_DIREITO = /(?:^|[^A-Z0-9])(RD|R\.D|RIM DIREITO|RIMD|RIM D)(?:$|[^A-Z0-9])/;

/**
 * Executa validação biométrica determinística sobre todas as imagens auditadas na Etapa 1A.
 * - Promove imagens marcadas como NORMAL para SUSPEITO quando há extrapolação clara de referência.
 * - Detecta assimetria renal significativa entre Rim Esquerdo (RE) e Rim Direito (RD).
 */
function validarBiometriaExame({ classificacaoImagens = [], paciente = {} } = {}) {
  if (!Array.isArray(classificacaoImagens) || classificacaoImagens.length === 0) {
    return {
      classificacaoEnriquecida: [],
      alertasBiometricos: [],
      orgaosPromovidos: []
    };
  }

  const especie = identificarEspecieCanonico(paciente?.especie || '');
  const alertasPorChave = new Map();
  const orgaosPromovidosSet = new Set();

  const classificacaoEnriquecida = classificacaoImagens.map((cls) => {
    const copia = { ...cls };
    const regra = resolverRegraParietalOuAdrenal(copia);
    if (!regra) return copia;

    const limites = regra[especie];
    const medidas = extrairValoresNumericosCm(copia.medidasLidas || []);
    if (medidas.length === 0) return copia;

    // Para adrenal: com 2+ medidas avalia o menor eixo (espessura).
    // Com 1 medida apenas, evita falso positivo se o valor estiver na faixa típica de comprimento longitudinal
    // sem indicação explícita de espessura/polo na descrição.
    let candidatas = medidas;
    if (regra.usarMenorEixo) {
      if (medidas.length >= 2) {
        candidatas = [medidas.reduce((min, cur) => (cur.cm < min.cm ? cur : min), medidas[0])];
      } else {
        const descAdr = normalizarTextoBio(`${copia.contornosParedes || ''} ${copia.achadosVisuais || ''} ${medidas[0].textoOriginal || ''}`);
        const indicaEspessura = /(ESPESS|POLO|LARGURA|MENOR EIXO|EIXO MENOR|TRANSVERS)/.test(descAdr);
        if (!indicaEspessura && limites.corteComprimentoUnicoCm && medidas[0].cm >= limites.corteComprimentoUnicoCm) {
          return copia;
        }
      }
    }

    // Seleciona a MAIOR medida extrapolada dentro da faixa válida (evita ficar presa na primeira medida)
    const extrapoladas = candidatas.filter((m) => m.cm > limites.maxCm && m.cm <= limites.maxValidoCm);
    const extrapolada = extrapoladas.length > 0
      ? extrapoladas.reduce((max, cur) => (cur.cm > max.cm ? cur : max), extrapoladas[0])
      : null;

    if (extrapolada) {
      const statusAtual = normalizarTextoBio(copia.statusVisual || 'NORMAL');
      const promovido = statusAtual === 'NORMAL';
      if (promovido) {
        copia.statusVisual = 'SUSPEITO';
        const notaBio = `[Validador biométrico] ${regra.rotulo} aferida em ${formatarCmBr(extrapolada.cm)} acima da referência habitual para espécie ${especie} (> ${formatarCmBr(limites.maxCm)}).`;
        copia.achadosVisuais = copia.achadosVisuais
          ? `${copia.achadosVisuais} ${notaBio}`
          : notaBio;
        orgaosPromovidosSet.add(copia.orgao || copia.sigla || regra.rotulo);
      }

      const orgaoDisplay = String(copia.orgao || regra.rotulo).toUpperCase();
      const siglaDisplay = String(copia.sigla || '').toUpperCase();
      const chaveDedup = `${regra.chave}::${normalizarTextoBio(orgaoDisplay)}`;
      const novoAlerta = {
        tipo: 'biometria_acima_referencia',
        regraChave: regra.chave,
        orgao: orgaoDisplay,
        sigla: siglaDisplay,
        especie,
        medidaCm: extrapolada.cm,
        limiteCm: limites.maxCm,
        promovidoParaSuspeito: promovido,
        severidade: promovido ? 'revisar' : 'info',
        mensagem: `${regra.rotulo} medida em ${formatarCmBr(extrapolada.cm)} (ref. ${especie}: até ${formatarCmBr(limites.maxCm)}).`
      };

      const existente = alertasPorChave.get(chaveDedup);
      if (!existente) {
        alertasPorChave.set(chaveDedup, novoAlerta);
      } else {
        const promovidoCombinado = existente.promovidoParaSuspeito || novoAlerta.promovidoParaSuspeito;
        const melhor = novoAlerta.medidaCm > existente.medidaCm ? novoAlerta : existente;
        alertasPorChave.set(chaveDedup, {
          ...melhor,
          promovidoParaSuspeito: promovidoCombinado,
          severidade: promovidoCombinado ? 'revisar' : 'info'
        });
      }
    }

    return copia;
  });

  const alertasBiometricos = Array.from(alertasPorChave.values());

  // Checagem de assimetria renal (RE x RD) usando o maior eixo longitudinal (>= 2.0 cm e <= 12.0 cm)
  const extrairComprimentoRenal = (regex) => {
    let maior = null;
    let indice = -1;
    classificacaoEnriquecida.forEach((cls, idx) => {
      const comb = normalizarTextoBio(`${cls.sigla || ''} ${cls.orgao || ''}`);
      if (!regex.test(comb)) return;
      const medidas = extrairValoresNumericosCm(cls.medidasLidas || []).filter((m) => m.cm >= 2.0 && m.cm <= 12.0);
      medidas.forEach((m) => {
        if (maior === null || m.cm > maior) {
          maior = m.cm;
          indice = idx;
        }
      });
    });
    return { maior, indice };
  };

  const re = extrairComprimentoRenal(REGEX_RIM_ESQUERDO);
  const rd = extrairComprimentoRenal(REGEX_RIM_DIREITO);

  if (re.maior !== null && rd.maior !== null) {
    const diff = Number(Math.abs(re.maior - rd.maior).toFixed(2));
    const limDiff = REFERENCIAS_BIOMETRICAS.ASSIMETRIA_RENAL[especie].diffMaxCm;
    if (diff >= limDiff) {
      const orgaoMaior = re.maior > rd.maior ? 'RIM ESQUERDO' : 'RIM DIREITO';
      const notaAssim = `[Validador biométrico] Assimetria renal de ${formatarCmBr(diff)} entre RE (${formatarCmBr(re.maior)}) e RD (${formatarCmBr(rd.maior)}).`;

      let algumPromovido = false;
      // Promove/anota ambos os rins (tanto o maior quanto o menor podem ser o rim patológico)
      const alvos = [
        { idx: re.indice, nome: 'RIM ESQUERDO' },
        { idx: rd.indice, nome: 'RIM DIREITO' }
      ];
      for (const alvo of alvos) {
        if (alvo.idx === -1) continue;
        const itemRim = classificacaoEnriquecida[alvo.idx];
        const statusRim = normalizarTextoBio(itemRim.statusVisual || 'NORMAL');
        if (statusRim === 'NORMAL') {
          itemRim.statusVisual = 'SUSPEITO';
          orgaosPromovidosSet.add(alvo.nome);
          algumPromovido = true;
        }
        if (!String(itemRim.achadosVisuais || '').includes('[Validador biométrico] Assimetria renal')) {
          itemRim.achadosVisuais = itemRim.achadosVisuais
            ? `${itemRim.achadosVisuais} ${notaAssim}`
            : notaAssim;
        }
      }

      alertasBiometricos.push({
        tipo: 'assimetria_renal',
        regraChave: 'ASSIMETRIA_RENAL',
        orgao: orgaoMaior,
        orgaosAfetados: ['RIM ESQUERDO', 'RIM DIREITO'],
        sigla: re.maior > rd.maior ? 'RE' : 'RD',
        especie,
        medidaCm: diff,
        limiteCm: limDiff,
        promovidoParaSuspeito: algumPromovido,
        severidade: 'revisar',
        mensagem: `Assimetria renal relevante (${formatarCmBr(diff)}): RE ${formatarCmBr(re.maior)} × RD ${formatarCmBr(rd.maior)}.`
      });
    }
  }

  return {
    classificacaoEnriquecida,
    alertasBiometricos,
    orgaosPromovidos: Array.from(orgaosPromovidosSet)
  };
}

module.exports = {
  REFERENCIAS_BIOMETRICAS,
  identificarEspecieCanonico,
  extrairValoresNumericosCm,
  validarBiometriaExame
};
