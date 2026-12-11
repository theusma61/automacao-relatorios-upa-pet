const {
  obterModoPipelineUltrassom,
  construirPromptAuditoriaVisual,
  construirBlocoObservacoesVeterinario,
  classificarOrgaosParaRedacao,
  construirPromptRedacaoLaudo,
  mesclarLaudoComNormalidadeBackend,
  imagemPertenceAoOrgao,
  detectarRegressaoParaNormalidade,
  ehFraseExclusaoOuNaoVisualizacao,
  sanitizarTextoRedacaoLaudo,
  garantirMedidasNoTextoNormal,
  sanitizarDadosPaciente,
  obterGuiaSemiologiaUltrassom,
  reconciliarLaudoComOrdemOrgaos,
  ordenarImagensCanonicamente,
  somarResumosTokens
} = require('../src/ai/analisador_ia');

describe('Pipeline em 2 Etapas (Auditoria Visual Pura -> Backend -> Redação)', () => {
  const prevModo = process.env.US_PIPELINE_MODO;

  afterEach(() => {
    if (prevModo === undefined) delete process.env.US_PIPELINE_MODO;
    else process.env.US_PIPELINE_MODO = prevModo;
  });

  test('obterModoPipelineUltrassom usa "duas_etapas" como padrão e aceita rollback seguro via US_PIPELINE_MODO=legado', () => {
    delete process.env.US_PIPELINE_MODO;
    expect(obterModoPipelineUltrassom()).toBe('duas_etapas');

    process.env.US_PIPELINE_MODO = 'legado';
    expect(obterModoPipelineUltrassom()).toBe('legado');

    process.env.US_PIPELINE_MODO = 'SINGLE_PASS';
    expect(obterModoPipelineUltrassom()).toBe('legado');

    // Override explícito por opção tem precedência sobre env
    expect(obterModoPipelineUltrassom({ modoPipeline: 'duas_etapas' })).toBe('duas_etapas');
  });

  test('Etapa 1 (construirPromptAuditoriaVisual) não contém frases prontas de normalidade, exige cobertura de 0 a N-1 e evita conflito com array laudo', () => {
    const blocoObsEtapa1 = construirBlocoObservacoesVeterinario(
      [{ index: 2, orgao: 'Fígado', sigla: 'FIG', observacao: 'Nódulo hipoecogênico de 1,2 cm' }],
      { somenteAuditoriaVisual: true }
    );
    const prompt = construirPromptAuditoriaVisual(blocoObsEtapa1, 14);
    expect(prompt).toContain('REGRA DE OURO (PRECISÃO VISUAL E ALTA SENSIBILIDADE CLÍNICA)');
    expect(prompt).toContain('"statusVisual": "NORMAL | SUSPEITO | ALTERADO | NAO_VISUALIZADO"');
    expect(prompt).toContain('ecogenicidadeEcotextura');
    expect(prompt).toContain('contornosParedes');
    expect(prompt).toContain('conteudoLesoes');
    expect(prompt).toContain('suspeitasDiagnosticas');
    expect(prompt).toContain('numeradas de 0 a 13');
    expect(prompt).toContain('Nódulo hipoecogênico de 1,2 cm');
    // Não deve mencionar array "laudo" nas observações da Etapa 1 nem frases prontas de normalidade
    expect(prompt).not.toContain('array "laudo"');
    expect(prompt).not.toContain('REFERÊNCIA DE ESTILO POR ÓRGÃO');
    expect(prompt).not.toContain('Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas');
  });

  test('classificarOrgaosParaRedacao resolve normais estáticos no Backend no padrão próprio do médico e envia alterados/suspeitos e normais com medidas para a Etapa 2', () => {
    const estiloClinicoClonado = {
      usarDiagDifSeparado: true,
      omitirOrgaosSexoOposto: true,
      sequenciaOrgaos: [
        { orgao: 'BEXIGA', textoPadraoNormal: 'Vesícula urinária com repleção adequada, parede normoespessa (0,18 cm) e conteúdo anecogênico.' },
        { orgao: 'RIM ESQUERDO', textoPadraoNormal: 'Rim esquerdo preservado, medindo 4,10 cm.' },
        { orgao: 'ALÇAS INTESTINAIS', textoPadraoNormal: 'Paredes normoespessas em duodeno (X,XX cm) e jejuno (X,XX cm).' },
        { orgao: 'BAÇO', textoPadraoNormal: 'Baço em topografia habitual, dimensões e ecotextura preservadas no padrão da Dra. Maria.' },
        { orgao: 'FÍGADO', textoPadraoNormal: 'Fígado normodimensionado, parênquima homogêneo no padrão da Dra. Maria.' },
        { orgao: 'GLÂNDULA ADRENAL', textoPadraoNormal: 'Adrenais preservadas.', textoQuandoNaoVisualizada: 'Glândulas adrenais não visibilizadas no exame.' },
        { orgao: 'PROSTATA', textoPadraoNormal: 'Próstata preservada.' },
        { orgao: 'CONSIDERAÇÕES', textoPadraoNormal: 'Correlacionar com clínica.' }
      ]
    };

    const classificacaoImagens = [
      {
        indice: 0,
        sigla: 'BEX',
        orgao: 'BEXIGA',
        medidasLidas: ['1 D 0,34 cm'],
        ecogenicidadeEcotextura: 'conteúdo anecogênico com pontilhado ecogênico suspenso',
        contornosParedes: 'parede espessada medindo 0,34 cm',
        conteudoLesoes: 'material celular suspenso sem sombra',
        achadosVisuais: 'Espessamento parietal vesical (0,34 cm) com sedimentúria moderada.',
        statusVisual: 'ALTERADO'
      },
      {
        indice: 1,
        sigla: 'RE',
        orgao: 'RIM ESQUERDO',
        medidasLidas: ['1 D 4,85 cm'],
        achadosVisuais: 'Rim esquerdo de aspecto normal, medindo 4,85 cm.',
        statusVisual: 'NORMAL'
      },
      {
        indice: 2,
        sigla: 'DUO',
        orgao: 'ALÇAS INTESTINAIS',
        medidasLidas: ['0,26 cm'],
        achadosVisuais: 'Duodeno com estratificação preservada.',
        statusVisual: 'NORMAL'
      },
      {
        indice: 3,
        sigla: 'JJ',
        orgao: 'ALÇAS INTESTINAIS',
        medidasLidas: ['0,23 cm'],
        achadosVisuais: 'Jejuno com estratificação preservada.',
        statusVisual: 'NORMAL'
      },
      {
        indice: 4,
        sigla: 'BACO',
        orgao: 'BAÇO',
        medidasLidas: [],
        achadosVisuais: 'Parênquima esplênico homogêneo, bordos afilados.',
        statusVisual: 'NORMAL'
      },
      {
        indice: 5,
        sigla: 'FIG',
        orgao: 'FÍGADO',
        medidasLidas: [],
        achadosVisuais: 'Parênquima hepático discretamente mais ecogênico que o baço.',
        statusVisual: 'SUSPEITO'
      }
    ];

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens,
      paciente: { nome: 'Mel', sexo: 'Fêmea', especie: 'Canina' },
      ordemOrgaos: estiloClinicoClonado.sequenciaOrgaos.map((o) => o.orgao),
      estiloClinico: estiloClinicoClonado,
      frasesNormalidade: {},
      observacoesVeterinario: []
    });

    // PROSTATA deve ser omitida para Fêmea
    expect(classificacao.ordemEfetiva).not.toContain('PROSTATA');

    // RIM ESQUERDO (1 medida -> substituição literal no Backend), BAÇO (normal estático) e GLÂNDULA ADRENAL resolvidos no Backend
    const nomesBackend = classificacao.orgaosResolvidosBackend.map((o) => o.orgao);
    expect(nomesBackend).toEqual(['RIM ESQUERDO', 'BAÇO', 'GLÂNDULA ADRENAL']);
    expect(classificacao.orgaosResolvidosBackend[0].texto).toBe(
      'Rim esquerdo preservado, medindo 4,85 cm.'
    );
    expect(classificacao.orgaosResolvidosBackend[0].origem).toBe('backend_normal_medida_unica');
    expect(classificacao.orgaosResolvidosBackend[1].texto).toBe(
      'Baço em topografia habitual, dimensões e ecotextura preservadas no padrão da Dra. Maria.'
    );
    expect(classificacao.orgaosResolvidosBackend[2].texto).toBe(
      'Glândulas adrenais não visibilizadas no exame.'
    );

    // BEXIGA (ALTERADO), FÍGADO (SUSPEITO), ALÇAS INTESTINAIS (múltiplas medidas), CONSIDERAÇÕES vão para Etapa 2
    const mapaRedigir = new Map(classificacao.orgaosParaRedigir.map((o) => [o.orgao, o.motivo]));
    expect(mapaRedigir.get('BEXIGA')).toBe('alterado_ou_suspeito');
    expect(mapaRedigir.get('FÍGADO')).toBe('alterado_ou_suspeito');
    expect(mapaRedigir.get('ALÇAS INTESTINAIS')).toBe('normal_com_medidas');
    expect(mapaRedigir.get('CONSIDERAÇÕES')).toBe('consideracoes');
  });

  test('inclui órgãos reprodutivos automaticamente antes de CONSIDERAÇÕES (padrão Vetaro e template clonado de sexo oposto)', () => {
    // 1) Padrão Vetaro (ordemOrgaos vazia): Fêmea com piometra em UTERO
    const classificacaoFemea = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'UTERO',
          orgao: 'ÚTERO',
          medidasLidas: ['1 D 2,40 cm'],
          achadosVisuais: 'Cornos uterinos distendidos por conteúdo anecogênico celular.',
          suspeitasDiagnosticas: 'PIOMETRA / MUCOMETRA',
          statusVisual: 'ALTERADO'
        }
      ],
      paciente: { nome: 'Nina', sexo: 'Fêmea', especie: 'Canina' },
      ordemOrgaos: [],
      estiloClinico: null
    });

    const idxUtero = classificacaoFemea.ordemEfetiva.indexOf('ÚTERO');
    const idxCons = classificacaoFemea.ordemEfetiva.indexOf('CONSIDERAÇÕES');
    expect(idxUtero).toBeGreaterThan(-1);
    expect(idxUtero).toBeLessThan(idxCons);
    expect(classificacaoFemea.resumoAlteracoesExame.some((r) => r.orgao === 'ÚTERO')).toBe(true);
    expect(classificacaoFemea.orgaosParaRedigir.some((o) => o.orgao === 'ÚTERO' && o.motivo === 'alterado_ou_suspeito')).toBe(true);

    // 2) Template clonado de MACHO usado em FÊMEA castrada (OSH)
    const classificacaoCastrada = classificarOrgaosParaRedacao({
      classificacaoImagens: [],
      paciente: { nome: 'Belinha', sexo: 'Fêmea', especie: 'Canina', historicoCastracao: 'Castrada / OSH' },
      ordemOrgaos: ['BEXIGA', 'PROSTATA', 'CONSIDERAÇÕES'],
      estiloClinico: { omitirOrgaosSexoOposto: true, sequenciaOrgaos: [] }
    });

    expect(classificacaoCastrada.ordemEfetiva).not.toContain('PROSTATA');
    expect(classificacaoCastrada.ordemEfetiva).toContain('ÚTERO');
    expect(classificacaoCastrada.ordemEfetiva).toContain('OVÁRIOS');
    expect(classificacaoCastrada.ordemEfetiva.indexOf('ÚTERO')).toBeLessThan(
      classificacaoCastrada.ordemEfetiva.indexOf('CONSIDERAÇÕES')
    );
    expect(classificacaoCastrada.orgaosParaRedigir.find((o) => o.orgao === 'ÚTERO')?.motivo).toBe('historico_castracao');

    // 3) Macho com próstata alterada e testículos separados
    const classificacaoMacho = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        { indice: 0, sigla: 'PTT', orgao: 'PROSTATA', medidasLidas: ['3,80 cm'], achadosVisuais: 'Próstata aumentada e heterogênea', statusVisual: 'ALTERADO' },
        { indice: 1, sigla: 'TE', orgao: 'TESTICULO ESQUERDO', medidasLidas: [], achadosVisuais: 'Nódulo hipoecogênico em testículo esquerdo', statusVisual: 'ALTERADO' },
        { indice: 2, sigla: 'TD', orgao: 'TESTICULO DIREITO', medidasLidas: [], achadosVisuais: 'Testículo direito homogêneo', statusVisual: 'NORMAL' }
      ],
      paciente: { nome: 'Rex', sexo: 'Macho', especie: 'Canina' },
      ordemOrgaos: []
    });

    expect(classificacaoMacho.ordemEfetiva).toContain('PROSTATA');
    expect(classificacaoMacho.ordemEfetiva).toContain('TESTICULO ESQUERDO');
    expect(classificacaoMacho.ordemEfetiva).toContain('TESTICULO DIREITO');
    // Testículo esquerdo alterado não contamina testículo direito normal
    const itemTE = classificacaoMacho.orgaosParaRedigir.find((o) => o.orgao === 'TESTICULO ESQUERDO');
    const itemTD = classificacaoMacho.orgaosParaRedigir.find((o) => o.orgao === 'TESTICULO DIREITO');
    expect(itemTE?.statusConsolidado).toBe('ALTERADO');
    expect(itemTD?.statusConsolidado).toBe('NORMAL');
  });

  test('imagemPertenceAoOrgao separa VESÍCULA URINÁRIA vs VESÍCULA BILIAR, isola órgãos pareados e aceita siglas compostas', () => {
    // Bexiga como "VESÍCULA URINÁRIA" não pode colidir com "VESÍCULA BILIAR"
    expect(imagemPertenceAoOrgao({ sigla: 'VB', orgao: 'VESICULA BILIAR' }, 'VESÍCULA URINÁRIA')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'BEX', orgao: 'VESICULA URINARIA' }, 'VESICULA BILIAR')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'BEX', orgao: 'BEXIGA' }, 'VESÍCULA URINÁRIA')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'VB', orgao: 'VESÍCULA BILIAR' }, 'VESICULA BILIAR')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'COLEDOCO', orgao: 'DUCTO COLEDOCO' }, 'VESICULA BILIAR')).toBe(true);

    // Órgãos pareados separados não sofrem contaminação cruzada
    expect(imagemPertenceAoOrgao({ sigla: 'AE', orgao: 'ADRENAL ESQUERDA' }, 'ADRENAL DIREITA')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'AD', orgao: 'ADRENAL DIREITA' }, 'ADRENAL ESQUERDA')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'AE', orgao: 'ADRENAL ESQUERDA' }, 'GLÂNDULA ADRENAL')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'TE', orgao: 'TESTICULO ESQUERDO' }, 'TESTICULO DIREITO')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'OE', orgao: 'OVARIO ESQUERDO' }, 'OVARIO DIREITO')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'DUO', orgao: 'DUODENO' }, 'CÓLON')).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'DUO', orgao: 'DUODENO' }, 'ALÇAS INTESTINAIS')).toBe(true);

    // Siglas compostas ("BACO/BEX", "B / R") e linfonodos
    expect(imagemPertenceAoOrgao({ sigla: 'BACO/BEX', orgao: '' }, 'BAÇO')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'BACO/BEX', orgao: '' }, 'BEXIGA')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'LN', orgao: 'LINFONODO' }, 'CAVIDADE ABDOMINAL')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'LN', orgao: 'LINFONODO' }, 'CAVIDADE ABDOMINAL', { temTopicoLinfonodos: true })).toBe(false);
    expect(imagemPertenceAoOrgao({ sigla: 'LN', orgao: 'LINFONODO' }, 'LINFONODOS')).toBe(true);
  });

  test('captura imagens órfãs alteradas (ex: massa/estrutura extra) e observações órfãs antes de CONSIDERAÇÕES', () => {
    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'BACO',
          orgao: 'BAÇO',
          medidasLidas: [],
          achadosVisuais: 'Baço homogêneo',
          statusVisual: 'NORMAL'
        },
        {
          indice: 1,
          sigla: 'MASSA',
          orgao: 'MASSA RETROPERITONEAL',
          medidasLidas: ['4,20 cm x 3,10 cm'],
          achadosVisuais: 'Formação heterogênea retroperitoneal de 4,20 x 3,10 cm.',
          suspeitasDiagnosticas: 'NEOPLASIA RETROPERITONEAL',
          statusVisual: 'ALTERADO'
        }
      ],
      paciente: { nome: 'Bob', sexo: 'Macho' },
      ordemOrgaos: ['BAÇO', 'CONSIDERAÇÕES'],
      frasesNormalidade: { BACO: 'Baço normal.' }
    });

    expect(classificacao.ordemEfetiva).toEqual(['BAÇO', 'MASSA RETROPERITONEAL', 'CONSIDERAÇÕES']);
    expect(classificacao.orgaosParaRedigir.some((o) => o.orgao === 'MASSA RETROPERITONEAL' && o.motivo === 'alterado_ou_suspeito')).toBe(true);
    expect(classificacao.resumoAlteracoesExame.some((r) => r.orgao === 'MASSA RETROPERITONEAL')).toBe(true);
  });

  test('NAO_VISUALIZADO explícito e órgãos parenquimatosos sem foto não recebem frase de normalidade no Backend; órgãos de exclusão sem foto resolvem normalmente', () => {
    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'FIG',
          orgao: 'FÍGADO',
          medidasLidas: [],
          achadosVisuais: 'Interposição gasosa impediu avaliação adequada do parênquima hepático.',
          statusVisual: 'NAO_VISUALIZADO'
        }
      ],
      paciente: { nome: 'Toby', sexo: 'Macho' },
      ordemOrgaos: ['FÍGADO', 'BAÇO', 'PANCREAS', 'CAVIDADE ABDOMINAL', 'CONSIDERAÇÕES'],
      estiloClinico: null
    });

    const resolvidos = new Map(classificacao.orgaosResolvidosBackend.map((o) => [o.orgao, o.origem]));
    const redigir = new Map(classificacao.orgaosParaRedigir.map((o) => [o.orgao, o.motivo]));

    // FÍGADO (explicitamente NAO_VISUALIZADO) e BAÇO (sem foto) vão para Etapa 2 como nao_visualizado
    expect(redigir.get('FÍGADO')).toBe('nao_visualizado');
    expect(redigir.get('BAÇO')).toBe('nao_visualizado');
    expect(resolvidos.has('FÍGADO')).toBe(false);
    expect(resolvidos.has('BAÇO')).toBe(false);

    // PANCREAS e CAVIDADE ABDOMINAL (órgãos de exclusão sem foto) resolvem direto no Backend
    expect(resolvidos.get('PANCREAS')).toBe('backend_normal_sem_foto');
    expect(resolvidos.get('CAVIDADE ABDOMINAL')).toBe('backend_normal_sem_foto');
  });

  test('bexiga NORMAL sem caliper mas com pouca repleção segue para Etapa 2 em vez de fixar repleção adequada', () => {
    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'BEX',
          orgao: 'BEXIGA',
          medidasLidas: ['nenhuma'],
          contornosParedes: 'Pouca repleção líquida, paredes fisiologicamente pregueadas.',
          achadosVisuais: 'Bexiga com pouca repleção.',
          statusVisual: 'NORMAL'
        }
      ],
      paciente: { nome: 'Lola', sexo: 'Fêmea' },
      ordemOrgaos: ['BEXIGA']
    });

    expect(classificacao.orgaosResolvidosBackend).toHaveLength(0);
    expect(classificacao.orgaosParaRedigir[0].motivo).toBe('normal_com_medidas');
  });

  test('observação do veterinário de alteração força Etapa 2 + entra em resumoAlteracoesExame; observação de normalidade não força ALTERADO', () => {
    // 1) Observação descrevendo alteração
    const classifAlt = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        { indice: 0, sigla: 'BACO', orgao: 'BAÇO', medidasLidas: [], achadosVisuais: 'Homogêneo', statusVisual: 'NORMAL' }
      ],
      paciente: { nome: 'Thor', sexo: 'Macho' },
      ordemOrgaos: ['BAÇO'],
      estiloClinico: null,
      frasesNormalidade: { BACO: 'Baço normal padrão.' },
      observacoesVeterinario: [
        { index: 0, orgao: 'Baço', sigla: 'BACO', observacao: 'Pequeno nódulo hipoecogênico em cauda esplênica' }
      ]
    });

    expect(classifAlt.orgaosResolvidosBackend).toHaveLength(0);
    expect(classifAlt.orgaosParaRedigir).toHaveLength(1);
    expect(classifAlt.orgaosParaRedigir[0].motivo).toBe('alterado_ou_suspeito');
    expect(classifAlt.orgaosParaRedigir[0].statusConsolidado).toBe('ALTERADO');
    expect(classifAlt.resumoAlteracoesExame[0].achados.join(' ')).toContain('Pequeno nódulo hipoecogênico');

    // 2) Observação confirmando normalidade/artefato
    const classifNorm = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        { indice: 0, sigla: 'BEX', orgao: 'BEXIGA', medidasLidas: [], achadosVisuais: 'Bexiga com repleção adequada', statusVisual: 'NORMAL' }
      ],
      paciente: { nome: 'Thor', sexo: 'Macho' },
      ordemOrgaos: ['BEXIGA'],
      estiloClinico: null,
      observacoesVeterinario: [
        { index: 0, orgao: 'Bexiga', sigla: 'BEX', observacao: 'Artefato de reverberação, parede normal sem sedimentos' }
      ]
    });

    expect(classifNorm.orgaosResolvidosBackend).toHaveLength(0);
    expect(classifNorm.orgaosParaRedigir[0].motivo).toBe('observacao_veterinario');
    expect(classifNorm.orgaosParaRedigir[0].statusConsolidado).toBe('NORMAL');
    expect(classifNorm.resumoAlteracoesExame).toHaveLength(0);
  });

  test('mesclarLaudoComNormalidadeBackend impede regressão exata e parcial (com troca de medida) preservando diagDif da Etapa 1', () => {
    const textoNormalFigado = 'Fígado normodimensionado, parênquima homogêneo no padrão da Dra. Maria.';
    const textoNormalRim = 'Rim esquerdo preservado, contornos regulares, medindo 4,10 cm.';
    const classificacao = {
      ordemEfetiva: ['BAÇO', 'FÍGADO', 'RIM ESQUERDO'],
      orgaosResolvidosBackend: [
        { orgao: 'BAÇO', texto: 'Baço normal padrão.', diagDif: '' }
      ],
      orgaosParaRedigir: [
        {
          orgao: 'FÍGADO',
          motivo: 'alterado_ou_suspeito',
          statusConsolidado: 'ALTERADO',
          textoPadraoNormal: textoNormalFigado,
          imagensDoOrgao: [
            {
              achadosVisuais: 'Parênquima hepático difusamente hiperecogênico com atenuação posterior do feixe.',
              suspeitasDiagnosticas: 'HEPATOPATIA REACIONAL, LIPIDOSE HEPÁTICA',
              medidasLidas: []
            }
          ],
          obsDoOrgao: []
        },
        {
          orgao: 'RIM ESQUERDO',
          motivo: 'alterado_ou_suspeito',
          statusConsolidado: 'ALTERADO',
          textoPadraoNormal: textoNormalRim,
          imagensDoOrgao: [
            {
              achadosVisuais: 'Perda de diferenciação córticomedular com córtex hiperecogênico.',
              suspeitasDiagnosticas: 'NEFROPATIA CRÔNICA',
              medidasLidas: ['4,85 cm']
            }
          ],
          obsDoOrgao: []
        }
      ],
      resumoAlteracoesExame: []
    };

    // Etapa 2 devolve frase normal exata no FÍGADO e frase normal apenas trocando medida no RIM ESQUERDO
    const laudoEtapa2ComRegressao = [
      { orgao: 'FÍGADO', texto: textoNormalFigado, diagDif: '' },
      { orgao: 'RIM ESQUERDO', texto: 'Rim esquerdo preservado, contornos regulares, medindo 4,85 cm.', diagDif: '' }
    ];

    const final = mesclarLaudoComNormalidadeBackend(classificacao, laudoEtapa2ComRegressao);
    expect(final).toHaveLength(3);
    expect(final[0].texto).toBe('Baço normal padrão.');
    expect(final[1].texto).toContain('hiperecogênico');
    expect(final[1].diagDif).toBe('HEPATOPATIA REACIONAL, LIPIDOSE HEPÁTICA');
    expect(final[2].texto).toContain('Perda de diferenciação córticomedular');
    expect(final[2].diagDif).toBe('NEFROPATIA CRÔNICA');

    // Não deve sinalizar falso positivo quando a Etapa 2 descreveu corretamente a alteração
    expect(
      detectarRegressaoParaNormalidade(
        'Rim esquerdo apresentando perda de diferenciação córticomedular e córtex hiperecogênico, medindo 4,85 cm.',
        textoNormalRim
      )
    ).toBe(false);
  });

  test('fallback quando Etapa 2 falha (laudoEtapa2 vazio) nunca vaza X,XX cm, medida antiga clonada ou órgão intacto em castrado', () => {
    const classificacao = {
      ordemEfetiva: ['RIM ESQUERDO', 'ALÇAS INTESTINAIS', 'ÚTERO', 'FÍGADO', 'CONSIDERAÇÕES'],
      orgaosResolvidosBackend: [],
      historicoCastracao: 'Castrada / OSH',
      resumoAlteracoesExame: [{ orgao: 'BAÇO', status: 'ALTERADO', achados: ['Esplenomegalia'] }],
      orgaosParaRedigir: [
        {
          orgao: 'RIM ESQUERDO',
          motivo: 'normal_com_medidas',
          statusConsolidado: 'NORMAL',
          textoPadraoNormal: 'Rim esquerdo preservado, medindo 4,10 cm.',
          imagensDoOrgao: [{ medidasLidas: ['1 D 5,22 cm'], statusVisual: 'NORMAL' }],
          obsDoOrgao: []
        },
        {
          orgao: 'ALÇAS INTESTINAIS',
          motivo: 'normal_com_medidas',
          statusConsolidado: 'NORMAL',
          textoPadraoNormal: 'Paredes normoespessas em duodeno (X,XX cm) e jejuno (X,XX cm).',
          imagensDoOrgao: [{ medidasLidas: ['0,31 cm', '0,28 cm'], statusVisual: 'NORMAL' }],
          obsDoOrgao: []
        },
        {
          orgao: 'ÚTERO',
          motivo: 'historico_castracao',
          statusConsolidado: 'NAO_VISUALIZADO',
          textoPadraoNormal: 'Útero em topografia habitual com dimensões preservadas.',
          imagensDoOrgao: [],
          obsDoOrgao: []
        },
        {
          orgao: 'FÍGADO',
          motivo: 'nao_visualizado',
          statusConsolidado: 'NAO_VISUALIZADO',
          textoPadraoNormal: 'Fígado normodimensionado.',
          imagensDoOrgao: [{ achadosVisuais: 'Interposição gasosa', statusVisual: 'NAO_VISUALIZADO' }],
          obsDoOrgao: []
        },
        {
          orgao: 'CONSIDERAÇÕES',
          motivo: 'consideracoes',
          statusConsolidado: 'NAO_VISUALIZADO',
          textoPadraoNormal: 'Acompanhamento de rotina.',
          imagensDoOrgao: [],
          obsDoOrgao: []
        }
      ]
    };

    const final = mesclarLaudoComNormalidadeBackend(classificacao, []);
    const porOrgao = new Map(final.map((i) => [i.orgao, i.texto]));

    // Substitui 4,10 cm pela medida real 5,22 cm (sem vazar medida antiga)
    expect(porOrgao.get('RIM ESQUERDO')).toContain('5,22 cm');
    expect(porOrgao.get('RIM ESQUERDO')).not.toContain('4,10');
    // Remove placeholders X,XX cm sem vazar
    expect(porOrgao.get('ALÇAS INTESTINAIS')).not.toMatch(/X[,.]XX/i);
    expect(porOrgao.get('ALÇAS INTESTINAIS')).toContain('0,31 cm');
    // Histórico de castração nunca imprime útero intacto normal
    expect(porOrgao.get('ÚTERO')).toMatch(/castra[çc][aã]o|OSH/i);
    expect(porOrgao.get('ÚTERO')).not.toContain('dimensões preservadas');
    // Não visualizado informa motivo sem declarar normalidade
    expect(porOrgao.get('FÍGADO')).toMatch(/n[aã]o.*visualiz/i);
    expect(porOrgao.get('FÍGADO')).toContain('Interposição gasosa');
    // Considerações menciona alterações quando resumoAlteracoesExame não é vazio
    expect(porOrgao.get('CONSIDERAÇÕES')).toMatch(/altera[çc][õo]es/i);
  });

  test('construirPromptRedacaoLaudo escapa \\n corretamente, omite textoReferenciaNormalMedico em alterados sem subitens e inclui regras de estilo clonado', () => {
    const promptSemSub = construirPromptRedacaoLaudo({
      paciente: { nome: 'Luna', especie: 'Felina', sexo: 'Fêmea' },
      orgaosParaRedigir: [
        {
          orgao: 'BEXIGA',
          motivo: 'alterado_ou_suspeito',
          statusConsolidado: 'ALTERADO',
          imagensDoOrgao: [{ sigla: 'BEX', medidasLidas: ['0,22 cm'], achadosVisuais: 'Parede espessada', statusVisual: 'ALTERADO' }],
          obsDoOrgao: [],
          textoPadraoNormal: 'FRASE_NORMAL_QUE_NAO_DEVE_ANCORAR'
        }
      ],
      resumoAlteracoesExame: [{ orgao: 'BEXIGA', status: 'ALTERADO', achados: ['Parede espessada'] }],
      nomeClinica: 'Clínica Vet',
      identificacaoProfissional: 'Dra. Ana',
      usarEstiloClonado: true,
      estiloClinico: { usarDiagDifSeparado: false, usarSubitensComTraco: false, usarObsItalico: true }
    });

    expect(promptSemSub).toContain('PROIBIÇÃO ABSOLUTA DE REGRESSÃO À NORMALIDADE');
    expect(promptSemSub).toContain('NÃO utilize o campo "diagDif"');
    expect(promptSemSub).toContain('"\\nObs.: ..."');
    expect(promptSemSub).not.toContain('FRASE_NORMAL_QUE_NAO_DEVE_ANCORAR');

    const promptComSub = construirPromptRedacaoLaudo({
      paciente: { nome: 'Luna', especie: 'Felina', sexo: 'Fêmea' },
      orgaosParaRedigir: [],
      resumoAlteracoesExame: [],
      usarEstiloClonado: true,
      estiloClinico: { usarSubitensComTraco: true }
    });
    expect(promptComSub).toContain('PRESERVE AS QUEBRAS DE LINHA E OS TRAÇOS ("\\n- ")');
  });

  test('reconciliarLaudoComOrdemOrgaos ordena de forma insensível a acentos e preserva alterações renais como sinal da medular', () => {
    const laudo = [
      { orgao: 'CONSIDERAÇÕES', texto: 'Acompanhar.', diagDif: '' },
      { orgao: 'GLANDULA ADRENAL', texto: 'Não visualizadas.', diagDif: '' },
      { orgao: 'RIM ESQUERDO', texto: 'Sinal da medular evidente, medindo 4,20 cm.', diagDif: '' },
      { orgao: 'RIM DIREITO', texto: 'Normal, medindo 4,30 cm.', diagDif: '' }
    ];
    const reconciliado = reconciliarLaudoComOrdemOrgaos(
      laudo,
      ['RINS', 'GLÂNDULA ADRENAL', 'CONSIDERAÇÕES'],
      {}
    );

    expect(reconciliado.map((i) => i.orgao)).toEqual(['RINS', 'GLANDULA ADRENAL', 'CONSIDERAÇÕES']);
    expect(reconciliado[0].texto).toContain('Sinal da medular evidente');
  });

  test('ordenarImagensCanonicamente aplica fallback por nome de arquivo quando classificacaoImagens não identifica a foto', () => {
    const caminhos = ['/tmp/foto_fig.jpg', '/tmp/foto_bex.jpg'];
    const ordenados = ordenarImagensCanonicamente(caminhos, [], ['foto_bex.jpg', 'foto_fig.jpg']);
    expect(ordenados).toEqual(['/tmp/foto_bex.jpg', '/tmp/foto_fig.jpg']);
  });

  test('GLANDULA ADRENAL sem foto não alucina morfologia normal quando o perfil tem frase de adrenal visualizada', () => {
    const fraseAdrenalVisualizada = 'Apresenta dimensões e formato anatômicos preservados, contornos regulares, parênquima homogêneo e normoecogenico.';
    expect(ehFraseExclusaoOuNaoVisualizacao(fraseAdrenalVisualizada)).toBe(false);
    expect(ehFraseExclusaoOuNaoVisualizacao('Não visualizadas.')).toBe(true);
    expect(ehFraseExclusaoOuNaoVisualizacao('Ausência de líquido livre, sem alterações evidentes em linfonodos abdominais.')).toBe(true);

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [],
      paciente: { nome: 'Tom Tom', sexo: 'Macho', especie: 'Felina' },
      ordemOrgaos: ['GLANDULA ADRENAL', 'CAVIDADE ABDOMINAL'],
      frasesNormalidade: {
        'GLANDULA ADRENAL': fraseAdrenalVisualizada,
        'CAVIDADE ABDOMINAL': 'Ausência de liquido livre, sem alterações evidentes em linfonodos abdominais.'
      }
    });

    const adrenal = classificacao.orgaosResolvidosBackend.find((o) => o.orgao === 'GLANDULA ADRENAL');
    expect(adrenal).toBeDefined();
    expect(adrenal.texto).toBe('Não visualizadas.');
    expect(adrenal.origem).toBe('backend_nao_visualizado');
  });

  test('sanitizarTextoRedacaoLaudo corrige início minúsculo, repetição de órgão e vazamento de valores de referência', () => {
    expect(
      sanitizarTextoRedacaoLaudo('urinária com moderado grau de repleção, paredes íntegras.', 'BEXIGA')
    ).toBe('Em topografia habitual, com moderado grau de repleção, paredes íntegras.');

    expect(
      sanitizarTextoRedacaoLaudo(
        'Estômago apresentando discreto espessamento difuso da parede, aferida em 0,38 cm (valor de referência para felinos de até 0,36 cm).',
        'ESTOMAGO'
      )
    ).toBe('Apresentando discreto espessamento difuso da parede, aferida em 0,38 cm.');

    expect(
      sanitizarTextoRedacaoLaudo(
        'apresentando estratificação parietal preservada, aferido em até 0,31 cm (limite fisiológico de até 0,26 cm), sem obstrução.',
        'ALÇAS INTESTINAIS'
      )
    ).toBe('Apresentando estratificação parietal preservada, aferido em até 0,31 cm, sem obstrução.');
  });

  test('sanitizarDadosPaciente converte nomes em CAIXA ALTA do Mindray para Title Case preservando preposições', () => {
    const p1 = sanitizarDadosPaciente({ nome: 'TOM TOM', tutor: 'MARIA APARECIDA DE SOUZA', especie: 'Felina', sexo: 'Macho' });
    expect(p1.nome).toBe('Tom Tom');
    expect(p1.tutor).toBe('Maria Aparecida de Souza');

    // Nomes já formatados não são alterados
    const p2 = sanitizarDadosPaciente({ nome: 'Thor (Teste Local)', tutor: 'Dra. Maria', especie: 'Canina', sexo: 'Macho' });
    expect(p2.nome).toBe('Thor (Teste Local)');
    expect(p2.tutor).toBe('Dra. Maria');
  });

  test('tópico combinado ÚTERO / OVÁRIOS agrupa OE, OD, CUE e ÚTERO sem duplicar tópico ÚTERO', () => {
    expect(imagemPertenceAoOrgao({ sigla: 'OE', orgao: 'OVARIO ESQUERDO' }, 'ÚTERO / OVÁRIOS')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'OD', orgao: 'OVARIO DIREITO' }, 'ÚTERO / OVÁRIOS')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'CUE', orgao: 'UTERO' }, 'ÚTERO / OVÁRIOS')).toBe(true);
    expect(imagemPertenceAoOrgao({ sigla: 'UTERO', orgao: 'ÚTERO' }, 'ÚTERO / OVÁRIOS')).toBe(true);

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        { indice: 0, sigla: 'OE', orgao: 'OVARIO ESQUERDO', medidasLidas: ['0,61 cm', '1,10 cm'], achadosVisuais: 'Ovário esquerdo normal', statusVisual: 'NORMAL' },
        { indice: 1, sigla: 'OD', orgao: 'OVARIO DIREITO', medidasLidas: ['0,64 cm', '0,91 cm'], achadosVisuais: 'Ovário direito normal', statusVisual: 'NORMAL' },
        { indice: 2, sigla: 'CUE', orgao: 'ÚTERO', medidasLidas: ['0,99 cm'], achadosVisuais: 'Corno uterino dilatado com conteúdo anecogênico', statusVisual: 'ALTERADO' }
      ],
      paciente: { nome: 'Minnie', sexo: 'Fêmea', especie: 'Canina' },
      ordemOrgaos: ['BEXIGA', 'ÚTERO / OVÁRIOS', 'CAVIDADE ABDOMINAL']
    });

    // Não deve criar segundo tópico "ÚTERO"
    expect(classificacao.ordemEfetiva).toEqual(['BEXIGA', 'ÚTERO / OVÁRIOS', 'CAVIDADE ABDOMINAL']);
    const topicoRepro = classificacao.orgaosParaRedigir.find((o) => o.orgao === 'ÚTERO / OVÁRIOS');
    expect(topicoRepro).toBeDefined();
    expect(topicoRepro.imagensDoOrgao).toHaveLength(3);
    expect(topicoRepro.motivo).toBe('alterado_ou_suspeito');
  });

  test('garantirMedidasNoTextoNormal e mesclarLaudoComNormalidadeBackend impedem sumiço de medidas em órgãos normais sem placeholder', () => {
    const infoRim = {
      orgao: 'RIM ESQUERDO',
      motivo: 'normal_com_medidas',
      imagensDoOrgao: [{ sigla: 'RE', medidasLidas: ['1 Dist 4.34 cm'], statusVisual: 'NORMAL' }]
    };
    expect(
      garantirMedidasNoTextoNormal(
        'Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas. Parênquima homogêneo.',
        infoRim
      )
    ).toBe(
      'Localizado em topografia habitual, com contornos regulares, superficie lisa e dimensões preservadas, medindo aproximadamente 4,34 cm. Parênquima homogêneo.'
    );

    // Não duplica se a Etapa 2 já incluiu a medida
    expect(
      garantirMedidasNoTextoNormal(
        'Localizado em topografia habitual, dimensões preservadas, medindo aproximadamente 4,34 cm.',
        infoRim
      )
    ).toBe('Localizado em topografia habitual, dimensões preservadas, medindo aproximadamente 4,34 cm.');

    // Múltiplos segmentos intestinais (DUO e CD) sem placeholder
    const infoAlcas = {
      orgao: 'ALÇAS INTESTINAIS',
      motivo: 'normal_com_medidas',
      imagensDoOrgao: [
        { sigla: 'DUO', medidasLidas: ['1 Dist 0.22 cm'], statusVisual: 'NORMAL' },
        { sigla: 'CD', medidasLidas: ['1 Dist 0.09 cm'], statusVisual: 'NORMAL' }
      ]
    };
    const textoAlcas = garantirMedidasNoTextoNormal(
      'Segmentos parcialmente visibilizados, paredes normoespessas. Estratificação parietal preservada.',
      infoAlcas
    );
    expect(textoAlcas).toContain('0,22 cm em duodeno');
    expect(textoAlcas).toContain('0,09 cm em cólon descendente');

    // Integração completa via mesclarLaudoComNormalidadeBackend
    const final = mesclarLaudoComNormalidadeBackend(
      {
        ordemEfetiva: ['BEXIGA'],
        orgaosResolvidosBackend: [],
        orgaosParaRedigir: [
          {
            orgao: 'BEXIGA',
            motivo: 'normal_com_medidas',
            statusConsolidado: 'NORMAL',
            imagensDoOrgao: [{ sigla: 'BEX', medidasLidas: ['1 Dist 0.08 cm'], statusVisual: 'NORMAL' }],
            obsDoOrgao: [],
            textoPadraoNormal: 'Em topografia habitual. Paredes normoespessas, com margens internas regulares.'
          }
        ]
      },
      [{ orgao: 'BEXIGA', texto: 'Em topografia habitual. Paredes normoespessas, com margens internas regulares.', diagDif: '' }]
    );
    expect(final[0].texto).toContain('0,08 cm');
  });

  test('obterGuiaSemiologiaUltrassom contém cortes felinos calibrados, referência de pâncreas e inspeção visual de parede vesical e diferenciação renal', () => {
    const guia = obterGuiaSemiologiaUltrassom();
    expect(guia).toContain('ATENÇÃO VISUAL SEM CALIPER');
    expect(guia).toContain('DIFERENCIAÇÃO CÓRTICOMEDULAR E ASSIMETRIA');
    expect(guia).toContain('ATENÇÃO A ANOTAÇÕES INTERNAS/AMARELAS NA TELA');
    expect(guia).toContain('COMPARAÇÃO OBRIGATÓRIA COM O BAÇO DO MESMO EXAME');
    expect(guia).toContain('céu estrelado');
    expect(guia).toContain('porte mini/toy');
    expect(guia).toContain('HIDRONEFROSE / DILATAÇÃO PIÉLICA');
    expect(guia).toContain('INSPEÇÃO DO LÚMEN (LAMA BILIAR)');
    expect(guia).toContain('1,0–2,0 cm de comprimento');
    expect(guia).toContain('> 0,40 cm (gato');
    expect(guia).toContain('> 0,30 cm (gato');
    expect(guia).toContain('CALIBRAÇÃO ANTI-FALSO-POSITIVO NO TGI');
    expect(guia).toContain('NÃO invente esteatite ou pancreatite');
  });

  test('cálculos renais (UROLITO RD / UROLITO RE) e biliares (CALC VB) nunca vazam para BEXIGA e ordenam junto ao órgão anatômico', () => {
    const imgUrolitoRD = { indice: 1, sigla: 'UROLITO RD', orgao: 'RIM DIREITO', medidasLidas: ['0,31 cm'], achadosVisuais: 'Cálculo em pelve renal direita', statusVisual: 'ALTERADO' };
    const imgUrolitoSomenteSigla = { indice: 2, sigla: 'UROLITO', orgao: 'RIM DIREITO', medidasLidas: ['0,31 cm'], achadosVisuais: 'Nefrolitíase direita', statusVisual: 'ALTERADO' };
    const imgCalcVB = { indice: 3, sigla: 'CALC VB', orgao: 'VESICULA BILIAR', medidasLidas: ['0,25 cm'], achadosVisuais: 'Colelitíase', statusVisual: 'ALTERADO' };
    const imgUrolitoBex = { indice: 4, sigla: 'UROLITO', orgao: 'BEXIGA', medidasLidas: ['0,40 cm'], achadosVisuais: 'Urólito vesical', statusVisual: 'ALTERADO' };

    expect(imagemPertenceAoOrgao(imgUrolitoRD, 'BEXIGA')).toBe(false);
    expect(imagemPertenceAoOrgao(imgUrolitoRD, 'RIM DIREITO')).toBe(true);
    expect(imagemPertenceAoOrgao(imgUrolitoSomenteSigla, 'BEXIGA')).toBe(false);
    expect(imagemPertenceAoOrgao(imgUrolitoSomenteSigla, 'RIM DIREITO')).toBe(true);
    expect(imagemPertenceAoOrgao(imgCalcVB, 'BEXIGA')).toBe(false);
    expect(imagemPertenceAoOrgao(imgCalcVB, 'VESICULA BILIAR')).toBe(true);
    expect(imagemPertenceAoOrgao(imgUrolitoBex, 'BEXIGA')).toBe(true);

    // No fluxo completo, BEXIGA normal não recebe o cálculo de UROLITO RD
    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        { indice: 0, sigla: 'BEX', orgao: 'BEXIGA', medidasLidas: ['0,05 cm'], achadosVisuais: 'Bexiga normal', statusVisual: 'NORMAL' },
        imgUrolitoRD,
        { indice: 2, sigla: 'RE', orgao: 'RIM ESQUERDO', medidasLidas: ['2,31 cm'], achadosVisuais: 'Atrofia renal', statusVisual: 'ALTERADO' },
        { indice: 3, sigla: 'RD', orgao: 'RIM DIREITO', medidasLidas: ['3,97 cm'], achadosVisuais: 'Rim direito 3,97 cm', statusVisual: 'NORMAL' }
      ],
      paciente: { nome: 'Tom', sexo: 'Macho', especie: 'Felina' },
      ordemOrgaos: ['BEXIGA', 'RIM ESQUERDO', 'RIM DIREITO']
    });

    const itemBex = classificacao.orgaosParaRedigir.find((o) => o.orgao === 'BEXIGA');
    const itemRD = classificacao.orgaosParaRedigir.find((o) => o.orgao === 'RIM DIREITO');
    expect(itemBex.statusConsolidado).toBe('NORMAL');
    expect(itemBex.imagensDoOrgao).toHaveLength(1);
    expect(itemRD.statusConsolidado).toBe('ALTERADO');
    expect(itemRD.imagensDoOrgao).toHaveLength(2);

    // Ordenação canônica coloca UROLITO RD junto a RD (depois de RE), não ao lado de BEX
    const caminhos = ['/tmp/bex.jpg', '/tmp/urolito_rd.jpg', '/tmp/re.jpg', '/tmp/rd.jpg'];
    const ordenados = ordenarImagensCanonicamente(caminhos, [
      { indice: 0, sigla: 'BEX', orgao: 'BEXIGA' },
      { indice: 1, sigla: 'UROLITO RD', orgao: 'RIM DIREITO' },
      { indice: 2, sigla: 'RE', orgao: 'RIM ESQUERDO' },
      { indice: 3, sigla: 'RD', orgao: 'RIM DIREITO' }
    ]);
    expect(ordenados).toEqual(['/tmp/bex.jpg', '/tmp/re.jpg', '/tmp/urolito_rd.jpg', '/tmp/rd.jpg']);
  });

  test('somarResumosTokens consolida entrada, saída, total e custo das duas etapas', () => {
    const visao = {
      modelo: 'gemini-3.8-flash',
      chave: 'CHAVE FREE',
      imagensQtd: 12,
      promptTokens: 8000,
      candidatesTokens: 1200,
      thoughtsTokens: 0,
      outputTokens: 1200,
      totalTokens: 9200,
      custoEstimadoUsd: 0.0105
    };
    const redacao = {
      modelo: 'gemini-3.8-flash',
      chave: 'CHAVE FREE',
      imagensQtd: 0,
      promptTokens: 1500,
      candidatesTokens: 600,
      thoughtsTokens: 0,
      outputTokens: 600,
      totalTokens: 2100,
      custoEstimadoUsd: 0.00338
    };

    const consolidado = somarResumosTokens(visao, redacao);
    expect(consolidado.promptTokens).toBe(9500);
    expect(consolidado.outputTokens).toBe(1800);
    expect(consolidado.totalTokens).toBe(11300);
    expect(consolidado.custoEstimadoUsd).toBe(0.01388);
    expect(consolidado.etapas.visao).toEqual(visao);
    expect(consolidado.etapas.redacao).toEqual(redacao);
  });
});
