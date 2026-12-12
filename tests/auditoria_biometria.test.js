const {
  identificarEspecieCanonico,
  extrairValoresNumericosCm,
  validarBiometriaExame
} = require('../src/ai/referencias_biometricas');

const {
  auditarCoerenciaLaudo
} = require('../src/ai/auditor_coerencia');

describe('Validador Biométrico Determinístico (referencias_biometricas.js)', () => {
  test('extrairValoresNumericosCm converte cm, mm, formatos compostos (AxB) e ignora unidades de área/volume', () => {
    const res = extrairValoresNumericosCm([
      '1 D 0,34 cm',
      '2 Dist 4,8 mm',
      'N/A',
      '0.42cm',
      '0,42 x 1,15 cm',
      '1 A 0,65 cm²',
      '1 A 0,80 cm2',
      '1 V 12,4 ml'
    ]);
    expect(res.map((r) => r.cm)).toEqual([0.34, 0.48, 0.42, 0.42, 1.15]);
    expect(identificarEspecieCanonico('Felina')).toBe('felina');
    expect(identificarEspecieCanonico('Gato SRD')).toBe('felina');
    expect(identificarEspecieCanonico('Canina')).toBe('canina');
  });

  test('promove parede vesical NORMAL para SUSPEITO quando caliper excede referência em cão e gato', () => {
    const { classificacaoEnriquecida, alertasBiometricos, orgaosPromovidos } = validarBiometriaExame({
      paciente: { especie: 'Canina' },
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'BEX',
          orgao: 'BEXIGA',
          statusVisual: 'NORMAL',
          medidasLidas: ['1 D 0,36 cm'],
          contornosParedes: 'repleção adequada',
          achadosVisuais: 'Bexiga repleta.'
        }
      ]
    });

    expect(classificacaoEnriquecida[0].statusVisual).toBe('SUSPEITO');
    expect(orgaosPromovidos).toContain('BEXIGA');
    expect(alertasBiometricos).toHaveLength(1);
    expect(alertasBiometricos[0].promovidoParaSuspeito).toBe(true);
  });

  test('guardas anti-falso-positivo: ignora bexiga pouco repleta, medida luminal > maxValidoCm, cálculo/urólito e comprimento único de adrenal', () => {
    const { classificacaoEnriquecida, alertasBiometricos } = validarBiometriaExame({
      paciente: { especie: 'Canina' },
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'BEX',
          orgao: 'BEXIGA',
          statusVisual: 'NORMAL',
          medidasLidas: ['1 D 0,38 cm'],
          contornosParedes: 'pouca repleção, parede pregueada',
          achadosVisuais: 'Bexiga com pouca repleção.'
        },
        {
          indice: 1,
          sigla: 'VB',
          orgao: 'VESÍCULA BILIAR',
          statusVisual: 'NORMAL',
          medidasLidas: ['2,40 cm'], // diâmetro luminal, não espessura de parede
          achadosVisuais: 'Vesícula moderadamente repleta.'
        },
        {
          indice: 2,
          sigla: 'BEX',
          orgao: 'BEXIGA',
          statusVisual: 'ALTERADO',
          medidasLidas: ['0,55 cm'], // urólito no lúmen, não parede
          achadosVisuais: 'Presença de cálculo/urólito hiperecogênico com sombra acústica.'
        },
        {
          indice: 3,
          sigla: 'AE',
          orgao: 'GLÂNDULA ADRENAL',
          statusVisual: 'NORMAL',
          medidasLidas: ['1,25 cm'], // único caliper na faixa típica de comprimento longitudinal
          achadosVisuais: 'Adrenal esquerda visibilizada em corte longitudinal.'
        },
        {
          indice: 4,
          sigla: 'AD',
          orgao: 'GLÂNDULA ADRENAL',
          statusVisual: 'NORMAL',
          medidasLidas: ['0,45 x 1,30 cm'], // formato composto: menor eixo 0,45 cm é normal em cão
          achadosVisuais: 'Adrenal direita visibilizada.'
        }
      ]
    });

    expect(classificacaoEnriquecida[0].statusVisual).toBe('NORMAL');
    expect(classificacaoEnriquecida[1].statusVisual).toBe('NORMAL');
    expect(classificacaoEnriquecida[3].statusVisual).toBe('NORMAL');
    expect(classificacaoEnriquecida[4].statusVisual).toBe('NORMAL');
    expect(alertasBiometricos).toHaveLength(0);
  });

  test('avalia o menor eixo na adrenal, seleciona maior medida extrapolada deduplicando alertas e promove ambos os rins na assimetria renal', () => {
    const { classificacaoEnriquecida, alertasBiometricos, orgaosPromovidos } = validarBiometriaExame({
      paciente: { especie: 'Felina' },
      classificacaoImagens: [
        {
          indice: 0,
          sigla: 'AE',
          orgao: 'GLÂNDULA ADRENAL',
          statusVisual: 'NORMAL',
          medidasLidas: ['1,10 cm', '0,58 cm'], // comprimento 1,10 cm, espessura 0,58 cm (> 0,50 cm gato)
          achadosVisuais: 'Adrenal esquerda visibilizada.'
        },
        {
          indice: 1,
          sigla: 'DUO',
          orgao: 'DUODENO',
          statusVisual: 'NORMAL',
          medidasLidas: ['0,35 cm', '0,41 cm'], // deve registrar maior (0,41 cm)
          achadosVisuais: 'Duodeno proximal.'
        },
        {
          indice: 2,
          sigla: 'DUO',
          orgao: 'DUODENO',
          statusVisual: 'NORMAL',
          medidasLidas: ['0,38 cm'], // segunda captura do mesmo órgão deve deduplicar alerta
          achadosVisuais: 'Duodeno distal.'
        },
        {
          indice: 3,
          sigla: 'R.E',
          orgao: 'RIM ESQUERDO',
          statusVisual: 'NORMAL',
          medidasLidas: ['4,40 cm'],
          achadosVisuais: 'Rim esquerdo.'
        },
        {
          indice: 4,
          sigla: 'R.D',
          orgao: 'RIM DIREITO',
          statusVisual: 'NORMAL',
          medidasLidas: ['3,60 cm'], // diferença 0,80 cm >= 0,50 cm em felinos
          achadosVisuais: 'Rim direito.'
        }
      ]
    });

    expect(classificacaoEnriquecida[0].statusVisual).toBe('SUSPEITO');
    expect(classificacaoEnriquecida[1].statusVisual).toBe('SUSPEITO');
    expect(classificacaoEnriquecida[2].statusVisual).toBe('SUSPEITO');
    // Ambos os rins (maior e menor) são promovidos para SUSPEITO
    expect(classificacaoEnriquecida[3].statusVisual).toBe('SUSPEITO');
    expect(classificacaoEnriquecida[4].statusVisual).toBe('SUSPEITO');

    const alertasDuo = alertasBiometricos.filter((a) => a.orgao === 'DUODENO');
    expect(alertasDuo).toHaveLength(1);
    expect(alertasDuo[0].medidaCm).toBe(0.41);
    expect(orgaosPromovidos.filter((o) => o === 'DUODENO')).toHaveLength(1);

    const alertaAssim = alertasBiometricos.find((a) => a.tipo === 'assimetria_renal');
    expect(alertaAssim).toBeDefined();
    expect(alertaAssim.orgaosAfetados).toEqual(['RIM ESQUERDO', 'RIM DIREITO']);
  });
});

