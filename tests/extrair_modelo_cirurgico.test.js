const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  extrairModeloCirurgicoDeRelatorio,
  normalizarModeloExtraido
} = require('../src/ai/analisador_cirurgia');

describe('Extração de Modelo Cirúrgico a partir de Relatório', () => {
  const prevAllowMock = process.env.ALLOW_LOCAL_AI_MOCK;
  const prevBaseUrl = process.env.APP_BASE_URL;

  beforeAll(() => {
    process.env.ALLOW_LOCAL_AI_MOCK = 'true';
    process.env.APP_BASE_URL = 'http://localhost:3000';
  });

  afterAll(() => {
    if (prevAllowMock === undefined) delete process.env.ALLOW_LOCAL_AI_MOCK;
    else process.env.ALLOW_LOCAL_AI_MOCK = prevAllowMock;
    if (prevBaseUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevBaseUrl;
  });

  test('normalizarModeloExtraido limpa duplicatas de sinônimos e aplica limites', () => {
    const res = normalizarModeloExtraido({
      nome: '  Cistotomia com Cistolitotomia  ',
      procedimento: 'Cistotomia terapêutica',
      diagnosticoPreCirurgico: 'Urolitíase vesical',
      sinonimos: ['cistotomia', 'CISTOTOMIA', 'urólito', '  pedra na bexiga  ', ''],
      descricaoProcedimento: 'Linha 1\r\n\r\nLinha 2',
      evolucaoConsideracoes: 'Recuperação estável.'
    });

    expect(res.nome).toBe('Cistotomia com Cistolitotomia');
    expect(res.procedimento).toBe('Cistotomia terapêutica');
    expect(res.sinonimos).toEqual(['cistotomia', 'urólito', 'pedra na bexiga']);
    expect(res.descricaoProcedimento).toBe('Linha 1\n\nLinha 2');
  });

  test('rejeita chamada sem arquivo e sem texto mínimo', async () => {
    await expect(
      extrairModeloCirurgicoDeRelatorio(null, 'fake-key', { textoRelatorio: 'curto' })
    ).rejects.toThrow(/mínimo 20 caracteres/i);
  });

  test('extrai modelo estruturado em modo simulação local a partir de texto colado', async () => {
    const texto = [
      'PROCEDIMENTO: Herniorrafia Umbilical',
      'DIAGNÓSTICO PRÉ-CIRÚRGICO: Hérnia umbilical redutível',
      'DESCRIÇÃO DO PROCEDIMENTO CIRÚRGICO: Paciente posicionado em decúbito dorsal, antissepsia em três ciclos com clorexidina degermante e alcoólica. Incisão elíptica sobre o anel herniário, redução do conteúdo e rafia muscular com nylon 2-0 em padrão Sultan.',
      'EVOLUÇÃO E CONSIDERAÇÕES: Recuperação anestésica tranquila, alta no mesmo dia.'
    ].join('\n');

    const resultado = await extrairModeloCirurgicoDeRelatorio(null, '', {
      textoRelatorio: texto,
      usarMockLocal: true,
      req: { headers: { host: 'localhost:3000' } }
    });

    expect(resultado.modoSimulado).toBe(true);
    expect(resultado.modelo.nome).toBe('Herniorrafia Umbilical');
    expect(resultado.modelo.diagnosticoPreCirurgico).toContain('Hérnia umbilical');
    expect(resultado.modelo.descricaoProcedimento).toContain('Incisão elíptica');
    expect(resultado.modelo.evolucaoConsideracoes).toContain('Recuperação anestésica');
  });

  test('extrai modelo estruturado em modo simulação local a partir de arquivo .txt', async () => {
    const tmpFile = path.join(os.tmpdir(), `relatorio_teste_${Date.now()}.txt`);
    fs.writeFileSync(
      tmpFile,
      'PROCEDIMENTO: Esplenectomia Total\nDESCRIÇÃO: Acesso por celiotomia mediana ventral, ligadura dupla dos vasos esplênicos e remoção completa do baço.',
      'utf8'
    );
    try {
      const resultado = await extrairModeloCirurgicoDeRelatorio(tmpFile, '', {
        nomeArquivoOriginal: 'esplenectomia_thor.txt',
        usarMockLocal: true,
        req: { headers: { host: 'localhost:3000' } }
      });

      expect(resultado.modoSimulado).toBe(true);
      expect(resultado.modelo.nome).toBe('Esplenectomia Total');
      expect(resultado.modelo.descricaoProcedimento).toContain('ligadura dupla');
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });
});
