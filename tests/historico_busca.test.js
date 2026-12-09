const {
  normalizarTextoBusca,
  parsearBuscaInteligente,
  resolverIntervaloDatas,
  extrairJobId,
  normalizarRegistroExame,
  normalizarRegistroCirurgia,
  filtrarEOrdenarHistorico,
  paginarHistorico,
  consultarHistoricoUnificado
} = require('../src/services/servico_historico');

describe('Módulo Histórico — Busca Inteligente Sem IA e Paginação (servico_historico)', () => {
  const referencia = new Date(2026, 11, 9, 16, 0, 0); // 09/12/2026

  const amostraExames = [
    {
      id: 'ex1',
      pacienteNome: 'Bolota',
      pacienteEspecie: 'Canina',
      pacienteSexo: 'Macho',
      pacienteIdade: '8 anos',
      tutorNome: 'Carla Mendes',
      dataExame: '09/12/2026',
      imagensQtd: 6,
      pdfArquivo: '/resultados/job-ex1/laudo.pdf',
      docxArquivo: '/resultados/job-ex1/laudo.docx',
      visualizacoes: 3,
      compartilhadoEm: new Date(2026, 11, 9, 15, 0, 0),
      clinicaParceiraId: 'cli-upa',
      clinicaParceira: { id: 'cli-upa', nome: 'UPA Pet' },
      statusPagamento: 'PAGO',
      valorExame: 180,
      criadoEm: new Date(2026, 11, 9, 14, 30, 0)
    },
    {
      id: 'ex2',
      pacienteNome: 'FADE',
      pacienteEspecie: 'Felina',
      pacienteSexo: 'Fêmea',
      pacienteIdade: '7 anos',
      tutorNome: 'José Carlos Pereira',
      dataExame: '04/12/2026',
      imagensQtd: 8,
      pdfArquivo: '/resultados/job-ex2/laudo.pdf',
      visualizacoes: 0,
      compartilhadoEm: null,
      clinicaParceiraId: null,
      clinicaParceira: null,
      statusPagamento: 'PENDENTE',
      valorExame: 190,
      criadoEm: new Date(2026, 11, 4, 10, 0, 0)
    }
  ];

  const amostraCirurgias = [
    {
      id: 'cir1',
      pacienteNome: 'Duda',
      pacienteEspecie: 'Canina',
      tutorNome: 'Ana Paula Ferreira',
      procedimento: 'OSH Terapêutica — Piometra',
      diagnostico: 'Piometra fechada',
      possuiFoto: true,
      pdfArquivo: '/resultados/job-cir1/relatorio.pdf',
      visualizacoes: 5,
      compartilhadoEm: new Date(2026, 11, 8, 19, 0, 0),
      clinicaParceiraId: 'cli-upa',
      clinicaParceira: { id: 'cli-upa', nome: 'UPA Pet' },
      statusPagamento: 'PAGO',
      valorExame: 650,
      criadoEm: new Date(2026, 11, 8, 18, 0, 0)
    },
    {
      id: 'cir2',
      pacienteNome: 'Simba',
      pacienteEspecie: 'Felina',
      tutorNome: null,
      dadosCirurgia: { tutor: 'Carla Mendes' },
      procedimento: 'Orquiectomia Eletiva',
      diagnostico: 'Eletivo',
      possuiFoto: false,
      pdfArquivo: '/resultados/job-cir2/relatorio.pdf',
      visualizacoes: 0,
      compartilhadoEm: new Date(2026, 10, 15, 11, 0, 0),
      clinicaParceiraId: 'cli-vetcare',
      clinicaParceira: { id: 'cli-vetcare', nome: 'VetCare Contagem' },
      statusPagamento: 'PENDENTE',
      valorExame: 280,
      criadoEm: new Date(2026, 10, 15, 10, 0, 0)
    }
  ];

  const unificados = [
    ...amostraExames.map(normalizarRegistroExame),
    ...amostraCirurgias.map(normalizarRegistroCirurgia)
  ];

  test('normalizarTextoBusca remove acentos e padroniza caixa', () => {
    expect(normalizarTextoBusca('  José Cássio — Piômetra  ')).toBe('jose cassio — piometra');
  });

  test('parsearBuscaInteligente reconhece prefixos, aspas e múltiplos termos', () => {
    const tokens = parsearBuscaInteligente('tutor:"Carla Mendes" pet:Bolota piometra');
    expect(tokens).toHaveLength(3);
    expect(tokens[0]).toEqual({ campo: 'tutor', valor: 'carla mendes', original: 'Carla Mendes' });
    expect(tokens[1]).toEqual({ campo: 'pet', valor: 'bolota', original: 'Bolota' });
    expect(tokens[2]).toEqual({ campo: 'any', valor: 'piometra', original: 'piometra' });
  });

  test('busca por tutor funciona sem acento e também lê tutor legado em dadosCirurgia', () => {
    const resCarla = filtrarEOrdenarHistorico(unificados, { q: 'tutor:Carla', referencia });
    expect(resCarla.map((r) => r.dbId)).toEqual(['ex1', 'cir2']);

    const resJose = filtrarEOrdenarHistorico(unificados, { q: 'jose pereira', referencia });
    expect(resJose.map((r) => r.dbId)).toEqual(['ex2']);
  });

  test('filtros combinados por tipo, espécie, período, clínica e entrega', () => {
    const apenasCirurgia = filtrarEOrdenarHistorico(unificados, { tipo: 'cirurgia', referencia });
    expect(apenasCirurgia.map((r) => r.dbId)).toEqual(['cir1', 'cir2']);

    const felinos = filtrarEOrdenarHistorico(unificados, { especie: 'Felina', referencia });
    expect(felinos.map((r) => r.dbId)).toEqual(['ex2', 'cir2']);

    const ultimos7d = filtrarEOrdenarHistorico(unificados, { periodo: '7d', referencia });
    expect(ultimos7d.map((r) => r.dbId)).toEqual(['ex1', 'cir1', 'ex2']);

    const proprio = filtrarEOrdenarHistorico(unificados, { clinicaId: 'proprio', referencia });
    expect(proprio.map((r) => r.dbId)).toEqual(['ex2']);

    const vistos = filtrarEOrdenarHistorico(unificados, { entrega: 'visualizado', referencia });
    expect(vistos.map((r) => r.dbId)).toEqual(['ex1', 'cir1']);
  });

  test('resolverIntervaloDatas suporta hoje, 7d e intervalo personalizado', () => {
    const hoje = resolverIntervaloDatas({ periodo: 'hoje', referencia });
    expect(hoje.inicio.getDate()).toBe(9);
    expect(hoje.fim.getHours()).toBe(23);

    const custom = resolverIntervaloDatas({ dataInicio: '2026-12-01', dataFim: '2026-12-09' });
    expect(custom.inicio.getMonth()).toBe(11);
    expect(custom.fim.getDate()).toBe(9);
  });

  test('paginarHistorico calcula páginas, hasMore e resumo corretamente', () => {
    const p1 = paginarHistorico(unificados, { page: 1, limit: 2 });
    expect(p1.itens).toHaveLength(2);
    expect(p1.total).toBe(4);
    expect(p1.totalPages).toBe(2);
    expect(p1.hasMore).toBe(true);
    expect(p1.resumo).toEqual({ total: 4, ultrassom: 2, cirurgia: 2, visualizados: 2 });

    const p2 = paginarHistorico(unificados, { page: 2, limit: 2 });
    expect(p2.itens).toHaveLength(2);
    expect(p2.hasMore).toBe(false);
  });

  test('consultarHistoricoUnificado integra Prisma mockado e mantém retrocompatibilidade', async () => {
    const prismaMock = {
      exameLaudo: { findMany: jest.fn().mockResolvedValue(amostraExames) },
      relatorioCirurgico: { findMany: jest.fn().mockResolvedValue(amostraCirurgias) }
    };

    const res = await consultarHistoricoUnificado(prismaMock, {
      usuario: { id: 'u1', role: 'veterinario' },
      query: { page: '1', limit: '2', q: 'UPA Pet' }
    });

    expect(res.sucesso).toBe(true);
    expect(res.total).toBe(2);
    expect(res.itens.map((i) => i.dbId)).toEqual(['ex1', 'cir1']);
    expect(res.exames).toHaveLength(1);
    expect(res.cirurgias).toHaveLength(1);
  });

  test('parsearBuscaInteligente aceita operadores acentuados em português (clínica:, espécie:)', () => {
    const tokens = parsearBuscaInteligente('clínica:"UPA Pet" espécie:felina');
    expect(tokens).toEqual([
      { campo: 'clinica', valor: 'upa pet', original: 'UPA Pet' },
      { campo: 'especie', valor: 'felina', original: 'felina' }
    ]);

    const filtrados = filtrarEOrdenarHistorico(unificados, { q: 'clínica:"UPA Pet"', referencia });
    expect(filtrados.map((r) => r.dbId)).toEqual(['ex1', 'cir1']);
  });

  test('resolverIntervaloDatas respeita tzOffset (UTC-3 na VPS em UTC) e datas invertidas', () => {
    // 2026-12-10T00:30:00.000Z corresponde a 09/12/2026 21:30 em Brasília (tzOffset = 180)
    const refUtcMadrugada = new Date('2026-12-10T00:30:00.000Z');
    const hojeBrt = resolverIntervaloDatas({
      periodo: 'hoje',
      referencia: refUtcMadrugada,
      tzOffset: 180
    });
    expect(hojeBrt.inicio.toISOString()).toBe('2026-12-09T03:00:00.000Z');
    expect(hojeBrt.fim.toISOString()).toBe('2026-12-10T02:59:59.999Z');

    const invertido = resolverIntervaloDatas({
      dataInicio: '2026-12-09',
      dataFim: '2026-12-01',
      tzOffset: 180
    });
    expect(invertido.inicio.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    expect(invertido.fim.toISOString()).toBe('2026-12-10T02:59:59.999Z');
  });

  test('extrairJobId suporta /downloads/ e /resultados/', () => {
    expect(extrairJobId('/downloads/job-abc-123/laudo.pdf')).toBe('job-abc-123');
    expect(extrairJobId('/resultados/job-xyz-456/relatorio.pdf')).toBe('job-xyz-456');
    expect(extrairJobId('')).toBe('');
  });

  test('consultarHistoricoUnificado usa fast-path com count + take quando sem busca textual', async () => {
    const prismaComCount = {
      exameLaudo: {
        count: jest
          .fn()
          .mockResolvedValueOnce(2) // total exames
          .mockResolvedValueOnce(1), // exames visualizados
        findMany: jest.fn().mockResolvedValue(amostraExames)
      },
      relatorioCirurgico: {
        count: jest
          .fn()
          .mockResolvedValueOnce(2) // total cirurgias
          .mockResolvedValueOnce(1), // cirurgias visualizadas
        findMany: jest.fn().mockResolvedValue(amostraCirurgias)
      }
    };

    const res = await consultarHistoricoUnificado(prismaComCount, {
      usuario: { id: 'u1', role: 'veterinario' },
      query: { page: '1', limit: '2' }
    });

    expect(prismaComCount.exameLaudo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 2 })
    );
    expect(prismaComCount.relatorioCirurgico.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 2 })
    );
    expect(res.total).toBe(4);
    expect(res.totalPages).toBe(2);
    expect(res.hasMore).toBe(true);
    expect(res.resumo).toEqual({ total: 4, ultrassom: 2, cirurgia: 2, visualizados: 2 });
    expect(res.itens.map((i) => i.dbId)).toEqual(['ex1', 'cir1']);
  });
});
