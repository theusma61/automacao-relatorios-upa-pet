const { prisma } = require('../src/config/db');
const {
  normalizarOrgaoAprendizado,
  mascararMedidasParaDiff,
  extrairPadroesRecorrentesDeRegistros,
  construirBlocoPreferenciasAprendidas,
  mesclarFrasesNormalidadeComAprendizado,
  analisarEAprenderPadroesUsuario,
  atualizarPreferenciaAprendida,
  excluirPreferenciaAprendida
} = require('../src/services/aprendizado_continuo');
const {
  construirPromptRedacaoLaudo,
  construirPromptClonado,
  construirPromptPadraoVetaro
} = require('../src/ai/analisador_ia');

describe('Aprendizado Contínuo pelo Diff de Edições (laudoOriginalIA × laudo final)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('normaliza órgãos com e sem acento para a mesma chave canônica', () => {
    expect(normalizarOrgaoAprendizado('FIGADO')).toBe('FÍGADO');
    expect(normalizarOrgaoAprendizado('FÍGADO')).toBe('FÍGADO');
    expect(normalizarOrgaoAprendizado('VESICULA BILIAR')).toBe('VESÍCULA BILIAR');
    expect(normalizarOrgaoAprendizado('RE')).toBe('RIM ESQUERDO');
    expect(normalizarOrgaoAprendizado('bexiga urinária')).toBe('BEXIGA');
  });

  test('limiar de ocorrências por exames distintos: 1 ignorado, 2 em observação, 3+ ativa; mesmo jobId conta 1x', () => {
    const reg1 = {
      jobId: 'ultra_1',
      orgao: 'BEXIGA',
      iaDisseNormal: false,
      textoAntes: 'Conteúdo anecogênico homogêneo, sem sedimentos.',
      textoDepois: 'Conteúdo anecoico homogêneo, sem sedimentos.',
      criadoEm: new Date('2026-12-01T10:00:00Z')
    };

    // 1 exame -> ainda não vira padrão
    expect(extrairPadroesRecorrentesDeRegistros([reg1]).length).toBe(0);

    // Mesmo jobId repetido não infla contagem
    expect(extrairPadroesRecorrentesDeRegistros([reg1, { ...reg1 }]).length).toBe(0);

    // 2 exames distintos -> EM_OBSERVACAO
    const reg2 = { ...reg1, jobId: 'ultra_2', criadoEm: new Date('2026-12-02T10:00:00Z') };
    const obs2 = extrairPadroesRecorrentesDeRegistros([reg1, reg2]);
    const termObs = obs2.find((p) => p.categoria === 'TERMINOLOGIA' && p.padraoDepois === 'anecoico');
    expect(termObs).toBeDefined();
    expect(termObs.ocorrencias).toBe(2);
    expect(termObs.status).toBe('EM_OBSERVACAO');

    // 3 exames distintos -> ATIVA automaticamente (consolidando acentuação FIGADO / FÍGADO)
    const reg3 = {
      jobId: 'ultra_3',
      orgao: 'BEXIGA',
      iaDisseNormal: false,
      textoAntes: 'Lúmen com líquido anecogênico límpido.',
      textoDepois: 'Lúmen com líquido anecoico límpido.',
      criadoEm: new Date('2026-12-03T10:00:00Z')
    };
    const ativas3 = extrairPadroesRecorrentesDeRegistros([reg1, reg2, reg3]);
    const termAtiva = ativas3.find((p) => p.categoria === 'TERMINOLOGIA' && p.padraoDepois === 'anecoico');
    expect(termAtiva).toBeDefined();
    expect(termAtiva.ocorrencias).toBe(3);
    expect(termAtiva.status).toBe('ATIVA');
    expect(termAtiva.jobsEvidencia).toEqual(['ultra_1', 'ultra_2', 'ultra_3']);
  });

  test('consolida troca terminológica recorrente em órgãos variados como GERAL e evita duplicata por órgão', () => {
    const registros = [
      {
        jobId: 'ultra_g1',
        orgao: 'BEXIGA',
        iaDisseNormal: false,
        textoAntes: 'Conteúdo anecogênico homogêneo.',
        textoDepois: 'Conteúdo anecoico homogêneo.'
      },
      {
        jobId: 'ultra_g2',
        orgao: 'VESICULA BILIAR',
        iaDisseNormal: false,
        textoAntes: 'Conteúdo anecogênico e límpido.',
        textoDepois: 'Conteúdo anecoico e límpido.'
      },
      {
        jobId: 'ultra_g3',
        orgao: 'RIM ESQUERDO',
        iaDisseNormal: false,
        textoAntes: 'Pelve com conteúdo anecogênico discreto.',
        textoDepois: 'Pelve com conteúdo anecoico discreto.'
      },
      {
        jobId: 'ultra_g4',
        orgao: 'BEXIGA',
        iaDisseNormal: false,
        textoAntes: 'Conteúdo anecogênico com grumos.',
        textoDepois: 'Conteúdo anecoico com grumos.'
      }
    ];

    const padroes = extrairPadroesRecorrentesDeRegistros(registros);
    const termos = padroes.filter((p) => p.categoria === 'TERMINOLOGIA' && p.padraoDepois === 'anecoico');
    expect(termos).toHaveLength(1);
    expect(termos[0].orgao).toBe('GERAL');
    expect(termos[0].ocorrencias).toBe(4);
    expect(termos[0].status).toBe('ATIVA');
  });

  test('mascara medidas e bloqueia inversão de polaridade clínica ou falsos normais', () => {
    expect(mascararMedidasParaDiff('Medindo 0,32 cm e 1,20 x 0,80 cm')).toBe('Medindo <MED> e <MED>');

    // Troca apenas de medidas não gera preferência
    const apenasMedidas = [
      { jobId: 'm1', orgao: 'RIM ESQUERDO', iaDisseNormal: false, textoAntes: 'Medindo 3,20 cm.', textoDepois: 'Medindo 3,45 cm.' },
      { jobId: 'm2', orgao: 'RIM ESQUERDO', iaDisseNormal: false, textoAntes: 'Medindo 4,10 cm.', textoDepois: 'Medindo 4,32 cm.' },
      { jobId: 'm3', orgao: 'RIM ESQUERDO', iaDisseNormal: false, textoAntes: 'Medindo 2,80 cm.', textoDepois: 'Medindo 3,05 cm.' }
    ];
    expect(extrairPadroesRecorrentesDeRegistros(apenasMedidas)).toEqual([]);

    // Inversão de polaridade clínica (normoespessas -> espessadas / sem -> com) nunca vira preferência
    const polaridade = [
      { jobId: 'p1', orgao: 'BEXIGA', iaDisseNormal: false, textoAntes: 'Paredes normoespessas, sem sedimentos.', textoDepois: 'Paredes espessadas, com sedimentos.' },
      { jobId: 'p2', orgao: 'BEXIGA', iaDisseNormal: false, textoAntes: 'Paredes normoespessas, sem sedimentos.', textoDepois: 'Paredes espessadas, com sedimentos.' },
      { jobId: 'p3', orgao: 'BEXIGA', iaDisseNormal: false, textoAntes: 'Paredes normoespessas, sem sedimentos.', textoDepois: 'Paredes espessadas, com sedimentos.' }
    ];
    expect(extrairPadroesRecorrentesDeRegistros(polaridade)).toEqual([]);

    // Edição marcada como falso normal (iaDisseNormal: true) não polui terminologia nem frase normal
    const falsoNormal = [
      { jobId: 'fn1', orgao: 'BEXIGA', iaDisseNormal: true, textoAntes: 'Conteúdo anecogênico normal.', textoDepois: 'Conteúdo anecoico com lama espessa.' },
      { jobId: 'fn2', orgao: 'BEXIGA', iaDisseNormal: true, textoAntes: 'Conteúdo anecogênico normal.', textoDepois: 'Conteúdo anecoico com lama espessa.' },
      { jobId: 'fn3', orgao: 'BEXIGA', iaDisseNormal: true, textoAntes: 'Conteúdo anecogênico normal.', textoDepois: 'Conteúdo anecoico com lama espessa.' }
    ];
    const resFn = extrairPadroesRecorrentesDeRegistros(falsoNormal);
    expect(resFn.filter((p) => p.categoria !== 'DIAG_DIF')).toEqual([]);
  });

  test('detecta padrões de diagDif (substituição, adição em órgão alterado, omissão e caixa)', () => {
    const registros = [
      // Substituição recorrente em BEXIGA
      { jobId: 'd1', orgao: 'BEXIGA', diagDifAntes: 'CISTITE', diagDifDepois: 'CISTITE BACTERIANA' },
      { jobId: 'd2', orgao: 'BEXIGA', diagDifAntes: 'CISTITE, SEDIMENTO', diagDifDepois: 'CISTITE BACTERIANA, SEDIMENTO' },
      { jobId: 'd3', orgao: 'BEXIGA', diagDifAntes: 'CISTITE', diagDifDepois: 'CISTITE BACTERIANA' },
      // Adição recorrente de termo quando já havia diagDif em FÍGADO (acento variado)
      { jobId: 'da1', orgao: 'FIGADO', diagDifAntes: 'HEPATOPATIA', diagDifDepois: 'HEPATOPATIA, ESTEATOSE HEPÁTICA' },
      { jobId: 'da2', orgao: 'FÍGADO', diagDifAntes: 'COLANGIOPATIA', diagDifDepois: 'COLANGIOPATIA, ESTEATOSE HEPÁTICA' },
      { jobId: 'da3', orgao: 'FÍGADO', diagDifAntes: 'HIPERPLASIA NODULAR', diagDifDepois: 'HIPERPLASIA NODULAR, ESTEATOSE HEPÁTICA' },
      // Preferência por capitalização normal em vez de CAIXA ALTA
      { jobId: 'dc1', orgao: 'BAÇO', diagDifAntes: 'ESPLENOMEGALIA REACIONAL', diagDifDepois: 'Esplenomegalia reacional' },
      { jobId: 'dc2', orgao: 'RINS', diagDifAntes: 'NEFROPATIA CRÔNICA', diagDifDepois: 'Nefropatia crônica' },
      { jobId: 'dc3', orgao: 'VESÍCULA BILIAR', diagDifAntes: 'LAMA BILIAR', diagDifDepois: 'Lama biliar' },
      // Omissão recorrente de diagDif em BAÇO
      { jobId: 'do1', orgao: 'BAÇO', diagDifAntes: 'ESPLENITE', diagDifDepois: '' },
      { jobId: 'do2', orgao: 'BAÇO', diagDifAntes: 'HIPERPLASIA', diagDifDepois: '' },
      { jobId: 'do3', orgao: 'BAÇO', diagDifAntes: 'CONGESTÃO', diagDifDepois: '' }
    ];

    const padroes = extrairPadroesRecorrentesDeRegistros(registros);

    expect(padroes.some((p) =>
      p.subtipo === 'DIAG_DIF_SUBSTITUICAO' && p.orgao === 'BEXIGA' && p.padraoDepois === 'CISTITE BACTERIANA' && p.status === 'ATIVA'
    )).toBe(true);

    expect(padroes.some((p) =>
      p.subtipo === 'DIAG_DIF_ADICIONADO' && p.orgao === 'FÍGADO' && p.padraoDepois === 'ESTEATOSE HEPÁTICA' && p.status === 'ATIVA'
    )).toBe(true);

    expect(padroes.some((p) =>
      p.subtipo === 'DIAG_DIF_CAIXA' && p.orgao === 'GERAL' && p.status === 'ATIVA'
    )).toBe(true);

    expect(padroes.some((p) =>
      p.subtipo === 'DIAG_DIF_OMITIR' && p.orgao === 'BAÇO' && p.status === 'ATIVA'
    )).toBe(true);
  });

  test('detecta padronização de DESCRICAO_NORMAL ignorando medidas e ajustes de descrição (adição/remoção)', () => {
    const registros = [
      {
        jobId: 'n1',
        orgao: 'BAÇO',
        iaDisseNormal: false,
        textoAntes: 'Baço em topografia habitual, parênquima homogêneo.',
        textoDepois: 'Baço preservado em topografia habitual, contornos finos e ecotextura homogênea.'
      },
      {
        jobId: 'n2',
        orgao: 'BAÇO',
        iaDisseNormal: false,
        textoAntes: 'Em topografia habitual, dimensões mantidas.',
        textoDepois: 'Baço preservado em topografia habitual, contornos finos e ecotextura homogênea.'
      },
      {
        jobId: 'n3',
        orgao: 'BAÇO',
        iaDisseNormal: false,
        textoAntes: 'Baço normal e homogêneo.',
        textoDepois: 'Baço preservado em topografia habitual, contornos finos e ecotextura homogênea.'
      },
      // Ajuste de descrição (adição de cláusula em órgão alterado)
      {
        jobId: 'adj1',
        orgao: 'VESÍCULA BILIAR',
        iaDisseNormal: false,
        textoAntes: 'Paredes espessadas com presença de lama biliar.',
        textoDepois: 'Paredes espessadas com presença de lama biliar móvel ao decúbito.'
      },
      {
        jobId: 'adj2',
        orgao: 'VESÍCULA BILIAR',
        iaDisseNormal: false,
        textoAntes: 'Discreta quantidade de lama biliar.',
        textoDepois: 'Discreta quantidade de lama biliar móvel ao decúbito.'
      },
      {
        jobId: 'adj3',
        orgao: 'VESÍCULA BILIAR',
        iaDisseNormal: false,
        textoAntes: 'Conteúdo com lama biliar ecogênica.',
        textoDepois: 'Conteúdo com lama biliar ecogênica móvel ao decúbito.'
      },
      // Remoção recorrente de trecho
      {
        jobId: 'del1',
        orgao: 'ESTÔMAGO',
        iaDisseNormal: false,
        textoAntes: 'Paredes espessadas medindo 0,62 cm, conteúdo alimentar moderado sem corpo estranho evidente.',
        textoDepois: 'Paredes espessadas medindo 0,62 cm, conteúdo alimentar moderado.'
      },
      {
        jobId: 'del2',
        orgao: 'ESTÔMAGO',
        iaDisseNormal: false,
        textoAntes: 'Mucosa gástrica irregular medindo 0,58 cm, sem corpo estranho evidente.',
        textoDepois: 'Mucosa gástrica irregular medindo 0,58 cm.'
      },
      {
        jobId: 'del3',
        orgao: 'ESTÔMAGO',
        iaDisseNormal: false,
        textoAntes: 'Espessamento parietal focal, sem corpo estranho evidente.',
        textoDepois: 'Espessamento parietal focal.'
      }
    ];

    const padroes = extrairPadroesRecorrentesDeRegistros(registros);
    expect(padroes.some((p) =>
      p.categoria === 'DESCRICAO_NORMAL' && p.orgao === 'BAÇO' && p.status === 'ATIVA'
    )).toBe(true);
    expect(padroes.some((p) =>
      p.subtipo === 'ADICAO_DESCRICAO' && p.orgao === 'VESÍCULA BILIAR' && p.padraoDepois.includes('móvel ao decúbito') && p.status === 'ATIVA'
    )).toBe(true);
    expect(padroes.some((p) =>
      p.subtipo === 'REMOCAO_DESCRICAO' && p.orgao === 'ESTÔMAGO' && p.padraoAntes.includes('sem corpo estranho evidente') && p.status === 'ATIVA'
    )).toBe(true);
  });

  test('construirBlocoPreferenciasAprendidas e mesclarFrasesNormalidadeComAprendizado injetam regras nos prompts', () => {
    const prefs = [
      {
        id: 'p1',
        categoria: 'TERMINOLOGIA',
        orgao: 'GERAL',
        instrucaoPrompt: 'Prefira o termo "anecoico" em vez de "anecogênico" em todos os órgãos.',
        instrucaoCustom: 'Sempre usar "anecoico" em vez de "anecogênico".',
        ocorrencias: 5,
        status: 'ATIVA'
      },
      {
        id: 'p2',
        categoria: 'DESCRICAO_NORMAL',
        orgao: 'BAÇO',
        padraoDepois: 'Baço preservado, contornos regulares e ecotextura homogênea.',
        instrucaoPrompt: 'Quando "BAÇO" estiver confirmado como NORMAL...',
        ocorrencias: 4,
        status: 'ATIVA'
      },
      {
        id: 'p3',
        categoria: 'DIAG_DIF',
        orgao: 'ESTÔMAGO',
        instrucaoPrompt: 'Regra de estômago pausada.',
        ocorrencias: 3,
        status: 'PAUSADA'
      },
      {
        id: 'p4',
        categoria: 'TERMINOLOGIA',
        orgao: 'RINS',
        instrucaoPrompt: 'Regra em observação ainda não deve entrar.',
        ocorrencias: 2,
        status: 'EM_OBSERVACAO'
      }
    ];

    expect(construirBlocoPreferenciasAprendidas([])).toBe('');

    const bloco = construirBlocoPreferenciasAprendidas(prefs, {
      orgaosAlvo: ['BEXIGA', 'BAÇO']
    });
    expect(bloco).toContain('PREFERÊNCIAS APRENDIDAS DO VETERINÁRIO');
    expect(bloco).toContain('Sempre usar "anecoico" em vez de "anecogênico".');
    expect(bloco).toContain('[BAÇO]');
    expect(bloco).not.toContain('Regra de estômago pausada');
    expect(bloco).not.toContain('Regra em observação');
    expect(bloco).toContain('NUNCA omita ou atenue uma alteração real');

    const frasesMescladas = mesclarFrasesNormalidadeComAprendizado(
      { BEXIGA: 'Frase bexiga original' },
      prefs
    );
    expect(frasesMescladas.BEXIGA).toBe('Frase bexiga original');
    expect(frasesMescladas['BAÇO']).toBe('Baço preservado, contornos regulares e ecotextura homogênea.');
    expect(frasesMescladas.BACO).toBe('Baço preservado, contornos regulares e ecotextura homogênea.');

    const promptRedacao = construirPromptRedacaoLaudo({
      paciente: { nome: 'Luna', especie: 'Felina' },
      orgaosParaRedigir: [{ orgao: 'BAÇO', motivo: 'alterado_ou_suspeito', statusConsolidado: 'ALTERADO', imagensDoOrgao: [], obsDoOrgao: [] }],
      preferenciasAprendidas: prefs
    });
    expect(promptRedacao).toContain('Sempre usar "anecoico"');

    const promptClonado = construirPromptClonado(
      { sequenciaOrgaos: [{ orgao: 'BEXIGA', textoPadraoNormal: 'Normal' }] },
      'Vetaro',
      'Dra. Teste',
      { preferenciasAprendidas: prefs }
    );
    expect(promptClonado).toContain('Sempre usar "anecoico"');

    const promptPadrao = construirPromptPadraoVetaro('Vetaro', 'Dra. Teste', {
      preferenciasAprendidas: prefs
    });
    expect(promptPadrao).toContain('Sempre usar "anecoico"');
  });

  test('analisarEAprenderPadroesUsuario preserva statusManual (PAUSADA/IGNORADA) e CRUD isola tenant por usuarioId', async () => {
    const telemetriaRows = [
      { jobId: 'u1', orgao: 'BEXIGA', iaDisseNormal: false, textoAntes: 'Conteúdo anecogênico.', textoDepois: 'Conteúdo anecoico.', criadoEm: new Date('2026-12-01') },
      { jobId: 'u2', orgao: 'BEXIGA', iaDisseNormal: false, textoAntes: 'Conteúdo anecogênico.', textoDepois: 'Conteúdo anecoico.', criadoEm: new Date('2026-12-02') },
      { jobId: 'u3', orgao: 'BEXIGA', iaDisseNormal: false, textoAntes: 'Conteúdo anecogênico.', textoDepois: 'Conteúdo anecoico.', criadoEm: new Date('2026-12-03') },
      { jobId: 'u4', orgao: 'BAÇO', iaDisseNormal: false, textoAntes: 'Baço normal.', textoDepois: 'Baço preservado em topografia habitual com ecotextura homogênea.', criadoEm: new Date('2026-12-04') },
      { jobId: 'u5', orgao: 'BAÇO', iaDisseNormal: false, textoAntes: 'Baço normal.', textoDepois: 'Baço preservado em topografia habitual com ecotextura homogênea.', criadoEm: new Date('2026-12-05') },
      { jobId: 'u6', orgao: 'BAÇO', iaDisseNormal: false, textoAntes: 'Baço normal.', textoDepois: 'Baço preservado em topografia habitual com ecotextura homogênea.', criadoEm: new Date('2026-12-06') }
    ];

    prisma.telemetriaEdicaoLaudo = prisma.telemetriaEdicaoLaudo || { findMany: jest.fn() };
    prisma.preferenciaAprendidaLaudo = prisma.preferenciaAprendidaLaudo || {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn()
    };

    jest.spyOn(prisma.telemetriaEdicaoLaudo, 'findMany').mockResolvedValue(telemetriaRows);
    jest.spyOn(prisma.preferenciaAprendidaLaudo, 'findMany').mockResolvedValue([
      {
        id: 'pref_manual',
        usuarioId: 'vet_1',
        chavePadrao: 'TERMINOLOGIA::BEXIGA::anecogenico=>anecoico',
        status: 'PAUSADA',
        statusManual: true,
        ativadaEm: null
      }
    ]);

    const upsertCalls = [];
    jest.spyOn(prisma.preferenciaAprendidaLaudo, 'upsert').mockImplementation(async (args) => {
      upsertCalls.push(args);
      return {
        id: args.where.usuarioId_chavePadrao.chavePadrao,
        ...args.create,
        ...(args.update || {})
      };
    });
    jest.spyOn(prisma.preferenciaAprendidaLaudo, 'deleteMany').mockResolvedValue({ count: 0 });

    const resumo = await analisarEAprenderPadroesUsuario('vet_1');
    expect(resumo.totalRegistrosAnalisados).toBe(6);

    const callManual = upsertCalls.find((c) => c.where.usuarioId_chavePadrao.chavePadrao === 'TERMINOLOGIA::BEXIGA::anecogenico=>anecoico');
    expect(callManual).toBeDefined();
    expect(callManual.update.status).toBeUndefined(); // statusManual preservado

    const callAuto = upsertCalls.find((c) => c.where.usuarioId_chavePadrao.chavePadrao.startsWith('DESCRICAO_NORMAL::BAÇO::'));
    expect(callAuto).toBeDefined();
    expect(callAuto.update.status).toBe('ATIVA');
    expect(resumo.novasAtivadas.some((n) => n.orgao === 'BAÇO')).toBe(true);

    // Tenant isolation no atualizar / excluir
    jest.spyOn(prisma.preferenciaAprendidaLaudo, 'findFirst').mockResolvedValue(null);
    await expect(atualizarPreferenciaAprendida('outro_usuario', 'pref_manual', { status: 'ATIVA' }))
      .rejects.toThrow(/não encontrada/i);
    await expect(excluirPreferenciaAprendida('outro_usuario', 'pref_manual'))
      .rejects.toThrow(/não encontrada/i);
  });
});
