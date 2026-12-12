/**
 * Auditoria Automática de Coerência Interna Pós-Etapa 2 (0 tokens).
 *
 * Verifica o laudo final antes de entregá-lo ao veterinário para barrar erros silenciosos:
 * 1. Consistência sexo × órgãos reprodutivos (auto-remove órgão do sexo oposto sem foto).
 * 2. Consistência histórico de castração × texto reprodutivo.
 * 3. Lateralidade (RE × RD): detecta vazamento de medida ou troca esquerdo/direito.
 * 4. Cobertura das CONSIDERAÇÕES: alerta se algum órgão ALTERADO ficou de fora da conclusão.
 */

const { extrairValoresNumericosCm } = require('./referencias_biometricas');

function normalizarTextoAud(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function extrairNumerosTextoCm(texto = '') {
  const nums = [];
  const regex = /(\d+(?:[.,]\d+)?)\s*(mm|cm)(?![a-zA-Z²³23])/gi;
  for (const m of String(texto || '').matchAll(regex)) {
    const val = parseFloat(m[1].replace(',', '.'));
    if (!Number.isFinite(val)) continue;
    const cm = m[2].toLowerCase() === 'mm' ? Number((val / 10).toFixed(2)) : Number(val.toFixed(2));
    nums.push(cm);
  }
  return nums;
}

const REGEX_RIM_ESQ_SIGLA = /(?:^|[^A-Z0-9])(RE|R\.E|RIM ESQUERDO|RIME|RIM E)(?:$|[^A-Z0-9])/;
const REGEX_RIM_DIR_SIGLA = /(?:^|[^A-Z0-9])(RD|R\.D|RIM DIREITO|RIMD|RIM D)(?:$|[^A-Z0-9])/;

function historicoIndicaCastracaoEfetiva(historico = '') {
  const norm = normalizarTextoAud(historico);
  if (!norm) return false;
  if (/^(NAO|NAO CASTRAD|INTEIR|INTACT|N\/A|-|NENHUM|SEM HISTORICO)/.test(norm)) {
    return false;
  }
  return true;
}

function auditarCoerenciaLaudo({
  laudo = [],
  classificacaoImagens = [],
  paciente = {},
  alertasBiometricos = []
} = {}) {
  const laudoBase = Array.isArray(laudo) ? laudo.map((item) => ({ ...item })) : [];
  const alertas = [];
  const correcoesAutomaticas = [];

  const sexoNorm = normalizarTextoAud(paciente?.sexo || '');
  const ehFemea = /\bFEMEA\b/.test(sexoNorm);
  const ehMacho = /\bMACHO\b/.test(sexoNorm);
  const historicoCastracao = String(paciente?.historicoCastracao || '').trim();
  const pacienteCastrado = historicoIndicaCastracaoEfetiva(historicoCastracao);

  const temFotoParaRegex = (regex) =>
    Array.isArray(classificacaoImagens) &&
    classificacaoImagens.some((cls) => regex.test(normalizarTextoAud(`${cls?.sigla || ''} ${cls?.orgao || ''}`)));

  // 1. Consistência Sexo × Órgãos Reprodutivos (auto-remoção segura se não houver foto)
  const laudoAuditado = [];
  for (const item of laudoBase) {
    const orgNorm = normalizarTextoAud(item?.orgao || '');
    const ehOrgaoMacho = /\b(PROSTATA|TESTICULO|TESTICULOS)\b/.test(orgNorm);
    const ehOrgaoFemea = /\b(UTERO|OVARIO|OVARIOS)\b/.test(orgNorm);

    if (ehFemea && ehOrgaoMacho && !temFotoParaRegex(/\b(PTT|PROST|PROSTATA|TE|TD|TESTICULO|TESTICULOS)\b/)) {
      correcoesAutomaticas.push({
        tipo: 'sexo_oposto_removido',
        orgao: item.orgao,
        mensagem: `Tópico "${item.orgao}" removido automaticamente por incompatibilidade com paciente fêmea.`
      });
      continue;
    }

    if (ehMacho && ehOrgaoFemea && !temFotoParaRegex(/\b(OE|OD|OVARIO|OVARIOS|UTERO|CUE|CUD)\b/)) {
      correcoesAutomaticas.push({
        tipo: 'sexo_oposto_removido',
        orgao: item.orgao,
        mensagem: `Tópico "${item.orgao}" removido automaticamente por incompatibilidade com paciente macho.`
      });
      continue;
    }

    // 2. Histórico de castração × texto de normalidade reprodutiva
    if (pacienteCastrado && (ehOrgaoMacho || ehOrgaoFemea)) {
      const txtNorm = normalizarTextoAud(item?.texto || '');
      const mencionaCastracaoOuAusencia = /(CASTRAD|OSH|OVARIOHISTERECTOM|ORQUIECTOM|AUSENT|NAO VISIBILIZAD|NAO VISUALIZAD|REMANESCENT|COTO|ATROFIAD|INVOLUID|DIMENSOES REDUZIDAS|COMPATIVEL COM (?:A )?(?:CASTRAC|OSH|ORQUIECTOM))/.test(txtNorm);
      const afirmaPreservado = /(DIMENSOES PRESERVADAS|ASPECTO HABITUAL|ECOGENICIDADE PRESERVADA|MORFOLOGIA PRESERVADA|NORMODIMENSIONAD|HOMOGENEO)/.test(txtNorm);
      if (afirmaPreservado && !mencionaCastracaoOuAusencia) {
        alertas.push({
          tipo: 'sexo_castracao',
          orgao: String(item.orgao || '').toUpperCase(),
          severidade: 'revisar',
          mensagem: `Paciente possui histórico de castração ("${historicoCastracao}"), mas o tópico ${item.orgao} descreve órgão preservado.`
        });
      }
    }

    laudoAuditado.push(item);
  }

  // 3. Lateralidade Renal (RE × RD): verifica vazamento de medida exclusiva do rim contralateral
  const medidasPorLado = (regex) => {
    const set = new Set();
    (classificacaoImagens || []).forEach((cls) => {
      const comb = normalizarTextoAud(`${cls?.sigla || ''} ${cls?.orgao || ''}`);
      if (!regex.test(comb)) return;
      extrairValoresNumericosCm(cls?.medidasLidas || []).forEach((m) => {
        if (m.cm >= 2.0 && m.cm <= 12.0) set.add(Number(m.cm.toFixed(2)));
      });
    });
    return set;
  };

  const medRE = medidasPorLado(REGEX_RIM_ESQ_SIGLA);
  const medRD = medidasPorLado(REGEX_RIM_DIR_SIGLA);
  const exclusivasRE = [...medRE].filter((v) => !medRD.has(v));
  const exclusivasRD = [...medRD].filter((v) => !medRE.has(v));

  for (const item of laudoAuditado) {
    const orgNorm = normalizarTextoAud(item?.orgao || '');
    const txtNorm = normalizarTextoAud(item?.texto || '');
    const numsTexto = extrairNumerosTextoCm(item?.texto || '');

    const ehTopicoRE = /^RIM ESQUERDO(?:\b|\s*\()|^RIM E\b/.test(orgNorm);
    const ehTopicoRD = /^RIM DIREITO(?:\b|\s*\()|^RIM D\b/.test(orgNorm);

    if (ehTopicoRE && exclusivasRD.length > 0) {
      const vazou = exclusivasRD.find((v) => numsTexto.includes(v));
      const citaPropriaMedida = [...medRE].some((v) => numsTexto.includes(v));
      const ehComparacaoContralateral = citaPropriaMedida && /(RIM DIREITO|\bRD\b|CONTRALATERAL|ASSIMETRI)/.test(txtNorm);
      if (vazou !== undefined && !ehComparacaoContralateral) {
        alertas.push({
          tipo: 'lateralidade',
          orgao: String(item.orgao || 'RIM ESQUERDO').toUpperCase(),
          severidade: 'revisar',
          mensagem: `A medida ${String(vazou.toFixed(2)).replace('.', ',')} cm pertence às capturas do Rim Direito (RD), mas apareceu no texto do Rim Esquerdo.`
        });
      }
    }

    if (ehTopicoRD && exclusivasRE.length > 0) {
      const vazou = exclusivasRE.find((v) => numsTexto.includes(v));
      const citaPropriaMedida = [...medRD].some((v) => numsTexto.includes(v));
      const ehComparacaoContralateral = citaPropriaMedida && /(RIM ESQUERDO|\bRE\b|CONTRALATERAL|ASSIMETRI)/.test(txtNorm);
      if (vazou !== undefined && !ehComparacaoContralateral) {
        alertas.push({
          tipo: 'lateralidade',
          orgao: String(item.orgao || 'RIM DIREITO').toUpperCase(),
          severidade: 'revisar',
          mensagem: `A medida ${String(vazou.toFixed(2)).replace('.', ',')} cm pertence às capturas do Rim Esquerdo (RE), mas apareceu no texto do Rim Direito.`
        });
      }
    }
  }

  // 4. Cobertura das CONSIDERAÇÕES: todos os órgãos ALTERADOS na Etapa 1A devem estar refletidos na conclusão
  const topicoConsideracoes = laudoAuditado.find((item) =>
    /CONSIDERACOES|CONCLUSAO|IMPRESSAO/.test(normalizarTextoAud(item?.orgao || ''))
  );

  if (topicoConsideracoes) {
    const textoConsNorm = normalizarTextoAud(`${topicoConsideracoes.texto || ''} ${topicoConsideracoes.diagDif || ''}`);
    const orgaosAlteradosMap = new Map();
    (classificacaoImagens || []).forEach((cls) => {
      if (normalizarTextoAud(cls?.statusVisual || '') === 'ALTERADO') {
        const nomeOriginal = String(cls?.orgao || '').trim().toUpperCase();
        const nomeNorm = normalizarTextoAud(nomeOriginal);
        if (nomeNorm && !/CONSIDERACOES|CONCLUSAO/.test(nomeNorm) && !orgaosAlteradosMap.has(nomeNorm)) {
          orgaosAlteradosMap.set(nomeNorm, nomeOriginal);
        }
      }
    });

    const mapaTermosClinicos = [
      { match: /BEXIGA|VESICULA URIN/, termos: ['BEXIGA', 'VESICULA URIN', 'VESICAL', 'CISTITE', 'SEDIMENT', 'UROLIT', 'CALCUL', 'URINAR'] },
      { match: /VESICULA BILIAR|^VESICULA$|^VB$/, termos: ['VESICULA BILIAR', 'BILIAR', 'LAMA', 'MUCOCELE', 'COLECIST', 'COLELIT', 'COLANGI', 'COLESTAS', 'COLEDOC'] },
      { match: /RIM|RINS/, termos: ['RIM', 'RINS', 'RENAL', 'NEFROPAT', 'PIELECTAS', 'HIDRONEFROS', 'NEFROLIT', 'CORTICOMEDULAR'] },
      { match: /BACO/, termos: ['BACO', 'ESPLEN', 'MIELOLIPOM'] },
      { match: /FIGADO/, termos: ['FIGADO', 'HEPAT', 'ESTEATOS', 'LIPIDOS', 'MICROHEPAT', 'COLEDOC', 'COLANGIOHEPAT'] },
      { match: /ESTOMAGO/, termos: ['ESTOMAGO', 'GASTR', 'ULCER'] },
      { match: /ALCAS|INTESTIN|DUODENO|JEJUNO|COLON/, termos: ['INTESTIN', 'ENTEROPAT', 'DUODEN', 'JEJUN', 'COLON', 'ALCA', 'CORPO ESTRANHO'] },
      { match: /PANCREAS/, termos: ['PANCREA', 'ESTEATIT'] },
      { match: /ADRENAL/, termos: ['ADRENAL', 'HIPERADRENO'] },
      { match: /CAVIDADE|LIQUIDO LIVRE/, termos: ['LIQUIDO LIVRE', 'EFUSAO', 'ASCIT', 'PERITON', 'CAVIDADE', 'MESENTER'] },
      { match: /LINFONOD/, termos: ['LINFONOD', 'LINFADEN'] },
      { match: /UTERO/, termos: ['UTER', 'PIOMETR', 'MUCOMETR', 'ENDOMETR', 'GESTAC'] },
      { match: /OVARIO/, termos: ['OVARI', 'CISTO OVARIAN'] },
      { match: /PROSTATA/, termos: ['PROSTAT', 'HPB'] },
      { match: /TESTICULO/, termos: ['TESTICUL', 'ORQUIT', 'CRIPTORQUID'] }
    ];

    const orgaosOmitidos = [];
    for (const [orgNorm, orgDisplay] of orgaosAlteradosMap.entries()) {
      const regraTermos = mapaTermosClinicos.find((r) => r.match.test(orgNorm));
      const termos = regraTermos ? regraTermos.termos : [orgNorm.split(' ')[0]];
      const coberto = termos.some((t) => textoConsNorm.includes(t));
      if (!coberto) {
        orgaosOmitidos.push(orgDisplay);
      }
    }

    if (orgaosOmitidos.length > 0) {
      alertas.push({
        tipo: 'cobertura_conclusao',
        orgao: String(topicoConsideracoes.orgao || 'CONSIDERAÇÕES').toUpperCase(),
        severidade: 'revisar',
        mensagem: `Órgão(s) alterado(s) na auditoria visual não mencionado(s) nas Considerações: ${orgaosOmitidos.join(', ')}.`
      });
    }
  }

  const bioRevisar = (alertasBiometricos || []).filter((a) => a.severidade === 'revisar');
  const totalAlertas = alertas.length + bioRevisar.length;
  const penalidade = alertas.length * 12 + bioRevisar.length * 8;
  const score = Math.max(40, 100 - penalidade);

  return {
    laudoAuditado,
    auditoriaCoerencia: {
      score,
      totalAlertas,
      correcoesAutomaticas,
      alertas,
      alertasBiometricos: Array.isArray(alertasBiometricos) ? alertasBiometricos : []
    }
  };
}

module.exports = {
  auditarCoerenciaLaudo
};
