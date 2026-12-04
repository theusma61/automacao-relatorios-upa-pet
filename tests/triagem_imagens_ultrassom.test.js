const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  triarImagensUltrassom,
  calcularResumoTokens,
  ORGAOS_TRIAGEM_CANONICOS
} = require('../analisador_ia');

describe('Triagem Leve de Imagens de Ultrassom (Pré-Seleção)', () => {
  test('calcularResumoTokens aplica tarifa gemini-2.5-flash-lite ($0.10/$0.40 por 1M)', () => {
    const resumo = calcularResumoTokens(
      {
        promptTokenCount: 4120,
        candidatesTokenCount: 350,
        thoughtsTokenCount: 0,
        totalTokenCount: 4470
      },
      'gemini-2.5-flash-lite',
      'chave-principal',
      15
    );

    expect(resumo.modelo).toBe('gemini-2.5-flash-lite');
    expect(resumo.promptTokens).toBe(4120);
    expect(resumo.outputTokens).toBe(350);
    expect(resumo.totalTokens).toBe(4470);
    expect(resumo.custoEstimadoUsd).toBe(0.00055);
  });

  test('triarImagensUltrassom em modo simulacao local (0 tokens) classifica por nome e marca borrada/duplicada', async () => {
    const prevMock = process.env.ALLOW_LOCAL_AI_MOCK;
    const prevBase = process.env.APP_BASE_URL;
    process.env.ALLOW_LOCAL_AI_MOCK = 'true';
    process.env.APP_BASE_URL = 'http://localhost:3000';

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vetaro-triagem-'));
    const nomes = [
      '01_BEX_urina.jpg',
      '02_FIG_normal.jpg',
      '03_RE_borrada.jpg',
      '04_FIG_dup.jpg'
    ];
    const caminhos = nomes.map((n) => {
      const fp = path.join(tmpDir, n);
      fs.writeFileSync(fp, Buffer.from('fake-jpg'));
      return fp;
    });

    try {
      const res = await triarImagensUltrassom(caminhos, {
        req: { headers: { host: 'localhost:3000' } },
        nomesOriginais: nomes
      });

      expect(res.modoSimulacao).toBe(true);
      expect(res.tokens.totalTokens).toBe(0);
      expect(res.itens).toHaveLength(4);
      expect(res.itens[0].orgao).toBe('Bexiga');
      expect(res.itens[0].qualidade).toBe('ok');
      expect(res.itens[1].orgao).toBe('Fígado');
      expect(res.itens[2].orgao).toBe('Rim Esquerdo');
      expect(res.itens[2].qualidade).toBe('borrada');
      expect(res.itens[3].orgao).toBe('Fígado');
      expect(res.itens[3].qualidade).toBe('duplicada');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      if (prevMock === undefined) delete process.env.ALLOW_LOCAL_AI_MOCK;
      else process.env.ALLOW_LOCAL_AI_MOCK = prevMock;
      if (prevBase === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prevBase;
    }
  });

  test('ORGAOS_TRIAGEM_CANONICOS inclui lista padrao com Sem identificacao ao final', () => {
    expect(ORGAOS_TRIAGEM_CANONICOS).toContain('Fígado');
    expect(ORGAOS_TRIAGEM_CANONICOS).toContain('Bexiga');
    expect(ORGAOS_TRIAGEM_CANONICOS[ORGAOS_TRIAGEM_CANONICOS.length - 1]).toBe('Sem identificação');
  });
});
