/**
 * Serviço de Histórico Unificado, Paginação e Busca Inteligente (100% Determinística — Sem IA)
 *
 * Unifica ExameLaudo (Ultrassom) e RelatorioCirurgico (Cirurgia) com:
 * - Busca multi-termo sem acento e case-insensitive
 * - Operadores rápidos determinísticos (tutor:, pet:/animal:/paciente:, clinica:, especie:, tipo:, proc:)
 * - Filtros combináveis (tipo, espécie, período/data, clínica parceira, entrega, pagamento)
 * - Ordenação e paginação consistentes + resumo agregado
 */

const LIMITE_PADRAO = 10;
const LIMITE_MAXIMO = 50;

/**
 * Normaliza texto removendo acentos, convertendo para minúsculas e removendo espaços extras.
 * @param {string|null|undefined} texto
 * @returns {string}
 */
function normalizarTextoBusca(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Formata data ISO/Date para DD/MM/AAAA para busca textual por data.
 * @param {Date|string|null|undefined} valor
 * @returns {string}
 */
function formatarDataBr(valor) {
  if (!valor) return '';
  if (typeof valor === 'string' && /^\d{2}\/\d{2}\/\d{4}$/.test(valor.trim())) {
    return valor.trim();
  }
  const d = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(d.getTime())) return String(valor);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Quebra uma string de busca em tokens determinísticos com suporte a aspas e prefixos.
 * Exemplos:
 *  - 'Bolota' -> [{ campo: 'any', valor: 'bolota', original: 'Bolota' }]
 *  - 'tutor:"Carla Mendes" piometra' -> [
 *      { campo: 'tutor', valor: 'carla mendes', original: 'Carla Mendes' },
 *      { campo: 'any', valor: 'piometra', original: 'piometra' }
 *    ]
 * @param {string} query
 * @returns {Array<{ campo: string, valor: string, original: string }>}
 */
function parsearBuscaInteligente(query) {
  const bruto = String(query || '').trim();
  if (!bruto) return [];

  const tokens = [];
  const regex = /([\p{L}\p{N}_]+):"([^"]+)"|([\p{L}\p{N}_]+):(\S+)|"([^"]+)"|(\S+)/gu;
  let match;

  while ((match = regex.exec(bruto)) !== null) {
    if (match[1] && match[2]) {
      tokens.push({
        campo: normalizarTextoBusca(match[1]),
        valor: normalizarTextoBusca(match[2]),
        original: match[2].trim()
      });
    } else if (match[3] && match[4]) {
      tokens.push({
        campo: normalizarTextoBusca(match[3]),
        valor: normalizarTextoBusca(match[4]),
        original: match[4].trim()
      });
    } else if (match[5]) {
      tokens.push({
        campo: 'any',
        valor: normalizarTextoBusca(match[5]),
        original: match[5].trim()
      });
    } else if (match[6]) {
      tokens.push({
        campo: 'any',
        valor: normalizarTextoBusca(match[6]),
        original: match[6].trim()
      });
    }
  }

  return tokens.filter((t) => t.valor.length > 0);
}

/**
 * Converte YYYY-MM-DD em Date no início ou fim do dia.
 * Se tzOffsetMinutos (estilo Date.getTimezoneOffset, ex: 180 para UTC-3) for informado,
 * calcula os limites exatos no fuso do usuário independentemente do fuso da VPS (ex: UTC).
 * @param {string} isoDate
 * @param {boolean} fimDoDia
 * @param {number|null} tzOffsetMinutos
 * @returns {Date|null}
 */
function parsearDataIso(isoDate, fimDoDia = false, tzOffsetMinutos = null) {
  const str = String(isoDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [ano, mes, dia] = str.split('-').map(Number);
  if (typeof tzOffsetMinutos === 'number' && Number.isFinite(tzOffsetMinutos)) {
    const baseUtcMs = fimDoDia
      ? Date.UTC(ano, mes - 1, dia, 23, 59, 59, 999)
      : Date.UTC(ano, mes - 1, dia, 0, 0, 0, 0);
    return new Date(baseUtcMs + tzOffsetMinutos * 60000);
  }
  if (fimDoDia) {
    return new Date(ano, mes - 1, dia, 23, 59, 59, 999);
  }
  return new Date(ano, mes - 1, dia, 0, 0, 0, 0);
}

/**
 * Converte tzOffset vindo da query string para número válido (-840 a +840 minutos) ou null.
 * @param {string|number|null|undefined} valor
 * @returns {number|null}
 */
function normalizarTzOffset(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  const num = Number(valor);
  if (!Number.isFinite(num) || num < -840 || num > 840) return null;
  return Math.trunc(num);
}

/**
 * Cria Date para início/fim de um dia (ano, mesIndex0, dia) respeitando tzOffsetMinutos se fornecido.
 */
function criarLimiteDia(ano, mesIndex0, dia, fimDoDia, tzOffsetMinutos) {
  if (typeof tzOffsetMinutos === 'number' && Number.isFinite(tzOffsetMinutos)) {
    const baseUtcMs = fimDoDia
      ? Date.UTC(ano, mesIndex0, dia, 23, 59, 59, 999)
      : Date.UTC(ano, mesIndex0, dia, 0, 0, 0, 0);
    return new Date(baseUtcMs + tzOffsetMinutos * 60000);
  }
  return fimDoDia
    ? new Date(ano, mesIndex0, dia, 23, 59, 59, 999)
    : new Date(ano, mesIndex0, dia, 0, 0, 0, 0);
}

/**
 * Resolve o intervalo de datas (inicio/fim) a partir de um preset ou datas customizadas.
 * @param {{ periodo?: string, dataInicio?: string, dataFim?: string, referencia?: Date, tzOffset?: number|string|null }} opcoes
 * @returns {{ inicio: Date|null, fim: Date|null }}
 */
function resolverIntervaloDatas({
  periodo = '',
  dataInicio = '',
  dataFim = '',
  referencia = new Date(),
  tzOffset = null
} = {}) {
  const ref = referencia instanceof Date && !Number.isNaN(referencia.getTime())
    ? referencia
    : new Date();
  const tzMin = normalizarTzOffset(tzOffset);

  const usaTzExplicito = tzMin !== null;
  const refLocal = usaTzExplicito ? new Date(ref.getTime() - tzMin * 60000) : ref;
  const refAno = usaTzExplicito ? refLocal.getUTCFullYear() : refLocal.getFullYear();
  const refMes = usaTzExplicito ? refLocal.getUTCMonth() : refLocal.getMonth();
  const refDia = usaTzExplicito ? refLocal.getUTCDate() : refLocal.getDate();

  const p = normalizarTextoBusca(periodo);
  if (p === 'hoje' || p === 'today') {
    return {
      inicio: criarLimiteDia(refAno, refMes, refDia, false, tzMin),
      fim: criarLimiteDia(refAno, refMes, refDia, true, tzMin)
    };
  }

  if (p === '7d') {
    return {
      inicio: criarLimiteDia(refAno, refMes, refDia - 6, false, tzMin),
      fim: criarLimiteDia(refAno, refMes, refDia, true, tzMin)
    };
  }

  if (p === '30d') {
    return {
      inicio: criarLimiteDia(refAno, refMes, refDia - 29, false, tzMin),
      fim: criarLimiteDia(refAno, refMes, refDia, true, tzMin)
    };
  }

  if (p === 'mes' || p === 'month') {
    return {
      inicio: criarLimiteDia(refAno, refMes, 1, false, tzMin),
      fim: criarLimiteDia(refAno, refMes + 1, 0, true, tzMin)
    };
  }

  let inicio = parsearDataIso(dataInicio, false, tzMin);
  let fim = parsearDataIso(dataFim, true, tzMin);
  if (inicio && fim && inicio.getTime() > fim.getTime()) {
    const tmpInicio = parsearDataIso(dataFim, false, tzMin);
    const tmpFim = parsearDataIso(dataInicio, true, tzMin);
    inicio = tmpInicio;
    fim = tmpFim;
  }

  return { inicio, fim };
}

/**
 * Extrai o jobId de uma URL de arquivo (/downloads/<jobId>/arquivo.pdf ou /resultados/<jobId>/arquivo.pdf).
 * @param {string|null|undefined} pdfArquivo
 * @returns {string}
 */
function extrairJobId(pdfArquivo) {
  if (!pdfArquivo || typeof pdfArquivo !== 'string') return '';
  const match = pdfArquivo.match(/(?:^|\/)(?:downloads|resultados)\/([^/?#]+)/i);
  if (match && match[1]) return match[1];
  const partes = pdfArquivo.split('/').filter(Boolean);
  return partes.length >= 2 ? partes[1] : '';
}

/**
 * Extrai o nome do tutor de um registro cirúrgico (compatível com registros antigos
 * onde o tutor só existia dentro de dadosCirurgia JSON).
 * @param {object} cir
 * @returns {string}
 */
function extrairTutorCirurgia(cir) {
  if (cir?.tutorNome && String(cir.tutorNome).trim()) {
    return String(cir.tutorNome).trim();
  }
  const dados = cir?.dadosCirurgia && typeof cir.dadosCirurgia === 'object' ? cir.dadosCirurgia : {};
  const candidato =
    dados.tutorNome ||
    dados.tutor ||
    dados.nomeTutor ||
    dados.proprietario ||
    dados.paciente?.tutor ||
    '';
  return String(candidato || '').trim();
}

/**
 * Converte um registro Prisma de ExameLaudo para o formato unificado de histórico.
 * @param {object} ex
 * @returns {object}
 */
function normalizarRegistroExame(ex) {
  const criadoEm = ex.criadoEm ? new Date(ex.criadoEm) : null;
  const timestamp = criadoEm && !Number.isNaN(criadoEm.getTime()) ? criadoEm.getTime() : 0;

  return {
    id: `ex-${ex.id}`,
    dbId: ex.id,
    jobId: extrairJobId(ex.pdfArquivo),
    tipo: 'ultrassom',
    type: 'ultrassom',
    title: 'Laudo de Ultrassom',
    pacienteNome: ex.pacienteNome || 'Paciente',
    pacienteEspecie: ex.pacienteEspecie || 'Canina',
    pacienteSexo: ex.pacienteSexo || '',
    pacienteIdade: ex.pacienteIdade || '',
    patient: `${ex.pacienteNome || 'Paciente'} (${ex.pacienteEspecie || 'Canina'})`,
    tutor: ex.tutorNome || '',
    tutorNome: ex.tutorNome || '',
    procedimento: 'Ultrassonografia Abdominal',
    diagnostico: '',
    dataExame: ex.dataExame || '',
    criadoEm: criadoEm ? criadoEm.toISOString() : null,
    timestamp,
    status: 'Concluído',
    imagensQtd: Number(ex.imagensQtd || 0),
    possuiFoto: Number(ex.imagensQtd || 0) > 0,
    pdfUrl: ex.pdfArquivo || '',
    docxUrl: ex.docxArquivo || '',
    publicToken: ex.publicToken || '',
    linkAtivo: ex.linkAtivo !== false,
    visualizacoes: Number(ex.visualizacoes || 0),
    primeiraVisualizacaoEm: ex.primeiraVisualizacaoEm || null,
    ultimaVisualizacaoEm: ex.ultimaVisualizacaoEm || null,
    compartilhadoEm: ex.compartilhadoEm || null,
    clinicaParceiraId: ex.clinicaParceiraId || null,
    clinicaNome: ex.clinicaParceira?.nome || 'Atendimento Próprio',
    valorExame: ex.valorExame != null ? Number(ex.valorExame) : null,
    statusPagamento: ex.statusPagamento || 'PENDENTE',
    paciente: {
      nome: ex.pacienteNome || '',
      especie: ex.pacienteEspecie || 'Canina',
      sexo: ex.pacienteSexo || 'Macho',
      idade: ex.pacienteIdade || '',
      tutor: ex.tutorNome || '',
      data: ex.dataExame || ''
    },
    laudo: ex.laudoEstruturado || [],
    laudoEstruturado: ex.laudoEstruturado || []
  };
}

/**
 * Converte um registro Prisma de RelatorioCirurgico para o formato unificado de histórico.
 * @param {object} cir
 * @returns {object}
 */
function normalizarRegistroCirurgia(cir) {
  const criadoEm = cir.criadoEm ? new Date(cir.criadoEm) : null;
  const timestamp = criadoEm && !Number.isNaN(criadoEm.getTime()) ? criadoEm.getTime() : 0;
  const tutor = extrairTutorCirurgia(cir);

  return {
    id: `cir-${cir.id}`,
    dbId: cir.id,
    jobId: extrairJobId(cir.pdfArquivo),
    tipo: 'cirurgia',
    type: 'relatorio',
    title: `Relatório Cirúrgico — ${cir.procedimento || 'Oficial'}`,
    pacienteNome: cir.pacienteNome || 'Paciente',
    pacienteEspecie: cir.pacienteEspecie || 'Canina',
    pacienteSexo: '',
    pacienteIdade: '',
    patient: `${cir.pacienteNome || 'Paciente'}${
      cir.pacienteEspecie ? ` (${cir.pacienteEspecie})` : ''
    }`,
    tutor,
    tutorNome: tutor,
    procedimento: cir.procedimento || 'Procedimento Cirúrgico',
    diagnostico: cir.diagnostico || '',
    modeloUtilizado: cir.modeloUtilizado || '',
    dataExame: '',
    criadoEm: criadoEm ? criadoEm.toISOString() : null,
    timestamp,
    status: 'Concluído',
    imagensQtd: 0,
    possuiFoto: Boolean(cir.possuiFoto),
    pdfUrl: cir.pdfArquivo || '',
    docxUrl: cir.docxArquivo || '',
    publicToken: cir.publicToken || '',
    linkAtivo: cir.linkAtivo !== false,
    visualizacoes: Number(cir.visualizacoes || 0),
    primeiraVisualizacaoEm: cir.primeiraVisualizacaoEm || null,
    ultimaVisualizacaoEm: cir.ultimaVisualizacaoEm || null,
    compartilhadoEm: cir.compartilhadoEm || null,
    clinicaParceiraId: cir.clinicaParceiraId || null,
    clinicaNome: cir.clinicaParceira?.nome || 'Atendimento Próprio',
    valorExame: cir.valorExame != null ? Number(cir.valorExame) : null,
    statusPagamento: cir.statusPagamento || 'PENDENTE',
    paciente: {
      nome: cir.pacienteNome || '',
      especie: cir.pacienteEspecie || 'Canina',
      tutor
    },
    cirurgia: cir.dadosCirurgia || {}
  };
}

/**
 * Verifica se um registro unificado atende a um token da busca inteligente.
 * @param {object} item
 * @param {{ campo: string, valor: string }} token
 * @returns {boolean}
 */
function registroCorrespondeToken(item, token) {
  const v = token.valor;
  if (!v) return true;

  const mapaCampos = {
    tutor: normalizarTextoBusca(item.tutorNome || item.tutor),
    pet: normalizarTextoBusca(item.pacienteNome),
    animal: normalizarTextoBusca(item.pacienteNome),
    paciente: normalizarTextoBusca(item.pacienteNome),
    clinica: normalizarTextoBusca(item.clinicaNome),
    especie: normalizarTextoBusca(item.pacienteEspecie),
    tipo: normalizarTextoBusca(`${item.tipo} ${item.title}`),
    proc: normalizarTextoBusca(`${item.procedimento} ${item.diagnostico}`)
  };

  if (token.campo !== 'any' && Object.prototype.hasOwnProperty.call(mapaCampos, token.campo)) {
    return mapaCampos[token.campo].includes(v);
  }

  const textoCompleto = normalizarTextoBusca(
    [
      item.pacienteNome,
      item.tutorNome,
      item.pacienteEspecie,
      item.title,
      item.procedimento,
      item.diagnostico,
      item.clinicaNome,
      item.dataExame,
      formatarDataBr(item.criadoEm)
    ].join(' ')
  );

  return textoCompleto.includes(v);
}

/**
 * Classifica espécie para o filtro (Canina, Felina ou Outros).
 * @param {string} especie
 * @returns {'canina'|'felina'|'outros'}
 */
function classificarEspecie(especie) {
  const norm = normalizarTextoBusca(especie);
  if (norm.includes('canin') || norm.includes('cao') || norm.includes('cachorr')) return 'canina';
  if (norm.includes('felin') || norm.includes('gat')) return 'felina';
  return 'outros';
}

/**
 * Aplica todos os filtros determinísticos e ordenação sobre a lista unificada.
 * @param {Array<object>} registros
 * @param {object} filtros
 * @returns {Array<object>}
 */
function filtrarEOrdenarHistorico(registros, filtros = {}) {
  const tipo = normalizarTextoBusca(filtros.tipo || 'todos');
  const especie = normalizarTextoBusca(filtros.especie || 'todas');
  const clinicaId = String(filtros.clinicaId || '').trim();
  const entrega = normalizarTextoBusca(filtros.entrega || 'todos');
  const statusPagamento = String(filtros.statusPagamento || '').trim().toUpperCase();
  const sort = normalizarTextoBusca(filtros.sort || 'data_desc');
  const tokens = parsearBuscaInteligente(filtros.q || filtros.busca || '');
  const { inicio, fim } = resolverIntervaloDatas({
    periodo: filtros.periodo,
    dataInicio: filtros.dataInicio,
    dataFim: filtros.dataFim,
    referencia: filtros.referencia,
    tzOffset: filtros.tzOffset
  });

  const filtrados = registros.filter((item) => {
    // 1. Tipo de documento
    if (tipo === 'ultrassom' && item.tipo !== 'ultrassom') return false;
    if ((tipo === 'cirurgia' || tipo === 'relatorio') && item.tipo !== 'cirurgia') return false;

    // 2. Espécie
    if (especie && especie !== 'todas' && especie !== 'all') {
      const cat = classificarEspecie(item.pacienteEspecie);
      if (especie === 'canina' && cat !== 'canina') return false;
      if (especie === 'felina' && cat !== 'felina') return false;
      if (especie === 'outros' && cat !== 'outros') return false;
    }

    // 3. Clínica Parceira (Modo Volante)
    if (clinicaId && clinicaId !== 'todas' && clinicaId !== 'all') {
      if (clinicaId === 'proprio') {
        if (item.clinicaParceiraId) return false;
      } else if (item.clinicaParceiraId !== clinicaId) {
        return false;
      }
    }

    // 4. Status de Entrega Inteligente
    if (entrega === 'visualizado' && Number(item.visualizacoes || 0) <= 0) return false;
    if (
      entrega === 'enviado_nao_visto' &&
      !(Boolean(item.compartilhadoEm) && Number(item.visualizacoes || 0) === 0)
    ) {
      return false;
    }
    if (entrega === 'nao_compartilhado' && Boolean(item.compartilhadoEm)) return false;

    // 5. Status Financeiro (Volante)
    if (statusPagamento && statusPagamento !== 'TODOS' && statusPagamento !== 'ALL') {
      if (String(item.statusPagamento || '').toUpperCase() !== statusPagamento) return false;
    }

    // 6. Intervalo de data
    if (inicio || fim) {
      const ts = Number(item.timestamp || 0);
      if (!ts) return false;
      if (inicio && ts < inicio.getTime()) return false;
      if (fim && ts > fim.getTime()) return false;
    }

    // 7. Tokens da busca inteligente (lógica AND entre termos)
    for (const token of tokens) {
      if (!registroCorrespondeToken(item, token)) return false;
    }

    return true;
  });

  filtrados.sort((a, b) => {
    if (sort === 'data_asc') return (a.timestamp || 0) - (b.timestamp || 0);
    if (sort === 'paciente_asc') {
      return String(a.pacienteNome || '').localeCompare(String(b.pacienteNome || ''), 'pt-BR', {
        sensitivity: 'base'
      });
    }
    if (sort === 'tutor_asc') {
      const ta = String(a.tutorNome || '').trim();
      const tb = String(b.tutorNome || '').trim();
      if (!ta && tb) return 1;
      if (ta && !tb) return -1;
      return ta.localeCompare(tb, 'pt-BR', { sensitivity: 'base' });
    }
    if (sort === 'visualizacoes_desc') {
      const diff = Number(b.visualizacoes || 0) - Number(a.visualizacoes || 0);
      return diff !== 0 ? diff : (b.timestamp || 0) - (a.timestamp || 0);
    }
    return (b.timestamp || 0) - (a.timestamp || 0);
  });

  return filtrados;
}

/**
 * Aplica paginação e calcula resumo agregado sobre a lista filtrada.
 * @param {Array<object>} registrosFiltrados
 * @param {{ page?: number, limit?: number, offset?: number }} opcoes
 * @returns {object}
 */
function paginarHistorico(registrosFiltrados, { page, limit = LIMITE_PADRAO, offset } = {}) {
  const limiteSeguro = Math.min(LIMITE_MAXIMO, Math.max(1, parseInt(limit, 10) || LIMITE_PADRAO));
  const total = registrosFiltrados.length;
  const totalPages = Math.max(1, Math.ceil(total / limiteSeguro));

  let paginaAtual = 1;
  let inicioIdx = 0;

  if (page !== undefined && page !== null && page !== '') {
    paginaAtual = Math.min(totalPages, Math.max(1, parseInt(page, 10) || 1));
    inicioIdx = (paginaAtual - 1) * limiteSeguro;
  } else if (offset !== undefined && offset !== null && offset !== '') {
    inicioIdx = Math.max(0, parseInt(offset, 10) || 0);
    paginaAtual = Math.min(totalPages, Math.floor(inicioIdx / limiteSeguro) + 1);
  }

  const itens = registrosFiltrados.slice(inicioIdx, inicioIdx + limiteSeguro);
  const hasMore = inicioIdx + itens.length < total;

  let ultrassom = 0;
  let cirurgia = 0;
  let visualizados = 0;
  for (const r of registrosFiltrados) {
    if (r.tipo === 'ultrassom') ultrassom += 1;
    else cirurgia += 1;
    if (Number(r.visualizacoes || 0) > 0) visualizados += 1;
  }

  return {
    itens,
    total,
    page: paginaAtual,
    limit: limiteSeguro,
    offset: inicioIdx,
    totalPages,
    hasMore,
    resumo: {
      total,
      ultrassom,
      cirurgia,
      visualizados
    }
  };
}

/**
 * Consulta o histórico unificado no Prisma com pré-filtragem SQL + busca inteligente determinística.
 * Mantém compatibilidade com consumidores legados (`exames` e `cirurgias`) e retorna os campos
 * paginados (`itens`, `total`, `page`, `totalPages`, `resumo`, `hasMore`).
 */
async function consultarHistoricoUnificado(prisma, { usuario, query = {} }) {
  const filtroBaseUsuario = usuario.role === 'admin' ? {} : { usuarioId: usuario.id };
  const incluirConteudo = query.incluirConteudo === '1' || query.incluirConteudo === 'true';
  const tipo = normalizarTextoBusca(query.tipo || 'todos');
  const especie = normalizarTextoBusca(query.especie || 'todas');
  const entrega = normalizarTextoBusca(query.entrega || 'todos');
  const sort = normalizarTextoBusca(query.sort || 'data_desc');
  const buscaBruta = String(query.q || query.busca || '').trim();
  const clinicaId = String(query.clinicaId || '').trim();
  const statusPagamento = String(query.statusPagamento || '').trim().toUpperCase();
  const { inicio, fim } = resolverIntervaloDatas({
    periodo: query.periodo,
    dataInicio: query.dataInicio,
    dataFim: query.dataFim,
    tzOffset: query.tzOffset
  });

  const filtroEntregaSql =
    entrega === 'visualizado'
      ? { visualizacoes: { gt: 0 } }
      : entrega === 'enviado_nao_visto'
      ? { compartilhadoEm: { not: null }, visualizacoes: 0 }
      : entrega === 'nao_compartilhado'
      ? { compartilhadoEm: null }
      : {};

  const whereComum = {
    ...filtroBaseUsuario,
    ...filtroEntregaSql,
    ...(clinicaId && clinicaId !== 'todas' && clinicaId !== 'all'
      ? { clinicaParceiraId: clinicaId === 'proprio' ? null : clinicaId }
      : {}),
    ...(statusPagamento && statusPagamento !== 'TODOS' && statusPagamento !== 'ALL'
      ? { statusPagamento }
      : {}),
    ...(inicio || fim
      ? {
          criadoEm: {
            ...(inicio ? { gte: inicio } : {}),
            ...(fim ? { lte: fim } : {})
          }
        }
      : {})
  };

  const selectExame = {
    id: true,
    usuarioId: true,
    pacienteNome: true,
    pacienteEspecie: true,
    pacienteSexo: true,
    pacienteIdade: true,
    tutorNome: true,
    dataExame: true,
    imagensQtd: true,
    pdfArquivo: true,
    docxArquivo: true,
    publicToken: true,
    linkAtivo: true,
    visualizacoes: true,
    primeiraVisualizacaoEm: true,
    ultimaVisualizacaoEm: true,
    compartilhadoEm: true,
    clinicaParceiraId: true,
    clinicaParceira: { select: { id: true, nome: true } },
    valorExame: true,
    statusPagamento: true,
    criadoEm: true,
    ...(incluirConteudo ? { laudoEstruturado: true } : {})
  };

  const selectCirurgia = {
    id: true,
    usuarioId: true,
    pacienteNome: true,
    pacienteEspecie: true,
    tutorNome: true,
    procedimento: true,
    diagnostico: true,
    modeloUtilizado: true,
    possuiFoto: true,
    pdfArquivo: true,
    docxArquivo: true,
    publicToken: true,
    linkAtivo: true,
    visualizacoes: true,
    primeiraVisualizacaoEm: true,
    ultimaVisualizacaoEm: true,
    compartilhadoEm: true,
    clinicaParceiraId: true,
    clinicaParceira: { select: { id: true, nome: true } },
    valorExame: true,
    statusPagamento: true,
    criadoEm: true,
    ...(incluirConteudo ? { dadosCirurgia: true } : {})
  };

  const buscarExames = tipo !== 'cirurgia' && tipo !== 'relatorio';
  const buscarCirurgias = tipo !== 'ultrassom';

  const limiteSeguro = Math.min(LIMITE_MAXIMO, Math.max(1, parseInt(query.limit || '25', 10) || 25));
  const semFiltrosEmMemoria =
    !buscaBruta &&
    (!especie || especie === 'todas' || especie === 'all') &&
    (sort === 'data_desc' || sort === 'data_asc');

  const suportaCount =
    typeof prisma?.exameLaudo?.count === 'function' &&
    typeof prisma?.relatorioCirurgico?.count === 'function';

  // Fast-path escalável (ex: DashboardHome pedindo 5 últimos ou navegação paginada sem busca textual):
  // evita carregar todos os registros de ambas as tabelas em memória na VPS.
  if (semFiltrosEmMemoria && suportaCount) {
    const orderDirection = sort === 'data_asc' ? 'asc' : 'desc';
    const whereVisto = { ...whereComum, visualizacoes: { gt: 0 } };

    const precisaContarVistos = entrega !== 'visualizado' && entrega !== 'enviado_nao_visto';
    const [totalExames, totalCirurgias, vistosExamesRaw, vistosCirurgiasRaw] = await Promise.all([
      buscarExames ? prisma.exameLaudo.count({ where: whereComum }) : Promise.resolve(0),
      buscarCirurgias ? prisma.relatorioCirurgico.count({ where: whereComum }) : Promise.resolve(0),
      buscarExames && precisaContarVistos
        ? prisma.exameLaudo.count({ where: whereVisto })
        : Promise.resolve(0),
      buscarCirurgias && precisaContarVistos
        ? prisma.relatorioCirurgico.count({ where: whereVisto })
        : Promise.resolve(0)
    ]);

    const vistosExames = entrega === 'visualizado' ? totalExames : vistosExamesRaw;
    const vistosCirurgias = entrega === 'visualizado' ? totalCirurgias : vistosCirurgiasRaw;

    const total = totalExames + totalCirurgias;
    const totalPages = Math.max(1, Math.ceil(total / limiteSeguro));

    let paginaAtual = 1;
    let inicioIdx = 0;
    const offsetRaw = query.offset ?? query.skip;
    if (query.page !== undefined && query.page !== null && query.page !== '') {
      paginaAtual = Math.min(totalPages, Math.max(1, parseInt(query.page, 10) || 1));
      inicioIdx = (paginaAtual - 1) * limiteSeguro;
    } else if (offsetRaw !== undefined && offsetRaw !== null && offsetRaw !== '') {
      inicioIdx = Math.max(0, parseInt(offsetRaw, 10) || 0);
      paginaAtual = Math.min(totalPages, Math.floor(inicioIdx / limiteSeguro) + 1);
    }

    const janelaTake = inicioIdx + limiteSeguro;
    const [examesRaw, cirurgiasRaw] = await Promise.all([
      buscarExames && totalExames > 0
        ? prisma.exameLaudo.findMany({
            where: whereComum,
            orderBy: { criadoEm: orderDirection },
            take: janelaTake,
            select: selectExame
          })
        : Promise.resolve([]),
      buscarCirurgias && totalCirurgias > 0
        ? prisma.relatorioCirurgico.findMany({
            where: whereComum,
            orderBy: { criadoEm: orderDirection },
            take: janelaTake,
            select: selectCirurgia
          })
        : Promise.resolve([])
    ]);

    const unificados = [
      ...examesRaw.map(normalizarRegistroExame),
      ...cirurgiasRaw.map(normalizarRegistroCirurgia)
    ].sort((a, b) =>
      orderDirection === 'asc'
        ? (a.timestamp || 0) - (b.timestamp || 0)
        : (b.timestamp || 0) - (a.timestamp || 0)
    );

    const itens = unificados.slice(inicioIdx, inicioIdx + limiteSeguro);
    const hasMore = inicioIdx + itens.length < total;
    const idsPagina = new Set(itens.map((i) => i.id));
    const examesPagina = examesRaw.filter((ex) => idsPagina.has(`ex-${ex.id}`));
    const cirurgiasPagina = cirurgiasRaw.filter((cir) => idsPagina.has(`cir-${cir.id}`));

    return {
      sucesso: true,
      itens,
      total,
      page: paginaAtual,
      limit: limiteSeguro,
      offset: inicioIdx,
      totalPages,
      hasMore,
      resumo: {
        total,
        ultrassom: totalExames,
        cirurgia: totalCirurgias,
        visualizados: vistosExames + vistosCirurgias
      },
      exames: examesPagina,
      cirurgias: cirurgiasPagina
    };
  }

  const [examesRaw, cirurgiasRaw] = await Promise.all([
    buscarExames
      ? prisma.exameLaudo.findMany({
          where: whereComum,
          orderBy: { criadoEm: 'desc' },
          select: selectExame
        })
      : Promise.resolve([]),
    buscarCirurgias
      ? prisma.relatorioCirurgico.findMany({
          where: whereComum,
          orderBy: { criadoEm: 'desc' },
          select: selectCirurgia
        })
      : Promise.resolve([])
  ]);

  const unificados = [
    ...examesRaw.map(normalizarRegistroExame),
    ...cirurgiasRaw.map(normalizarRegistroCirurgia)
  ];

  const filtrados = filtrarEOrdenarHistorico(unificados, query);
  const paginado = paginarHistorico(filtrados, {
    page: query.page,
    limit: limiteSeguro,
    offset: query.offset ?? query.skip
  });

  // Mantém exames/cirurgias da página atual para retrocompatibilidade
  const idsPagina = new Set(paginado.itens.map((i) => i.id));
  const examesPagina = examesRaw.filter((ex) => idsPagina.has(`ex-${ex.id}`));
  const cirurgiasPagina = cirurgiasRaw.filter((cir) => idsPagina.has(`cir-${cir.id}`));

  return {
    sucesso: true,
    ...paginado,
    exames: examesPagina,
    cirurgias: cirurgiasPagina
  };
}

module.exports = {
  LIMITE_PADRAO,
  LIMITE_MAXIMO,
  normalizarTextoBusca,
  formatarDataBr,
  parsearBuscaInteligente,
  resolverIntervaloDatas,
  extrairJobId,
  extrairTutorCirurgia,
  normalizarRegistroExame,
  normalizarRegistroCirurgia,
  filtrarEOrdenarHistorico,
  paginarHistorico,
  consultarHistoricoUnificado
};
