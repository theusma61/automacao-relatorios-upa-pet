const {
  normalizarOrgaoTemplate,
  resolverFraseNormalidadeEmMapa,
  obterMapaNormalidadePadraoIa,
  migrarFrasesNormalidadeLegadasUsuario,
  definirPadraoIaTemplate,
  listarTemplatesUsuario,
  criarTemplateUsuario,
  atualizarTemplateUsuario,
  excluirTemplateUsuario
} = require('../src/services/servico_templates_frases');
const { salvarPerfilLaudo } = require('../src/services/gerenciador_perfil_laudo');
const { classificarOrgaosParaRedacao } = require('../src/ai/analisador_ia');
const { prisma } = require('../src/config/db');

describe('Dicionário de Frases — Fonte Única com Padrão IA', () => {
  let usuarioComPerfil = null;
  let usuarioSemPerfil = null;
  let usuarioMigracao = null;

  beforeAll(async () => {
    const ts = Date.now();
    usuarioComPerfil = await prisma.usuario.create({
      data: {
        email: `tpl_padrao_perfil_${ts}@exemplo.com`,
        nome: 'Dra. Marina Costa',
        role: 'veterinario'
      }
    });
    usuarioSemPerfil = await prisma.usuario.create({
      data: {
        email: `tpl_padrao_sem_perfil_${ts}@exemplo.com`,
        nome: 'Dr. Tiago Souza',
        role: 'veterinario'
      }
    });
    usuarioMigracao = await prisma.usuario.create({
      data: {
        email: `tpl_padrao_migracao_${ts}@exemplo.com`,
        nome: 'Dra. Carla Dias',
        role: 'veterinario'
      }
    });

    await salvarPerfilLaudo(usuarioComPerfil.id, {
      ordemOrgaos: ['BEXIGA', 'FÍGADO', 'ADRENAIS', 'ÚTERO'],
      frasesNormalidade: {},
      layoutDetectado: { fontFamily: 'Calibri, sans-serif' }
    });
  });

  afterAll(async () => {
    const ids = [usuarioComPerfil?.id, usuarioSemPerfil?.id, usuarioMigracao?.id].filter(Boolean);
    if (ids.length > 0) {
      await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    }
    await prisma.$disconnect();
  });

  test('1. criarTemplateUsuario NORMAL com padraoIa=true sincroniza PerfilLaudo.frasesNormalidade', async () => {
    const t1 = await criarTemplateUsuario(usuarioComPerfil.id, {
      orgao: 'BEXIGA',
      titulo: 'Normal padrão',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Bexiga com repleção adequada, paredes finas e conteúdo anecogênico.',
      padraoIa: true
    });

    expect(t1.padraoIa).toBe(true);

    const perfil = await prisma.perfilLaudo.findUnique({ where: { usuarioId: usuarioComPerfil.id } });
    expect(perfil.frasesNormalidade.BEXIGA).toBe('Bexiga com repleção adequada, paredes finas e conteúdo anecogênico.');
  });

  test('2. unicidade de padraoIa por (usuarioId, orgao) ao criar e promover segundo template NORMAL', async () => {
    const t2 = await criarTemplateUsuario(usuarioComPerfil.id, {
      orgao: 'BEXIGA',
      titulo: 'Normal repleção reduzida',
      categoria: 'NORMAL',
      modoInsercao: 'SUBSTITUIR',
      texto: 'Bexiga com pouca repleção, paredes normoespessas.',
      padraoIa: true
    });

    const lista = await listarTemplatesUsuario(usuarioComPerfil.id, { orgao: 'BEXIGA', migrarLegado: false });
    const marcados = lista.filter((t) => t.padraoIa);
    expect(marcados).toHaveLength(1);
    expect(marcados[0].id).toBe(t2.id);

    const primeiro = lista.find((t) => t.id !== t2.id);
    const promovido = await definirPadraoIaTemplate(usuarioComPerfil.id, primeiro.id, true);
    expect(promovido.template.padraoIa).toBe(true);

    const listaPos = await listarTemplatesUsuario(usuarioComPerfil.id, { orgao: 'BEXIGA', migrarLegado: false });
    const marcadosPos = listaPos.filter((t) => t.padraoIa);
    expect(marcadosPos).toHaveLength(1);
    expect(marcadosPos[0].id).toBe(primeiro.id);
  });

  test('3. trocar categoria de NORMAL para ALTERACAO desativa padraoIa automaticamente', async () => {
    const tAlt = await criarTemplateUsuario(usuarioComPerfil.id, {
      orgao: 'FÍGADO',
      titulo: 'Fígado normal',
      categoria: 'NORMAL',
      texto: 'Fígado normodimensionado e homogêneo.',
      padraoIa: true
    });
    expect(tAlt.padraoIa).toBe(true);

    const atualizado = await atualizarTemplateUsuario(usuarioComPerfil.id, tAlt.id, {
      categoria: 'ALTERACAO'
    });
    expect(atualizado.categoria).toBe('ALTERACAO');
    expect(atualizado.padraoIa).toBe(false);

    const perfil = await prisma.perfilLaudo.findUnique({ where: { usuarioId: usuarioComPerfil.id } });
    expect(perfil.frasesNormalidade.FÍGADO).toBeUndefined();
  });

  test('4. definirPadraoIaTemplate rejeita template com categoria ALTERACAO', async () => {
    const tAlt = await criarTemplateUsuario(usuarioComPerfil.id, {
      orgao: 'BAÇO',
      titulo: 'Esplenomegalia',
      categoria: 'ALTERACAO',
      texto: 'Baço com dimensões aumentadas.'
    });

    await expect(definirPadraoIaTemplate(usuarioComPerfil.id, tAlt.id, true)).rejects.toThrow(
      /Apenas frases da categoria Normalidade/
    );
  });

  test('5. excluir template padraoIa=true limpa a entrada correspondente em PerfilLaudo.frasesNormalidade', async () => {
    const tDel = await criarTemplateUsuario(usuarioComPerfil.id, {
      orgao: 'ESTÔMAGO',
      titulo: 'Estômago normal',
      categoria: 'NORMAL',
      texto: 'Estômago vazio, estratificação preservada.',
      padraoIa: true
    });

    let perfil = await prisma.perfilLaudo.findUnique({ where: { usuarioId: usuarioComPerfil.id } });
    expect(perfil.frasesNormalidade['ESTÔMAGO']).toBe('Estômago vazio, estratificação preservada.');

    await excluirTemplateUsuario(usuarioComPerfil.id, tDel.id);

    perfil = await prisma.perfilLaudo.findUnique({ where: { usuarioId: usuarioComPerfil.id } });
    expect(perfil.frasesNormalidade['ESTÔMAGO']).toBeUndefined();
  });

  test('6. migrarFrasesNormalidadeLegadasUsuario migra aliases uma unica vez sem duplicar nem ressuscitar', async () => {
    await prisma.perfilLaudo.create({
      data: {
        usuarioId: usuarioMigracao.id,
        ativo: true,
        ordemOrgaos: ['BEXIGA', 'GLANDULA ADRENAL', 'ÚTERO / OVÁRIOS'],
        frasesNormalidade: {
          BEXIGA: 'Bexiga legada normal.',
          'GLANDULA ADRENAL': 'Adrenais com dimensões e formato anatômicos preservados.',
          'ÚTERO / OVÁRIOS': 'Não visualizados, histórico de OSH.'
        },
        templateVisual: { corPrimaria: '#0D5C56' }
      }
    });

    // Pré-cria um template igual ao legado de BEXIGA para validar deduplicação
    const bexPre = await criarTemplateUsuario(usuarioMigracao.id, {
      orgao: 'BEXIGA',
      titulo: 'Minha bexiga',
      categoria: 'NORMAL',
      texto: 'Bexiga legada normal.',
      padraoIa: false
    });

    const primeira = await migrarFrasesNormalidadeLegadasUsuario(usuarioMigracao.id);
    expect(primeira.migrados).toBe(3);

    const templates = await listarTemplatesUsuario(usuarioMigracao.id, { migrarLegado: false });
    expect(templates.find((t) => t.id === bexPre.id)?.padraoIa).toBe(true);
    expect(templates.find((t) => t.orgao === 'ADRENAIS' && t.padraoIa)?.texto).toBe(
      'Adrenais com dimensões e formato anatômicos preservados.'
    );
    expect(templates.find((t) => t.orgao === 'ÚTERO' && t.padraoIa)?.texto).toBe(
      'Não visualizados, histórico de OSH.'
    );

    // Exclui o template migrado de ÚTERO e reexecuta migração: não deve ressuscitar
    const uteroTpl = templates.find((t) => t.orgao === 'ÚTERO');
    await excluirTemplateUsuario(usuarioMigracao.id, uteroTpl.id);

    const segunda = await migrarFrasesNormalidadeLegadasUsuario(usuarioMigracao.id);
    expect(segunda.migrados).toBe(0);

    const templatesApos = await listarTemplatesUsuario(usuarioMigracao.id, { migrarLegado: false });
    expect(templatesApos.some((t) => t.orgao === 'ÚTERO')).toBe(false);
  });

  test('7. obterMapaNormalidadePadraoIa funciona mesmo sem PerfilLaudo e alimenta analisador_ia', async () => {
    await criarTemplateUsuario(usuarioSemPerfil.id, {
      orgao: 'BEXIGA',
      titulo: 'Normal sem perfil',
      categoria: 'NORMAL',
      texto: 'Bexiga personalizada sem PerfilLaudo.',
      padraoIa: true
    });

    const mapa = await obterMapaNormalidadePadraoIa(usuarioSemPerfil.id);
    expect(mapa.BEXIGA).toBe('Bexiga personalizada sem PerfilLaudo.');

    const classificacao = classificarOrgaosParaRedacao({
      classificacaoImagens: [{ indice: 0, orgao: 'BEXIGA', statusVisual: 'NORMAL', alteracoesObservadas: [] }],
      paciente: { nome: 'Rex', especie: 'Canina', sexo: 'Macho' },
      ordemOrgaos: ['BEXIGA'],
      frasesNormalidade: mapa
    });
    const itemBexiga = classificacao.orgaosResolvidosBackend.find((i) => i.orgao === 'BEXIGA');
    expect(itemBexiga).toBeDefined();
    expect(itemBexiga.texto).toBe('Bexiga personalizada sem PerfilLaudo.');
  });

  test('8. resolverFraseNormalidadeEmMapa e normalizarOrgaoTemplate resolvem aliases clinicos', () => {
    expect(normalizarOrgaoTemplate('GLANDULA ADRENAL')).toBe('ADRENAIS');
    expect(normalizarOrgaoTemplate('ÚTERO / OVÁRIOS')).toBe('ÚTERO');

    const mapa = {
      ADRENAIS: 'Adrenais normais.',
      RINS: 'Rins normais.',
      'ÚTERO': 'Útero sem alterações.'
    };

    expect(resolverFraseNormalidadeEmMapa('GLÂNDULA ADRENAL', mapa)).toBe('Adrenais normais.');
    expect(resolverFraseNormalidadeEmMapa('RIM ESQUERDO', mapa)).toBe('Rins normais.');
    expect(resolverFraseNormalidadeEmMapa('ÚTERO / OVÁRIOS', mapa)).toBe('Útero sem alterações.');
  });
});
