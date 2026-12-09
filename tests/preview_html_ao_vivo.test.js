const path = require('path');
const { gerarHtmlExame } = require('../src/documents/motor_laudo');
const { gerarHtmlCirurgico } = require('../src/documents/motor_cirurgia');
const { construirHtmlLaudo } = require('../src/documents/renderizador_layout_laudo');

describe('Pré-visualização A4 em HTML ao vivo (zero Puppeteer / zero file://)', () => {
  const pacienteBase = {
    nome: 'Thor',
    especie: 'Canina',
    raca: 'Golden Retriever',
    idade: '5 anos',
    peso: '28 kg',
    tutor: 'Carlos Silva',
    sexo: 'Macho',
    data: '09/12/2026'
  };

  const laudoBase = [
    { orgao: 'BEXIGA', texto: 'Repleção adequada, paredes finas (0,14 cm).', diagDif: '' },
    { orgao: 'FÍGADO', texto: 'Dimensões normais, ecogenicidade preservada.', diagDif: '' }
  ];

  const fakeWebResolver = (caminho, tipo) => {
    const base = path.basename(String(caminho || ''));
    if (!base) return '';
    if (tipo === 'exame') return `/api/exames/job123/imagem/${encodeURIComponent(base)}`;
    if (tipo === 'foto') return `/downloads/job123/fotos/${encodeURIComponent(base)}`;
    if (tipo === 'logo') return `/uploads/logos/${encodeURIComponent(base)}`;
    if (tipo === 'assinatura') return `/uploads/assinaturas/${encodeURIComponent(base)}`;
    return `/uploads/templates/u1/${encodeURIComponent(base)}`;
  };

  test('gerarHtmlExame (Padrão Vetaro) gera HTML A4 web sem file://, sem contenteditable e refletindo fonte/cor', async () => {
    const t0 = Date.now();
    const { html } = await gerarHtmlExame(
      pacienteBase,
      laudoBase,
      ['/tmp/fake_img_01.jpg', '/tmp/fake_img_02.jpg'],
      {
        font_family: 'Arial, sans-serif',
        font_size_body: '12pt',
        font_size_titulo: '16pt',
        cor_primaria: '#0D5C56',
        cor_secundaria: '#1B365D',
        margin_top: '18mm',
        margin_bottom: '18mm',
        margin_left: '16mm',
        margin_right: '16mm',
        line_height: '1.45',
        paragraph_spacing: '10pt'
      },
      {
        usuario: { nome: 'Dra. Camila Bastos', crmv: 'CRMV/MG: 22904', nomeClinica: 'Vetaro' },
        modoPreviewWeb: true,
        resolverImagemSrc: fakeWebResolver
      }
    );
    const duracaoMs = Date.now() - t0;

    expect(duracaoMs).toBeLessThan(500);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('class="page-container"');
    expect(html).toContain('Arial, sans-serif');
    expect(html).toContain('#0D5C56');
    expect(html).toContain('Thor');
    expect(html).toContain('0,14 cm');
    expect(html).toContain('/api/exames/job123/imagem/fake_img_01.jpg');
    expect(html).not.toContain('file://');
    expect(html).not.toContain('contenteditable="true"');
  });

  test('gerarHtmlExame (Template Clonado) usa URLs web e aplica layout de folha A4 ao vivo', async () => {
    const { html } = await gerarHtmlExame(
      { ...pacienteBase, nome: 'Luna <script>alert(1)</script>' },
      laudoBase,
      ['/tmp/us_01.png'],
      {
        modo_template: 'clonado_pdf',
        font_family: 'Times New Roman, serif',
        font_size_body: '10.5pt',
        font_size_titulo: '14pt',
        cor_primaria: '#223344',
        margin_top: '15mm',
        margin_bottom: '15mm',
        margin_left: '15mm',
        margin_right: '15mm',
        line_height: '1.3',
        paragraph_spacing: '6pt',
        visual_config_json: {
          titleConfig: { text: 'LAUDO PERSONALIZADO' },
          bodyTypography: { fontFamily: 'Times New Roman, serif', fontSize: '10.5pt' }
        }
      },
      {
        usuario: { nome: 'Dr. Teste', crmv: 'CRMV/SP: 1234', nomeClinica: 'Clínica Vet' },
        modoPreviewWeb: true,
        resolverImagemSrc: fakeWebResolver
      }
    );

    expect(html).toContain('class="cloned-page"');
    expect(html).toContain('LAUDO PERSONALIZADO');
    expect(html).toContain('Times New Roman, serif');
    expect(html).toContain('/api/exames/job123/imagem/us_01.png');
    expect(html).not.toContain('file://');
    expect(html).not.toContain('<script>');
  });

  test('construirHtmlLaudo (Perfil Visual Personalizado) mapeia imagens para web e remove contenteditable no preview', () => {
    const html = construirHtmlLaudo(
      pacienteBase,
      laudoBase,
      ['/tmp/us_perfil_1.jpg'],
      {
        usuario: { nome: 'Dra. Ana', crmv: 'CRMV/RJ: 555', nomeClinica: 'Pet Care' },
        perfilLaudo: {
          ativo: true,
          templateVisual: {
            corPrimaria: '#7C3AED',
            fontFamily: 'Georgia, serif',
            fontSizeBody: '11pt'
          }
        },
        modoPreviewWeb: true,
        resolverImagemSrc: fakeWebResolver
      }
    );

    expect(html).toContain('class="page-container"');
    expect(html).toContain('#7C3AED');
    expect(html).toContain('Georgia, serif');
    expect(html).toContain('/api/exames/job123/imagem/us_perfil_1.jpg');
    expect(html).not.toContain('file://');
    expect(html).not.toContain('contenteditable="true"');
  });

  test('gerarHtmlCirurgico gera folha A4 (.preview-a4-sheet) no modo preview e preserva HTML original no modo PDF', () => {
    const dadosCirurgia = {
      data: '09/12/2026',
      procedimento: 'Ovariossalpingohisterectomia Eletiva',
      diagnosticoPreCirurgico: 'Eletiva',
      descricaoProcedimento: 'Acesso mediano ventral e síntese por planos.',
      evolucaoConsideracoes: 'Sem intercorrências.'
    };

    const previewRes = gerarHtmlCirurgico(
      pacienteBase,
      dadosCirurgia,
      ['/downloads/job123/fotos/intraop1.jpg'],
      {
        usuario: { nome: 'Dra. Camila', crmv: 'CRMV/MG: 22904', nomeClinica: 'Vetaro' },
        layout: {
          font_family: 'Verdana, sans-serif',
          font_size_body: '11.5pt',
          cor_primaria: '#0F766E'
        },
        modoPreviewWeb: true,
        resolverImagemSrc: fakeWebResolver
      }
    );

    expect(previewRes.html).toContain('preview-a4-sheet');
    expect(previewRes.html).toContain('preview-a4-anexo');
    expect(previewRes.html).toContain('Verdana, sans-serif');
    expect(previewRes.html).toContain('Ovariossalpingohisterectomia Eletiva');
    expect(previewRes.html).toContain('/downloads/job123/fotos/intraop1.jpg');
    expect(previewRes.html).not.toContain('file://');

    const pdfRes = gerarHtmlCirurgico(
      pacienteBase,
      dadosCirurgia,
      [],
      {
        usuario: { nome: 'Dra. Camila', crmv: 'CRMV/MG: 22904', nomeClinica: 'Vetaro' },
        modoPreviewWeb: false
      }
    );

    expect(pdfRes.html).not.toContain('preview-a4-sheet');
    expect(pdfRes.html).toContain('Ovariossalpingohisterectomia Eletiva');
  });
});
