const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  MAX_AUDIO_BYTES,
  obterMimeTypeAudio,
  validarArquivoAudio,
  audioParaGenerativePart
} = require('../src/ai/audio_utils');

const {
  construirPromptExtracaoAudio,
  fundirAudioComAuditoriaVisual,
  enriquecerOrigemAudioParaOrdemEfetiva,
  classificarOrgaosParaRedacao,
  construirPromptRedacaoLaudo,
  somarResumosTokens,
  gerarAnaliseUltrassomMock
} = require('../src/ai/analisador_ia');

describe('Utilitários de Áudio Multimodal (audio_utils.js)', () => {
  test('obterMimeTypeAudio resolve corretamente extensões de gravação mobile/web e uploads', () => {
    expect(obterMimeTypeAudio('gravacao.webm')).toBe('audio/webm');
    expect(obterMimeTypeAudio('iphone.m4a')).toBe('audio/mp4');
    expect(obterMimeTypeAudio('nota.mp3')).toBe('audio/mp3');
    expect(obterMimeTypeAudio('exame.wav')).toBe('audio/wav');
    expect(obterMimeTypeAudio('whatsapp.ogg')).toBe('audio/ogg');
    expect(obterMimeTypeAudio('whatsapp.opus')).toBe('audio/ogg');
    expect(obterMimeTypeAudio('gravacao.mp4')).toBe('audio/mp4');
    expect(obterMimeTypeAudio('gravador.aac')).toBe('audio/aac');
    expect(obterMimeTypeAudio('sem_extensao', 'audio/mpeg')).toBe('audio/mp3');
    expect(obterMimeTypeAudio('sem_extensao', 'video/webm;codecs=opus')).toBe('audio/webm');
    expect(obterMimeTypeAudio('sem_extensao', 'video/mp4')).toBe('audio/mp4');
    expect(obterMimeTypeAudio('desconhecido.xyz')).toBe('audio/mp4');
  });

  test('validarArquivoAudio rejeita arquivo inexistente, vazio ou acima do limite e aceita arquivo válido', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vetaro-audio-test-'));
    const vazio = path.join(tmpDir, 'vazio.webm');
    const valido = path.join(tmpDir, 'valido.webm');
    fs.writeFileSync(vazio, Buffer.alloc(0));
    fs.writeFileSync(valido, Buffer.from('conteudo-de-audio-simulado'));

    try {
      expect(validarArquivoAudio(path.join(tmpDir, 'nao_existe.webm')).valido).toBe(false);
      expect(validarArquivoAudio(vazio).valido).toBe(false);

      const resGrande = validarArquivoAudio(valido, { maxBytes: 5 });
      expect(resGrande.valido).toBe(false);
      expect(resGrande.erro).toContain('excede o limite');

      const resOk = validarArquivoAudio(valido);
      expect(resOk.valido).toBe(true);
      expect(resOk.mimeType).toBe('audio/webm');
      expect(resOk.tamanhoBytes).toBeGreaterThan(0);

      const part = audioParaGenerativePart(valido);
      expect(part.inlineData.mimeType).toBe('audio/webm');
      expect(Buffer.from(part.inlineData.data, 'base64').toString('utf8')).toBe('conteudo-de-audio-simulado');
      expect(MAX_AUDIO_BYTES).toBe(15 * 1024 * 1024);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Pipeline de Áudio Pós-Exame no Ultrassom (Etapa 1B + Fusão Determinística)', () => {
  test('construirPromptExtracaoAudio exige fidelidade absoluta e estrutura JSON esperada', () => {
    const prompt = construirPromptExtracaoAudio();
    expect(prompt).toContain('FIDELIDADE ABSOLUTA');
    expect(prompt).toContain('"transcricaoCompleta"');
    expect(prompt).toContain('"observacoesPorOrgao"');
    expect(prompt).toContain('"suspeitaClinica"');
    expect(prompt).toContain('"qualidadeAudio"');
  });

  test('fundirAudioComAuditoriaVisual preenche lacunas do paciente sem sobrescrever OCR válido do aparelho', () => {
    const { pacienteFundido } = fundirAudioComAuditoriaVisual({
      classificacaoImagens: [],
      pacienteBruto: {
        nome: 'THOR',
        especie: 'Canina',
        idade: '',
        tutor: 'Não identificado',
        historicoCastracao: ''
      },
      observacoesVeterinario: [],
      dadosAudio: {
        transcricaoCompleta: 'Paciente Thor, 6 anos, tutor Carlos, macho castrado.',
        qualidadeAudio: 'BOA',
        paciente: {
          nome: 'Rex',
          especie: 'Felina',
          idade: '6 anos',
          tutor: 'Carlos Silva',
          historicoCastracao: 'Castrado há 2 anos'
        },
        observacoesPorOrgao: []
      }
    });

    // Não sobrescreve nome e espécie já lidos do aparelho
    expect(pacienteFundido.nome).toBe('THOR');
    expect(pacienteFundido.especie).toBe('Canina');
    // Preenche lacunas vazias ou genéricas
    expect(pacienteFundido.idade).toBe('6 anos');
    expect(pacienteFundido.tutor).toBe('Carlos Silva');
    expect(pacienteFundido.historicoCastracao).toBe('Castrado há 2 anos');
  });

  test('fundirAudioComAuditoriaVisual inclui órgão citado somente no áudio e força envio para Etapa 2', () => {
    const classificacaoImagens = [
      {
        indice: 0,
        sigla: 'FIG',
        orgao: 'FÍGADO',
        statusVisual: 'NORMAL',
        medidasLidas: [],
        achadosVisuais: 'Parênquima hepático homogêneo.'
      }
    ];

    const { observacoesFundidas, metadadosAudio } = fundirAudioComAuditoriaVisual({
      classificacaoImagens,
      pacienteBruto: { nome: 'Luna', especie: 'Canina', sexo: 'Fêmea' },
      observacoesVeterinario: [],
      dadosAudio: {
        transcricaoCompleta: 'Pâncreas com dor focal à palpação e discreto edema peripancreático.',
        qualidadeAudio: 'BOA',
        suspeitaClinica: 'Pancreatite aguda',
        observacoesPorOrgao: [
          {
            orgao: 'PÂNCREAS',
            sigla: 'PANC',
            statusAudio: 'ALTERADO',
            achadosFalados: 'Dor focal à palpação e discreto edema peripancreático.'
          }
        ]
      }
    });

    expect(metadadosAudio.utilizado).toBe(true);
    expect(metadadosAudio.origemPorOrgao['PÂNCREAS'].origem).toBe('somente_audio');
    expect(metadadosAudio.orgaosComConflito).toHaveLength(0);

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens,
      paciente: { nome: 'Luna', especie: 'Canina', sexo: 'Fêmea' },
      ordemOrgaos: ['FÍGADO', 'PÂNCREAS', 'CONSIDERAÇÕES'],
      observacoesVeterinario: observacoesFundidas
    });

    const orgaosRedacaoNomes = classificacao.orgaosParaRedigir.map((o) => o.orgao);
    expect(orgaosRedacaoNomes).toContain('PÂNCREAS');
  });

  test('fundirAudioComAuditoriaVisual sinaliza conflito Áudio x Imagem sem apagar o achado visual', () => {
    const classificacaoImagens = [
      {
        indice: 0,
        sigla: 'BEX',
        orgao: 'BEXIGA',
        statusVisual: 'ALTERADO',
        medidasLidas: ['0,38 cm'],
        achadosVisuais: 'Espessamento parietal vesical e sedimento ecogênico.'
      }
    ];

    const { observacoesFundidas, contextoClinicoAudio, metadadosAudio } = fundirAudioComAuditoriaVisual({
      classificacaoImagens,
      pacienteBruto: { nome: 'Mel' },
      observacoesVeterinario: [],
      dadosAudio: {
        transcricaoCompleta: 'Bexiga de aspecto normal no exame.',
        qualidadeAudio: 'BOA',
        observacoesPorOrgao: [
          {
            orgao: 'BEXIGA',
            sigla: 'BEX',
            statusAudio: 'NORMAL',
            achadosFalados: 'Bexiga de aspecto normal.'
          }
        ]
      }
    });

    expect(metadadosAudio.orgaosComConflito).toHaveLength(1);
    expect(metadadosAudio.orgaosComConflito[0].orgao).toBe('BEXIGA');
    expect(metadadosAudio.origemPorOrgao['BEXIGA'].conflito).toBe(true);
    expect(contextoClinicoAudio.conflitosAudioImagem).toHaveLength(1);
    expect(observacoesFundidas[0].observacao).toContain('NÃO apagar achado visual');
  });

  test('fundirAudioComAuditoriaVisual degrada graciosamente quando áudio falha ou é nulo', () => {
    const resSemAudio = fundirAudioComAuditoriaVisual({
      classificacaoImagens: [],
      pacienteBruto: { nome: 'Bob' },
      observacoesVeterinario: [],
      dadosAudio: null,
      avisoAudio: null
    });
    expect(resSemAudio.metadadosAudio).toBeNull();
    expect(resSemAudio.contextoClinicoAudio).toBeNull();

    const resComAviso = fundirAudioComAuditoriaVisual({
      classificacaoImagens: [],
      pacienteBruto: { nome: 'Bob' },
      observacoesVeterinario: [],
      dadosAudio: null,
      avisoAudio: 'Áudio inaudível'
    });
    expect(resComAviso.metadadosAudio.utilizado).toBe(false);
    expect(resComAviso.metadadosAudio.aviso).toBe('Áudio inaudível');
  });

  test('somarResumosTokens mantém compatibilidade com 2 argumentos e soma Etapa 1B com 3 argumentos', () => {
    const v = { modelo: 'gemini-2.5-pro', chave: 'k1', imagensQtd: 5, promptTokens: 1000, candidatesTokens: 200, thoughtsTokens: 50, outputTokens: 250, totalTokens: 1250, custoEstimadoUsd: 0.01 };
    const r = { modelo: 'gemini-2.5-flash', chave: 'k1', imagensQtd: 0, promptTokens: 400, candidatesTokens: 150, thoughtsTokens: 0, outputTokens: 150, totalTokens: 550, custoEstimadoUsd: 0.002 };
    const a = { modelo: 'gemini-2.5-flash', chave: 'k1', imagensQtd: 0, promptTokens: 300, candidatesTokens: 100, thoughtsTokens: 0, outputTokens: 100, totalTokens: 400, custoEstimadoUsd: 0.001 };

    const dois = somarResumosTokens(v, r);
    expect(dois.totalTokens).toBe(1800);
    expect(dois.etapas.audio).toBeUndefined();

    const tres = somarResumosTokens(v, r, a);
    expect(tres.totalTokens).toBe(2200);
    expect(tres.etapas.audio).toEqual(a);
    expect(tres.custoEstimadoUsd).toBe(0.013);
  });

  test('construirPromptRedacaoLaudo incorpora contextoClinicoAudio e gerarAnaliseUltrassomMock simula metadadosAudio', () => {
    const prompt = construirPromptRedacaoLaudo({
      paciente: { nome: 'Thor' },
      orgaosParaRedigir: [],
      resumoAlteracoesExame: [],
      contextoClinicoAudio: {
        suspeitaClinica: 'Pancreatite aguda',
        observacoesGerais: 'Correlacionar com cPL.'
      }
    });
    expect(prompt).toContain('Pancreatite aguda');
    expect(prompt).toContain('Correlacionar com cPL.');

    const mockComAudio = gerarAnaliseUltrassomMock(['a.jpg'], { caminhoAudio: '/tmp/teste.webm' });
    expect(mockComAudio.metadadosAudio).toBeDefined();
    expect(mockComAudio.metadadosAudio.utilizado).toBe(true);
    expect(mockComAudio.metadadosAudio.transcricao).toContain('Thor');

    const mockSemAudio = gerarAnaliseUltrassomMock(['a.jpg'], {});
    expect(mockSemAudio.metadadosAudio).toBeUndefined();
  });

  test('statusAudio NAO_VISUALIZADO não marca órgão como ALTERADO nem entra em resumoAlteracoesExame', () => {
    const { observacoesFundidas } = fundirAudioComAuditoriaVisual({
      classificacaoImagens: [],
      pacienteBruto: { nome: 'Thor', especie: 'Canina', sexo: 'Macho' },
      observacoesVeterinario: [],
      dadosAudio: {
        transcricaoCompleta: 'Adrenais não visualizadas por intensa interposição gasosa.',
        qualidadeAudio: 'BOA',
        observacoesPorOrgao: [
          {
            orgao: 'GLÂNDULA ADRENAL',
            sigla: 'AE',
            statusAudio: 'NAO_VISUALIZADO',
            achadosFalados: 'Não visualizadas por intensa interposição gasosa.'
          }
        ]
      }
    });

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [],
      paciente: { nome: 'Thor', especie: 'Canina', sexo: 'Macho' },
      ordemOrgaos: ['ADRENAL ESQUERDA', 'CONSIDERAÇÕES'],
      observacoesVeterinario: observacoesFundidas
    });

    const adrenalItem = classificacao.orgaosParaRedigir.find((o) => o.orgao === 'ADRENAL ESQUERDA');
    expect(adrenalItem).toBeDefined();
    expect(adrenalItem.motivo).toBe('nao_visualizado');
    expect(adrenalItem.statusConsolidado).toBe('NAO_VISUALIZADO');
    expect(classificacao.resumoAlteracoesExame).toHaveLength(0);
  });

  test('statusAudio NORMAL com negação de achados não marca órgão como ALTERADO', () => {
    const { observacoesFundidas } = fundirAudioComAuditoriaVisual({
      classificacaoImagens: [
        { indice: 0, sigla: 'BEX', orgao: 'BEXIGA', statusVisual: 'NORMAL', medidasLidas: [], achadosVisuais: 'Normal.' }
      ],
      pacienteBruto: { nome: 'Luna' },
      observacoesVeterinario: [],
      dadosAudio: {
        transcricaoCompleta: 'Bexiga sem sinais de espessamento e sem líquido livre adjacente.',
        qualidadeAudio: 'BOA',
        observacoesPorOrgao: [
          {
            orgao: 'BEXIGA',
            sigla: 'BEX',
            statusAudio: 'NORMAL',
            achadosFalados: 'Sem sinais de espessamento e sem líquido livre adjacente.'
          }
        ]
      }
    });

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [
        { indice: 0, sigla: 'BEX', orgao: 'BEXIGA', statusVisual: 'NORMAL', medidasLidas: [], achadosVisuais: 'Normal.' }
      ],
      paciente: { nome: 'Luna' },
      ordemOrgaos: ['BEXIGA', 'CONSIDERAÇÕES'],
      observacoesVeterinario: observacoesFundidas
    });

    const bexigaItem = classificacao.orgaosParaRedigir.find((o) => o.orgao === 'BEXIGA');
    expect(bexigaItem).toBeDefined();
    expect(bexigaItem.motivo).toBe('observacao_veterinario');
    expect(bexigaItem.statusConsolidado).toBe('NORMAL');
    expect(classificacao.resumoAlteracoesExame).toHaveLength(0);
  });

  test('enriquecerOrigemAudioParaOrdemEfetiva mapeia sinônimos do áudio para nomes exatos do laudo', () => {
    const metaBase = {
      utilizado: true,
      origemPorOrgao: {
        'GLÂNDULA ADRENAL': { origem: 'somente_audio', conflito: false, resumoAudio: 'Não visualizadas por gás.', sigla: 'AE' },
        BEXIGA: { origem: 'audio_imagem', conflito: false, resumoAudio: 'Sedimento móvel.', sigla: 'BEX' }
      }
    };

    const enriquecido = enriquecerOrigemAudioParaOrdemEfetiva(
      metaBase,
      ['VESÍCULA URINÁRIA', 'ADRENAL ESQUERDA', 'ADRENAL DIREITA', 'FÍGADO']
    );

    expect(enriquecido.origemPorOrgao['VESÍCULA URINÁRIA']?.origem).toBe('audio_imagem');
    expect(enriquecido.origemPorOrgao['ADRENAL ESQUERDA']?.origem).toBe('somente_audio');
    expect(enriquecido.origemPorOrgao['ADRENAL DIREITA']?.origem).toBe('somente_audio');
    expect(enriquecido.origemPorOrgao['FÍGADO']).toBeUndefined();
  });
});