describe('Auditoria Automática de Coerência Interna (auditor_coerencia.js)', () => {
  test('remove automaticamente órgão reprodutivo do sexo oposto sem foto, mas preserva quando há foto (inclusive no plural)', () => {
    const resSemFoto = auditarCoerenciaLaudo({
      paciente: { sexo: 'Fêmea' },
      classificacaoImagens: [],
      laudo: [
        { orgao: 'BEXIGA', texto: 'Normoespessa.', diagDif: '' },
        { orgao: 'PRÓSTATA', texto: 'Dimensões preservadas.', diagDif: '' },
        { orgao: 'CONSIDERAÇÕES', texto: 'Sem alterações.', diagDif: '' }
      ]
    });

    expect(resSemFoto.laudoAuditado.map((o) => o.orgao)).not.toContain('PRÓSTATA');
    expect(resSemFoto.auditoriaCoerencia.correcoesAutomaticas).toHaveLength(1);

    // Erro de OCR no sexo ("Macho"), mas existe imagem identificada como OVÁRIOS (plural)
    const resComFotoPlural = auditarCoerenciaLaudo({
      paciente: { sexo: 'Macho' },
      classificacaoImagens: [{ indice: 0, sigla: '', orgao: 'OVÁRIOS', statusVisual: 'NORMAL' }],
      laudo: [
        { orgao: 'OVÁRIOS', texto: 'Ovários sem alterações.', diagDif: '' }
      ]
    });

    expect(resComFotoPlural.laudoAuditado.map((o) => o.orgao)).toContain('OVÁRIOS');
    expect(resComFotoPlural.auditoriaCoerencia.correcoesAutomaticas).toHaveLength(0);
  });

  test('alerta inconsistência de histórico de castração mesmo com "compatível com a idade" e ignora histórico negativo ("Inteira")', () => {
    const resCastrada = auditarCoerenciaLaudo({
      paciente: { sexo: 'Fêmea', historicoCastracao: 'OSH há 3 anos' },
      classificacaoImagens: [],
      laudo: [
        { orgao: 'ÚTERO', texto: 'Dimensões preservadas, compatível com a idade.', diagDif: '' }
      ]
    });

    expect(resCastrada.auditoriaCoerencia.alertas.some((a) => a.tipo === 'sexo_castracao')).toBe(true);

    const resInteira = auditarCoerenciaLaudo({
      paciente: { sexo: 'Fêmea', historicoCastracao: 'Não castrada / inteira' },
      classificacaoImagens: [],
      laudo: [
        { orgao: 'ÚTERO', texto: 'Dimensões preservadas e aspecto habitual.', diagDif: '' }
      ]
    });

    expect(resInteira.auditoriaCoerencia.alertas.some((a) => a.tipo === 'sexo_castracao')).toBe(false);
  });

  test('detecta vazamento de medida entre RE e RD, mas não gera falso positivo em comparação explícita de assimetria', () => {
    const resVazamento = auditarCoerenciaLaudo({
      paciente: { sexo: 'Macho' },
      classificacaoImagens: [
        { indice: 0, sigla: 'RE', orgao: 'RIM ESQUERDO', statusVisual: 'NORMAL', medidasLidas: ['4,85 cm'] },
        { indice: 1, sigla: 'RD', orgao: 'RIM DIREITO', statusVisual: 'NORMAL', medidasLidas: ['4,10 cm'] }
      ],
      laudo: [
        { orgao: 'RIM ESQUERDO (RE)', texto: 'Rim esquerdo medindo 4,10 cm.', diagDif: '' },
        { orgao: 'RIM DIREITO (RD)', texto: 'Rim direito medindo 4,10 cm.', diagDif: '' }
      ]
    });

    const alertaLat = resVazamento.auditoriaCoerencia.alertas.find((a) => a.tipo === 'lateralidade');
    expect(alertaLat).toBeDefined();
    expect(alertaLat.orgao).toBe('RIM ESQUERDO (RE)');

    // Comparação legítima de assimetria citando a própria medida + referência explícita ao contralateral
    const resComparacao = auditarCoerenciaLaudo({
      paciente: { sexo: 'Macho', especie: 'Felina' },
      classificacaoImagens: [
        { indice: 0, sigla: 'RE', orgao: 'RIM ESQUERDO', statusVisual: 'SUSPEITO', medidasLidas: ['4,40 cm'] },
        { indice: 1, sigla: 'RD', orgao: 'RIM DIREITO', statusVisual: 'SUSPEITO', medidasLidas: ['3,60 cm'] }
      ],
      laudo: [
        { orgao: 'RIM ESQUERDO', texto: 'Rim esquerdo medindo 4,40 cm, com assimetria em relação ao rim direito (3,60 cm).', diagDif: '' },
        { orgao: 'RIM DIREITO', texto: 'Rim direito medindo 3,60 cm, reduzido em relação ao contralateral (4,40 cm).', diagDif: '' }
      ]
    });

    expect(resComparacao.auditoriaCoerencia.alertas.some((a) => a.tipo === 'lateralidade')).toBe(false);
  });

  test('alerta quando órgão ALTERADO é omitido das CONSIDERAÇÕES sem falsas colisões (vesícula urinária vs biliar, nódulo hepático vs baço)', () => {
    const { auditoriaCoerencia } = auditarCoerenciaLaudo({
      paciente: { sexo: 'Macho' },
      classificacaoImagens: [
        { indice: 0, sigla: 'VB', orgao: 'VESÍCULA BILIAR', statusVisual: 'ALTERADO', achadosVisuais: 'Lama biliar acentuada.' },
        { indice: 1, sigla: 'BACO', orgao: 'BAÇO', statusVisual: 'ALTERADO', achadosVisuais: 'Esplenomegalia.' },
        { indice: 2, sigla: 'FIG', orgao: 'FÍGADO', statusVisual: 'ALTERADO', achadosVisuais: 'Hepatopatia difusa.' }
      ],
      laudo: [
        { orgao: 'VESÍCULA BILIAR', texto: 'Lama biliar acentuada.', diagDif: 'LAMA BILIAR' },
        { orgao: 'BAÇO', texto: 'Esplenomegalia.', diagDif: 'ESPLENOMEGALIA' },
        { orgao: 'FÍGADO', texto: 'Parênquima hiperecogênico difuso.', diagDif: 'HEPATOPATIA' },
        // Menciona "vesícula urinária" e "nódulo" em outro contexto — NÃO deve cobrir VESÍCULA BILIAR nem BAÇO nem FÍGADO
        { orgao: 'CONSIDERAÇÕES', texto: 'Alterações em vesícula urinária e nódulo cutâneo.', diagDif: '' }
      ]
    });

    const alertaCob = auditoriaCoerencia.alertas.find((a) => a.tipo === 'cobertura_conclusao');
    expect(alertaCob).toBeDefined();
    expect(alertaCob.mensagem).toContain('VESÍCULA BILIAR');
    expect(alertaCob.mensagem).toContain('BAÇO');
    expect(alertaCob.mensagem).toContain('FÍGADO');
    expect(auditoriaCoerencia.score).toBeLessThan(100);
  });
});
