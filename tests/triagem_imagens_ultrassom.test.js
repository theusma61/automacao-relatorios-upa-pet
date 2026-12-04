const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  triarImagensUltrassom,
  calcularResumoTokens,
  ORGAOS_TRIAGEM_CANONICOS
} = require('../analisador_ia');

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

  assert.equal(resumo.modelo, 'gemini-2.5-flash-lite');
  assert.equal(resumo.promptTokens, 4120);
  assert.equal(resumo.outputTokens, 350);
  assert.equal(resumo.totalTokens, 4470);
  assert.equal(resumo.custoEstimadoUsd, 0.00055);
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

    assert.equal(res.modoSimulacao, true);
    assert.equal(res.tokens.totalTokens, 0);
    assert.equal(res.itens.length, 4);
    assert.equal(res.itens[0].orgao, 'Bexiga');
    assert.equal(res.itens[0].qualidade, 'ok');
    assert.equal(res.itens[1].orgao, 'Fígado');
    assert.equal(res.itens[2].orgao, 'Rim Esquerdo');
    assert.equal(res.itens[2].qualidade, 'borrada');
    assert.equal(res.itens[3].orgao, 'Fígado');
    assert.equal(res.itens[3].qualidade, 'duplicada');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevMock === undefined) delete process.env.ALLOW_LOCAL_AI_MOCK;
    else process.env.ALLOW_LOCAL_AI_MOCK = prevMock;
    if (prevBase === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevBase;
  }
});

test('ORGAOS_TRIAGEM_CANONICOS inclui lista padrao com Sem identificacao ao final', () => {
  assert.ok(ORGAOS_TRIAGEM_CANONICOS.includes('Fígado'));
  assert.ok(ORGAOS_TRIAGEM_CANONICOS.includes('Bexiga'));
  assert.equal(ORGAOS_TRIAGEM_CANONICOS[ORGAOS_TRIAGEM_CANONICOS.length - 1], 'Sem identificação');
});
