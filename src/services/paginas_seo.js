/**
 * Páginas Públicas de SEO e Institucionais (SSR) — Vetaro (Onda 2)
 *
 * Serve HTML semântico completo, ultrarrápido e responsivo diretamente do Express
 * para TODOS os visitantes (usuários reais, Googlebot, Bingbot e buscadores de IA),
 * sem cloaking, seguindo o Design System Vetaro (#0A141D / #00D296 / Manrope).
 */

const SEO_BASE_URL = 'https://vetaro.com.br';
const SEO_LASTMOD_PADRAO = '2026-12-11';

function escaparHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escaparJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

const ROTAS_PUBLICAS_SEO = [
  {
    path: '/',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'weekly',
    priority: '1.0'
  },
  {
    path: '/sistema-laudo-ultrassom-veterinario',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'weekly',
    priority: '0.95'
  },
  {
    path: '/modelo-laudo-ultrassom-veterinario',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'weekly',
    priority: '0.95'
  },
  {
    path: '/software-ultrassonografista-volante',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'weekly',
    priority: '0.9'
  },
  {
    path: '/relatorio-cirurgico-veterinario',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'weekly',
    priority: '0.9'
  },
  {
    path: '/valores-referencia-ultrassom-veterinario',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'monthly',
    priority: '0.9'
  },
  {
    path: '/sobre',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'monthly',
    priority: '0.6'
  },
  {
    path: '/privacidade',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'yearly',
    priority: '0.4'
  },
  {
    path: '/termos',
    lastmod: SEO_LASTMOD_PADRAO,
    changefreq: 'yearly',
    priority: '0.4'
  }
];

function gerarSitemapXml(baseUrl = SEO_BASE_URL) {
  const base = String(baseUrl || SEO_BASE_URL).replace(/\/+$/, '');
  const urls = ROTAS_PUBLICAS_SEO.map((rota) => {
    const loc = rota.path === '/' ? `${base}/` : `${base}${rota.path}`;
    return `  <url>
    <loc>${escaparHtml(loc)}</loc>
    <lastmod>${escaparHtml(rota.lastmod)}</lastmod>
    <changefreq>${escaparHtml(rota.changefreq)}</changefreq>
    <priority>${escaparHtml(rota.priority)}</priority>
  </url>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function montarOrganizationSchema() {
  return {
    '@type': 'Organization',
    '@id': `${SEO_BASE_URL}/#organization`,
    name: 'Vetaro',
    url: SEO_BASE_URL,
    logo: `${SEO_BASE_URL}/favicon.png`,
    email: 'contato@vetaro.com.br',
    description:
      'Plataforma brasileira de inteligência artificial para médicos veterinários emitirem laudos de ultrassom e relatórios cirúrgicos com agilidade e controle financeiro volante.'
  };
}

function montarBreadcrumbSchema(titulo, path) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Início',
        item: `${SEO_BASE_URL}/`
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: titulo,
        item: `${SEO_BASE_URL}${path}`
      }
    ]
  };
}

function montarFaqSchema(perguntas = [], idSuffix = '') {
  if (!Array.isArray(perguntas) || perguntas.length === 0) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${SEO_BASE_URL}${idSuffix}#faq`,
    mainEntity: perguntas.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a
      }
    }))
  };
}

function renderizarCtaBox({ titulo, subtitulo, botao = 'Testar 5 laudos grátis sem cartão' }) {
  return `
  <section class="cta-box" aria-label="Chamada para teste gratuito">
    <div class="cta-copy">
      <span class="eyebrow">Teste gratuito · Sem cartão de crédito</span>
      <h2>${escaparHtml(titulo)}</h2>
      <p>${escaparHtml(subtitulo)}</p>
    </div>
    <div class="cta-actions">
      <a class="btn-primary" href="/?acao=cadastro">${escaparHtml(botao)} →</a>
      <a class="btn-secondary" href="/#planos">Ver planos e preços</a>
    </div>
  </section>`;
}

function renderizarBlocoFaq(perguntas = []) {
  if (!Array.isArray(perguntas) || perguntas.length === 0) return '';
  const itens = perguntas
    .map(
      (item) => `
      <details class="faq-item">
        <summary>${escaparHtml(item.q)}</summary>
        <p>${escaparHtml(item.a)}</p>
      </details>`
    )
    .join('');
  return `
  <section class="section" id="duvidas">
    <h2>Perguntas frequentes</h2>
    <div class="faq-list">${itens}</div>
  </section>`;
}

function renderizarLinksRelacionados(pathAtual) {
  const guias = [
    {
      path: '/sistema-laudo-ultrassom-veterinario',
      badge: 'Sistema com IA',
      title: 'Sistema de Laudo de Ultrassom Veterinário',
      desc: 'Como emitir laudos em segundos no seu padrão visual com o Vetaro Studio.'
    },
    {
      path: '/modelo-laudo-ultrassom-veterinario',
      badge: 'Modelo Gratuito',
      title: 'Modelo de Laudo de Ultrassom Veterinário',
      desc: 'Estrutura completa órgão por órgão para cães e gatos + frases de achados.'
    },
    {
      path: '/software-ultrassonografista-volante',
      badge: 'Modo Volante',
      title: 'Software para Ultrassonografista Volante',
      desc: 'Múltiplas clínicas parceiras, logo própria por clínica e extrato Pix.'
    },
    {
      path: '/relatorio-cirurgico-veterinario',
      badge: 'Cirurgia',
      title: 'Relatório Cirúrgico Veterinário',
      desc: 'Modelo em página única e emissão por áudio logo após a cirurgia.'
    },
    {
      path: '/valores-referencia-ultrassom-veterinario',
      badge: 'Tabela Rápida',
      title: 'Valores de Referência Ultrassonografia Abdominal',
      desc: 'Guia de consulta rápida de medidas em cães e gatos.'
    }
  ].filter((g) => g.path !== pathAtual);

  return `
  <section class="section">
    <h2>Continue explorando a Vetaro</h2>
    <div class="related-grid">
      ${guias
        .map(
          (g) => `
        <a class="related-card" href="${escaparHtml(g.path)}">
          <span class="badge">${escaparHtml(g.badge)}</span>
          <h3>${escaparHtml(g.title)}</h3>
          <p>${escaparHtml(g.desc)}</p>
        </a>`
        )
        .join('')}
    </div>
  </section>`;
}

function renderizarLayoutBaseSeo({
  path,
  title,
  description,
  canonicalPath,
  robots = 'index, follow, max-image-preview:large, max-snippet:-1',
  ogType = 'article',
  breadcrumbTitle,
  jsonLdGraph = [],
  conteudoHtml = '',
  incluirRelacionados = true
}) {
  const canonicalUrl = `${SEO_BASE_URL}${canonicalPath || path}`;
  const fullGraph = [
    montarOrganizationSchema(),
    ...(breadcrumbTitle ? [montarBreadcrumbSchema(breadcrumbTitle, canonicalPath || path)] : []),
    ...jsonLdGraph.filter(Boolean)
  ];

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escaparHtml(title)}</title>
  <meta name="description" content="${escaparHtml(description)}" />
  <meta name="robots" content="${escaparHtml(robots)}" />
  <meta name="theme-color" content="#0A141D" />
  <link rel="canonical" href="${escaparHtml(canonicalUrl)}" />

  <meta property="og:type" content="${escaparHtml(ogType)}" />
  <meta property="og:locale" content="pt_BR" />
  <meta property="og:site_name" content="Vetaro" />
  <meta property="og:url" content="${escaparHtml(canonicalUrl)}" />
  <meta property="og:title" content="${escaparHtml(title)}" />
  <meta property="og:description" content="${escaparHtml(description)}" />
  <meta property="og:image" content="${SEO_BASE_URL}/og-image.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />

  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escaparHtml(title)}" />
  <meta name="twitter:description" content="${escaparHtml(description)}" />
  <meta name="twitter:image" content="${SEO_BASE_URL}/og-image.png" />

  <link rel="icon" type="image/x-icon" href="/favicon.ico?v=2" />
  <link rel="icon" type="image/png" href="/favicon.png?v=2" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg?v=2" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />

  <script type="application/ld+json">${escaparJsonLd({ '@context': 'https://schema.org', '@graph': fullGraph })}</script>

  <style>
    :root {
      --bg: #0A141D;
      --surface: #0F1C26;
      --surface-2: #132533;
      --border: #1E3242;
      --text: #F1F5F9;
      --muted: #94A3B8;
      --accent: #00D296;
      --accent-dark: #062E2B;
      --teal: #0D5C56;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.65;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }
    .container { max-width: 1040px; margin: 0 auto; padding: 0 20px; }

    header.topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      backdrop-filter: blur(12px);
      background: rgba(10, 20, 29, 0.88);
      border-bottom: 1px solid var(--border);
    }
    .topbar-inner {
      height: 72px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }
    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 21px;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .brand-mark {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      background: linear-gradient(135deg, #00D296, #0D5C56);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: #062E2B;
      font-weight: 800;
      font-size: 16px;
    }
    .nav-links {
      display: flex;
      align-items: center;
      gap: 22px;
      font-size: 13px;
      font-weight: 600;
      color: #CBD5E1;
    }
    .nav-links a:hover { color: var(--accent); }
    .nav-cta { display: flex; align-items: center; gap: 12px; }

    .btn-primary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 20px;
      border-radius: 999px;
      background: var(--accent);
      color: var(--accent-dark);
      font-weight: 800;
      font-size: 13px;
      transition: transform .15s ease, background .15s ease;
    }
    .btn-primary:hover { background: #00e6a4; transform: translateY(-1px); }
    .btn-secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 20px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-weight: 700;
      font-size: 13px;
    }
    .btn-secondary:hover { border-color: var(--accent); color: var(--accent); }

    main { padding: 36px 0 64px; }
    .breadcrumb {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 18px;
    }
    .breadcrumb a:hover { color: var(--accent); }

    .hero {
      padding: 28px 0 34px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 36px;
    }
    .eyebrow {
      display: inline-block;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--accent);
      background: rgba(0, 210, 150, 0.12);
      border: 1px solid rgba(0, 210, 150, 0.25);
      padding: 5px 12px;
      border-radius: 999px;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 14px;
      font-size: clamp(28px, 4.4vw, 44px);
      line-height: 1.14;
      letter-spacing: -0.025em;
      font-weight: 800;
    }
    .hero p.lead {
      margin: 0 0 24px;
      font-size: 17px;
      color: #CBD5E1;
      max-width: 780px;
    }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    .hero-note { margin-top: 12px; font-size: 12px; color: var(--muted); }

    .section { margin: 40px 0; }
    .section h2 {
      font-size: clamp(21px, 2.8vw, 28px);
      line-height: 1.25;
      margin: 0 0 14px;
      letter-spacing: -0.015em;
    }
    .section h3 {
      font-size: 17px;
      margin: 22px 0 8px;
      color: #F8FAFC;
    }
    .section p { color: #CBD5E1; margin: 0 0 14px; }
    .section ul, .section ol { color: #CBD5E1; padding-left: 20px; margin: 0 0 16px; }
    .section li { margin-bottom: 8px; }

    .grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 22px;
    }
    .card h3 { margin-top: 0; font-size: 16px; }
    .card p { font-size: 14px; color: var(--muted); margin-bottom: 0; }

    .template-box {
      background: #081119;
      border: 1px solid var(--border);
      border-left: 4px solid var(--accent);
      border-radius: 16px;
      padding: 22px 24px;
      font-size: 14px;
      color: #E2E8F0;
      margin: 18px 0;
    }
    .template-box h3 { margin-top: 0; color: var(--accent); font-size: 15px; text-transform: uppercase; letter-spacing: 0.04em; }
    .template-box p { margin: 0 0 10px; color: #E2E8F0; }
    .template-box strong { color: #FFFFFF; }

    .table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); margin: 18px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; min-width: 560px; }
    th, td { padding: 13px 16px; text-align: left; border-bottom: 1px solid var(--border); }
    th { background: var(--surface-2); color: #F8FAFC; font-weight: 800; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
    td { color: #CBD5E1; }
    tr:last-child td { border-bottom: none; }

    .alert-note {
      background: rgba(0, 210, 150, 0.08);
      border: 1px solid rgba(0, 210, 150, 0.28);
      border-radius: 14px;
      padding: 16px 18px;
      font-size: 13.5px;
      color: #D1FAE5;
      margin: 18px 0;
    }

    .cta-box {
      margin: 44px 0;
      padding: 28px;
      border-radius: 24px;
      background: linear-gradient(135deg, #0E2330 0%, #0A2E2C 100%);
      border: 1px solid rgba(0, 210, 150, 0.35);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
    }
    .cta-copy { max-width: 600px; }
    .cta-copy h2 { margin: 0 0 8px; font-size: 24px; }
    .cta-copy p { margin: 0; color: #CBD5E1; font-size: 14.5px; }
    .cta-actions { display: flex; flex-wrap: wrap; gap: 10px; }

    .faq-list { display: grid; gap: 12px; }
    .faq-item {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px 20px;
    }
    .faq-item summary {
      cursor: pointer;
      font-weight: 700;
      font-size: 15px;
      color: #F8FAFC;
      list-style: none;
    }
    .faq-item summary::-webkit-details-marker { display: none; }
    .faq-item p { margin: 12px 0 0; font-size: 14px; color: var(--muted); }

    .related-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .related-card {
      display: block;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px;
      transition: border-color .15s ease;
    }
    .related-card:hover { border-color: var(--accent); }
    .related-card .badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--accent);
      background: rgba(0, 210, 150, 0.14);
      padding: 3px 9px;
      border-radius: 999px;
      margin-bottom: 8px;
    }
    .related-card h3 { margin: 0 0 6px; font-size: 15px; color: #F8FAFC; }
    .related-card p { margin: 0; font-size: 13px; color: var(--muted); }

    footer.site-footer {
      border-top: 1px solid var(--border);
      background: #08131C;
      padding: 36px 0;
      font-size: 13px;
      color: var(--muted);
    }
    .footer-grid { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 24px; }
    .footer-links { display: flex; flex-wrap: wrap; gap: 16px; }
    .footer-links a:hover { color: var(--accent); }

    @media (max-width: 820px) {
      .nav-links { display: none; }
      .grid-2, .grid-3, .related-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a class="brand" href="/">
        <span class="brand-mark">V</span>
        <span>Vetaro</span>
      </a>
      <nav class="nav-links" aria-label="Navegação principal">
        <a href="/sistema-laudo-ultrassom-veterinario">Sistema de Laudos</a>
        <a href="/modelo-laudo-ultrassom-veterinario">Modelos</a>
        <a href="/software-ultrassonografista-volante">Modo Volante</a>
        <a href="/valores-referencia-ultrassom-veterinario">Valores de Referência</a>
        <a href="/#planos">Planos</a>
      </nav>
      <div class="nav-cta">
        <a class="btn-primary" href="/?acao=cadastro">Testar 5 laudos grátis</a>
      </div>
    </div>
  </header>

  <main class="container">
    ${breadcrumbTitle ? `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Início</a><span>/</span><span>${escaparHtml(breadcrumbTitle)}</span></nav>` : ''}
    ${conteudoHtml}
    ${incluirRelacionados ? renderizarLinksRelacionados(path) : ''}
  </main>

  <footer class="site-footer">
    <div class="container footer-grid">
      <div>
        <strong style="color:#F8FAFC;">Vetaro</strong> — Sistema de Laudos de Ultrassom e Cirurgia Veterinária com IA.<br />
        Contato: <a href="mailto:contato@vetaro.com.br" style="color:#00D296;">contato@vetaro.com.br</a>
      </div>
      <div class="footer-links">
        <a href="/">Início</a>
        <a href="/sistema-laudo-ultrassom-veterinario">Sistema de Laudos</a>
        <a href="/modelo-laudo-ultrassom-veterinario">Modelo de Laudo</a>
        <a href="/software-ultrassonografista-volante">Modo Volante</a>
        <a href="/relatorio-cirurgico-veterinario">Relatório Cirúrgico</a>
        <a href="/sobre">Sobre</a>
        <a href="/termos">Termos</a>
        <a href="/privacidade">Privacidade</a>
      </div>
    </div>
  </footer>
</body>
</html>`;
}

// =============================================================================
// 1. /modelo-laudo-ultrassom-veterinario
// =============================================================================
function renderizarPaginaModeloLaudoUltrassom() {
  const path = '/modelo-laudo-ultrassom-veterinario';
  const title = 'Modelo de Laudo de Ultrassom Veterinário (Cães e Gatos) — Exemplo Completo | Vetaro';
  const description =
    'Veja um modelo completo de laudo de ultrassom abdominal veterinário para cães e gatos órgão por órgão, frases para achados comuns e como gerar laudos automaticamente no seu padrão com IA.';

  const faqs = [
    {
      q: 'Qual a ordem ideal dos órgãos em um laudo de ultrassom abdominal veterinário?',
      a: 'Não existe ordem única obrigatória, mas a maioria dos imaginologistas veterinários organiza o laudo por proximidade anatômica da varredura: bexiga urinária, rins, adrenais, baço, fígado, vesícula biliar, estômago, alças intestinais, pâncreas, linfonodos, trato reprodutivo e cavidade peritoneal.'
    },
    {
      q: 'Posso usar meu próprio modelo de laudo dentro da Vetaro?',
      a: 'Sim. Basta enviar de 1 a 10 laudos antigos em PDF e a Vetaro clona automaticamente sua ordem de órgãos, vocabulário, frases de normalidade, cabeçalho, fontes, cores e estilo de conclusão.'
    },
    {
      q: 'O modelo de laudo de ultrassom veterinário serve para cães e gatos?',
      a: 'Sim. A estrutura anatômica é a mesma, respeitando as particularidades de cada espécie (por exemplo, dimensões renais em felinos, morfologia adrenal e espessura de parede gastrointestinal).'
    },
    {
      q: 'A impressão diagnóstica no laudo substitui o diagnóstico clínico?',
      a: 'Não. A impressão diagnóstica reúne os principais diagnósticos diferenciais compatíveis com os achados ultrassonográficos e deve sempre ser correlacionada ao histórico, exame físico e exames laboratoriais pelo médico veterinário clínico.'
    }
  ];

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Guia prático · Ultrassonografia veterinária</span>
        <h1>Modelo de Laudo de Ultrassom Veterinário (Cães e Gatos)</h1>
        <p class="lead">
          Estrutura completa e pronta para referência de um laudo de ultrassonografia abdominal veterinária órgão por órgão, com frases de normalidade, exemplos de alterações frequentes e checklist técnico — ou gere laudos direto das imagens do ultrassom em menos de 30 segundos com a Vetaro.
        </p>
        <div class="hero-actions">
          <a class="btn-primary" href="/?acao=cadastro">Gerar laudo automático com IA (5 grátis) →</a>
          <a class="btn-secondary" href="#exemplo-normal">Ir para o modelo completo</a>
        </div>
        <p class="hero-note">Saída em PDF A4 diagramado + Word (.docx) editável no seu padrão visual e textual.</p>
      </section>

      <section class="section">
        <h2>O que não pode faltar em um laudo de ultrassonografia veterinária</h2>
        <div class="grid-3">
          <div class="card">
            <h3>1. Cabeçalho e Identificação</h3>
            <p>Dados da clínica/volante, nome do paciente, espécie, raça, sexo, idade, tutor, veterinário solicitante e data do exame.</p>
          </div>
          <div class="card">
            <h3>2. Descrição Sistemática por Órgão</h3>
            <p>Dimensões (com medidas em cm), contornos, ecogenicidade, ecotextura, arquitetura interna e relação com estruturas adjacentes.</p>
          </div>
          <div class="card">
            <h3>3. Impressão Diagnóstica e Assinatura</h3>
            <p>Síntese objetiva dos achados relevantes, diferenciais compatíveis, aviso de correlação clínico-laboratorial, nome e CRMV.</p>
          </div>
        </div>
      </section>

      <section class="section" id="exemplo-normal">
        <h2>Exemplo de Laudo de Ultrassom Abdominal Normal (Cão / Gato)</h2>
        <p>Você pode utilizar esta estrutura como referência de padronização clínica para exames abdominais sem alterações evidentes:</p>

        <div class="template-box">
          <h3>Laudo Ultrassonográfico Abdominal — Exemplo Estruturado</h3>
          <p><strong>Paciente:</strong> Thor &nbsp;|&nbsp; <strong>Espécie:</strong> Canina &nbsp;|&nbsp; <strong>Sexo:</strong> Macho castrado &nbsp;|&nbsp; <strong>Idade:</strong> 5 anos &nbsp;|&nbsp; <strong>Tutor(a):</strong> Ana Paula</p>
          <p><strong>Bexiga urinária:</strong> Repleção moderada, contornos regulares, parede normoespessa (0,18 cm) com estratificação preservada e conteúdo anecogênico homogêneo, sem evidências de sedimentos, cálculos ou massas.</p>
          <p><strong>Rins (esquerdo e direito):</strong> Tópicos, simétricos, contornos regulares, dimensões preservadas (RE: 5,20 cm; RD: 5,15 cm), relação corticomedular mantida, ecogenicidade cortical habitual e pelve renal sem dilatação ou litíases.</p>
          <p><strong>Glândulas adrenais:</strong> Tópicas, dimensões preservadas, contornos regulares e ecogenicidade homogênea, sem sinais de nódulos ou mineralizações.</p>
          <p><strong>Baço:</strong> Tópico, dimensões normais, bordos finos e regulares, cápsula lisa, parênquima homogêneo de ecogenicidade preservada e vascularização esplênica habitual.</p>
          <p><strong>Fígado:</strong> Dimensões preservadas, bordos afilados e regulares, parênquima homogêneo de ecogenicidade habitual, arquitetura vascular hepática e portal preservadas.</p>
          <p><strong>Vesícula biliar:</strong> Moderadamente repleta, parede fina e regular, conteúdo anecogênico homogêneo, sem evidências de lama biliar, cálculos ou dilatação de ductos biliares.</p>
          <p><strong>Estômago:</strong> Conteúdo gasoso/mucoso habitual, parede com espessura e estratificação preservadas e motilidade presente ao exame.</p>
          <p><strong>Alças intestinais:</strong> Distribuição anatômica preservada, paredes normoespessas com camadas bem definidas, conteúdo mucoso/gasoso habitual e peristaltismo evolutivo.</p>
          <p><strong>Pâncreas:</strong> Topografia habitual, parênquima homogêneo e ecogenicidade preservada em relação ao mesentério adjacente, sem sinais de edema peripancreático.</p>
          <p><strong>Linfonodos abdominais e cavidade peritoneal:</strong> Linfonodos ilíacos e mesentéricos sem sinais de linfadenomegalia. Ausência de líquido livre (efusão) ou massas em cavidade peritoneal.</p>
          <p><strong>Impressão Diagnóstica:</strong> Estudo ultrassonográfico abdominal dentro dos limites da normalidade para a espécie e faixa etária no momento do exame. <em>A interpretação dos achados deve ser correlacionada ao histórico e quadro clínico pelo médico veterinário responsável.</em></p>
        </div>
      </section>

      <section class="section">
        <h2>Fraseologia de achados frequentes na rotina de pequenos animais</h2>
        <div class="grid-2">
          <div class="card">
            <h3>Cistite / Sedimento Vesical</h3>
            <p>Parede vesical difusamente espessada e irregular, principalmente em região cranioventral, associada a moderada quantidade de sedimento ecogênico em suspensão que se desloca à movimentação.</p>
          </div>
          <div class="card">
            <h3>Lama Biliar / Colecistopatia</h3>
            <p>Vesícula biliar moderadamente repleta apresentando conteúdo ecogênico amorfo depositado em região gravitacional (lama biliar), sem formação de sombra acústica posterior.</p>
          </div>
          <div class="card">
            <h3>Alterações Renais Crônicas</h3>
            <p>Rins com contornos discretamente irregulares, aumento difuso da ecogenicidade cortical e perda parcial da definição corticomedular — achados compatíveis com nefropatia crônica (correlacionar com perfil renal e urinálise).</p>
          </div>
          <div class="card">
            <h3>Esplenomegalia / Nódulo Esplênico</h3>
            <p>Baço com dimensões discretamente aumentadas e bordos arredondados, evidenciando formação nodular bem delimitada em cauda esplênica — considerar hiperplasia nodular benigna, hematoma ou processo neoplásico entre os diferenciais.</p>
          </div>
        </div>
      </section>

      ${renderizarCtaBox({
        titulo: 'Chega de digitar laudos no Word até tarde da noite',
        subtitulo:
          'Envie as fotos do ultrassom (Mindray, GE, Esaote, Chison ou qualquer aparelho), revise lado a lado no Vetaro Studio e entregue o PDF pronto no WhatsApp em 1 clique — no seu padrão exato.'
      })}

      ${renderizarBlocoFaq(faqs)}
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    breadcrumbTitle: 'Modelo de Laudo de Ultrassom Veterinário',
    jsonLdGraph: [
      {
        '@type': 'Article',
        headline: 'Modelo de Laudo de Ultrassom Veterinário (Cães e Gatos)',
        description,
        inLanguage: 'pt-BR',
        datePublished: '2026-11-23',
        dateModified: SEO_LASTMOD_PADRAO,
        author: { '@id': `${SEO_BASE_URL}/#organization` },
        publisher: { '@id': `${SEO_BASE_URL}/#organization` },
        mainEntityOfPage: `${SEO_BASE_URL}${path}`
      },
      montarFaqSchema(faqs, path)
    ],
    conteudoHtml
  });
}

// =============================================================================
// 2. /sistema-laudo-ultrassom-veterinario
// =============================================================================
function renderizarPaginaSistemaLaudoUltrassom() {
  const path = '/sistema-laudo-ultrassom-veterinario';
  const title = 'Sistema de Laudo de Ultrassom Veterinário com IA — Vetaro';
  const description =
    'Emita laudos de ultrassom veterinário em segundos com IA no seu padrão visual. Compatível com Mindray, GE, Esaote e multimarcas, revisão no Vetaro Studio, PDF + Word e envio no WhatsApp.';

  const faqs = [
    {
      q: 'Como funciona a geração de laudo de ultrassom veterinário com IA na Vetaro?',
      a: 'Você envia as capturas do aparelho de ultrassom, a IA identifica os órgãos, lê os calipers (medidas) e extrai os dados do paciente, montando o laudo estruturado no seu padrão visual e textual para você revisar no Vetaro Studio antes de finalizar.'
    },
    {
      q: 'O sistema funciona com aparelhos Mindray, GE, Esaote e outras marcas?',
      a: 'Sim. A Vetaro aceita imagens exportadas em JPG/PNG de praticamente qualquer equipamento de ultrassonografia veterinária (Mindray, GE, Esaote, Samsung, Sonosite, Chison, Vinno, entre outros).'
    },
    {
      q: 'Os laudos saem em PDF e também em Word editável?',
      a: 'Sim. Todo exame finalizado gera automaticamente o PDF A4 pronto para entrega e o arquivo Word (.docx) editável, além de link privado para envio em 1 clique no WhatsApp.'
    },
    {
      q: 'Quanto custa o sistema de laudos veterinários Vetaro?',
      a: 'Você começa com 5 laudos de ultrassom gratuitos sem cartão de crédito. Depois, os planos partem de R$ 99/mês (anual) ou R$ 119/mês (mensal) no plano Solo / Volante.'
    }
  ];

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Software para Diagnóstico por Imagem Veterinária</span>
        <h1>Sistema de Laudo de Ultrassom Veterinário com Inteligência Artificial</h1>
        <p class="lead">
          Transforme as capturas do seu aparelho de ultrassom em laudos completos no seu padrão visual e textual em menos de 30 segundos. Revise no Vetaro Studio com sincronização imagem-órgão, entregue no WhatsApp com resumo ao tutor e elimine horas de digitação manual.
        </p>
        <div class="hero-actions">
          <a class="btn-primary" href="/?acao=cadastro">Começar com 5 laudos grátis →</a>
          <a class="btn-secondary" href="/modelo-laudo-ultrassom-veterinario">Ver modelo de laudo</a>
        </div>
        <p class="hero-note">Sem instalação · 100% web · Funciona no computador, tablet ou celular.</p>
      </section>

      <section class="section">
        <h2>Por que veterinários escolhem a Vetaro para laudos de ultrassom</h2>
        <div class="grid-3">
          <div class="card">
            <h3>Leitura de Imagens e Calipers</h3>
            <p>Visão computacional multimodal preparada para ultrassonografia veterinária: lê medidas, organiza até 25 capturas por exame e reduz trabalho repetitivo.</p>
          </div>
          <div class="card">
            <h3>Clonagem do Seu Padrão em PDF</h3>
            <p>Suba de 1 a 10 laudos antigos seus e a plataforma reproduz sua ordem anatômica, vocabulário preferido, cores, fontes, cabeçalho e assinatura.</p>
          </div>
          <div class="card">
            <h3>Vetaro Studio (Modo Análise)</h3>
            <p>Revise a imagem ampliada (zoom 3x, brilho e contraste) ao lado do texto do órgão correspondente com sincronização automática imagem ↔ laudo.</p>
          </div>
          <div class="card">
            <h3>Entrega em 1 Clique no WhatsApp</h3>
            <p>Link digital privado (LGPD, não indexado), QR Code opcional no rodapé do PDF, confirmação de leitura e resumo empático em linguagem acessível ao tutor.</p>
          </div>
          <div class="card">
            <h3>PDF A4 Oficial + Word (.docx)</h3>
            <p>Saída dupla imediata com grade de imagens configurável, cabeçalho profissional, CRMV e histórico seguro em nuvem para consulta ou reenvio.</p>
          </div>
          <div class="card">
            <h3>Modo Volante Integrado</h3>
            <p>Cadastre clínicas parceiras, use a logo da clínica no cabeçalho quando precisar e gere o Extrato de Cobrança em PDF com chave Pix no fim do mês.</p>
          </div>
        </div>
      </section>

      <section class="section">
        <h2>Comparativo: fluxo tradicional no Word vs. Vetaro</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Etapa da rotina</th>
                <th>Fluxo manual (Word + pastas)</th>
                <th>Com a Vetaro</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Digitação e medidas</strong></td>
                <td>Copiar medidas imagem por imagem e editar modelo manualmente (10–20 min/exame)</td>
                <td>Pré-laudo estruturado com medidas extraídas em ~30 segundos para revisão médica</td>
              </tr>
              <tr>
                <td><strong>Montagem das fotos</strong></td>
                <td>Redimensionar, alinhar grade e formatar quebras de página no Word</td>
                <td>Diagramação automática em PDF A4 + Word editável no seu layout</td>
              </tr>
              <tr>
                <td><strong>Envio ao tutor / clínica</strong></td>
                <td>Salvar PDF, renomear arquivo, procurar contato e escrever explicação</td>
                <td>1 clique para WhatsApp com link privado, aviso de visualização e resumo ao tutor</td>
              </tr>
              <tr>
                <td><strong>Fechamento volante</strong></td>
                <td>Planilhas manuais de exames por clínica e cobranças avulsas</td>
                <td>Painel de recebíveis, repasses, baixa em lote e Extrato PDF com chave Pix</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      ${renderizarCtaBox({
        titulo: 'Teste na prática com um exame real seu hoje mesmo',
        subtitulo:
          'Crie sua conta gratuita em menos de 1 minuto, ganhe 5 laudos de ultrassom completos sem cartão de crédito e veja o Vetaro Studio funcionando com suas próprias imagens.'
      })}

      ${renderizarBlocoFaq(faqs)}
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    ogType: 'website',
    breadcrumbTitle: 'Sistema de Laudo de Ultrassom Veterinário',
    jsonLdGraph: [
      {
        '@type': 'SoftwareApplication',
        name: 'Vetaro — Sistema de Laudo de Ultrassom Veterinário',
        applicationCategory: 'MedicalApplication',
        operatingSystem: 'Web',
        inLanguage: 'pt-BR',
        url: `${SEO_BASE_URL}${path}`,
        description,
        publisher: { '@id': `${SEO_BASE_URL}/#organization` }
      },
      montarFaqSchema(faqs, path)
    ],
    conteudoHtml
  });
}

// =============================================================================
// 3. /software-ultrassonografista-volante
// =============================================================================
function renderizarPaginaVolante() {
  const path = '/software-ultrassonografista-volante';
  const title = 'Software para Ultrassonografista Veterinário Volante — Laudos e Financeiro | Vetaro';
  const description =
    'Feito para o imaginologista veterinário volante: emita laudos com a logo de cada clínica parceira, envie no WhatsApp da recepção e feche o mês com Extrato de Cobrança em PDF e chave Pix.';

  const faqs = [
    {
      q: 'Posso emitir laudos com a logo da clínica parceira onde realizei o exame?',
      a: 'Sim. No Modo Volante você cadastra cada clínica parceira e escolhe se o cabeçalho dos laudos dela sai com sua marca pessoal ou com a logo própria da clínica parceira.'
    },
    {
      q: 'Como funciona o controle de repasses e recebíveis por clínica?',
      a: 'Ao cadastrar a clínica parceira, você define valor padrão de ultrassom, valor de cirurgia e percentual de repasse. Cada laudo emitido já gera automaticamente o lançamento financeiro para você acompanhar quem pagou, dar baixa em lote e evitar esquecimentos.'
    },
    {
      q: 'Como faço a cobrança das clínicas no fim do mês?',
      a: 'Com um clique você gera o Extrato de Cobrança mensal em PDF por clínica parceira — listando todos os pacientes, datas, exames, valor líquido a receber e sua chave Pix — ou exporta tudo em CSV para Excel.'
    }
  ];

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Modo Volante · Gestão para Imaginologistas</span>
        <h1>Software para Ultrassonografista Veterinário Volante: Laudos + Financeiro no Mesmo Lugar</h1>
        <p class="lead">
          Quem atende em 3, 5 ou 15 clínicas parceiras perde horas trocando cabeçalhos no Word, enviando PDFs para recepções diferentes e conferindo planilhas no fim do mês. A Vetaro resolve do exame ao Pix em um único fluxo.
        </p>
        <div class="hero-actions">
          <a class="btn-primary" href="/?acao=cadastro">Testar Modo Volante grátis (5 laudos) →</a>
          <a class="btn-secondary" href="/#planos">Comparar planos Solo e Pro</a>
        </div>
      </section>

      <section class="section">
        <h2>Tudo o que o veterinário volante precisa na rua e no fechamento do mês</h2>
        <div class="grid-2">
          <div class="card">
            <h3>Logo própria por clínica parceira</h3>
            <p>Selecione a clínica no topo antes de emitir o exame e o laudo já sai com a identidade visual correta (sua marca ou cabeçalho personalizado do parceiro), sem editar arquivos manualmente.</p>
          </div>
          <div class="card">
            <h3>Valores e repasses automáticos</h3>
            <p>Configure tabela padrão e percentual de repasse de cada clínica. A cada laudo emitido, o valor líquido entra automaticamente no seu painel financeiro volante.</p>
          </div>
          <div class="card">
            <h3>Extrato de Cobrança em PDF com Pix</h3>
            <p>No fechamento da quinzena ou do mês, gere um PDF profissional por clínica contendo data, paciente, procedimento, total líquido e sua chave Pix pronta para pagamento.</p>
          </div>
          <div class="card">
            <h3>WhatsApp da recepção já cadastrado</h3>
            <p>Envie o link privado do laudo em 1 clique direto para o WhatsApp da clínica solicitante ou do tutor, acompanhando quando o documento foi visualizado.</p>
          </div>
        </div>
      </section>

      <section class="section">
        <h2>Fluxo de 4 passos na rotina volante</h2>
        <ol>
          <li><strong>Selecione a clínica parceira:</strong> ao abrir o gerador, escolha em qual clínica o exame foi realizado (ou atendimento particular).</li>
          <li><strong>Gere e revise o laudo:</strong> suba as capturas do ultrassom portátil e faça a conferência rápida no Vetaro Studio.</li>
          <li><strong>Entregue no WhatsApp:</strong> mande o link privado + PDF para a recepção ou tutor em um clique.</li>
          <li><strong>Feche o mês sem planilhas:</strong> filtre pendentes por clínica, dê baixa em lote e envie o Extrato em PDF com Pix.</li>
        </ol>
      </section>

      ${renderizarCtaBox({
        titulo: 'Organize suas clínicas parceiras e ganhe horas toda semana',
        subtitulo:
          'Teste 5 laudos gratuitos sem cartão de crédito e descubra como é fechar o mês sem perder nenhum exame em planilhas.'
      })}

      ${renderizarBlocoFaq(faqs)}
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    ogType: 'website',
    breadcrumbTitle: 'Software para Ultrassonografista Volante',
    jsonLdGraph: [
      {
        '@type': 'SoftwareApplication',
        name: 'Vetaro — Modo Volante para Ultrassonografistas Veterinários',
        applicationCategory: 'MedicalApplication',
        operatingSystem: 'Web',
        inLanguage: 'pt-BR',
        url: `${SEO_BASE_URL}${path}`,
        description,
        publisher: { '@id': `${SEO_BASE_URL}/#organization` }
      },
      montarFaqSchema(faqs, path)
    ],
    conteudoHtml
  });
}

// =============================================================================
// 4. /relatorio-cirurgico-veterinario
// =============================================================================
function renderizarPaginaRelatorioCirurgico() {
  const path = '/relatorio-cirurgico-veterinario';
  const title = 'Relatório Cirúrgico Veterinário: Modelo + Geração por Áudio com IA | Vetaro';
  const description =
    'Veja o modelo completo de relatório cirúrgico veterinário e descubra como ditar sua cirurgia por áudio na Vetaro para gerar PDF A4 em página única + Word (.docx) ilimitadamente.';

  const faqs = [
    {
      q: 'Quantos relatórios cirúrgicos posso gerar na Vetaro?',
      a: 'Relatórios cirúrgicos são ilimitados na Vetaro, inclusive para quem está testando ou usando os planos pagos, com saída em PDF A4 oficial e Word (.docx) editável.'
    },
    {
      q: 'Posso gravar um áudio logo após sair do centro cirúrgico?',
      a: 'Sim. Você pode ditar os detalhes da cirurgia por áudio, colar texto livre ou importar documentos Word (.docx) e Apple Pages (.pages) — a IA organiza tudo no seu modelo cirúrgico institucional.'
    },
    {
      q: 'O relatório cirúrgico permite anexar fotos do procedimento?',
      a: 'Sim. O relatório principal é diagramado em página única limpa e você pode incluir um anexo fotográfico opcional com as imagens do transoperatório.'
    }
  ];

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Cirurgia Veterinária · Relatórios Ilimitados</span>
        <h1>Relatório Cirúrgico Veterinário: Modelo Estruturado e Emissão por Áudio com IA</h1>
        <p class="lead">
          Sair de uma cirurgia longa e ainda ter que digitar toda a descrição técnica no computador consome tempo precioso. Na Vetaro, você grava um áudio de 30 segundos (ou envia suas anotações) e recebe o relatório cirúrgico completo em PDF A4 e Word editável no seu padrão.
        </p>
        <div class="hero-actions">
          <a class="btn-primary" href="/?acao=cadastro">Criar relatórios cirúrgicos grátis →</a>
          <a class="btn-secondary" href="#estrutura-cirurgica">Ver modelo de relatório</a>
        </div>
      </section>

      <section class="section" id="estrutura-cirurgica">
        <h2>Estrutura essencial de um relatório cirúrgico veterinário</h2>
        <div class="template-box">
          <h3>Modelo de Relatório Cirúrgico — Estrutura Institucional</h3>
          <p><strong>Identificação:</strong> Paciente, espécie, raça, sexo, idade, peso, tutor(a), clínica e data do procedimento.</p>
          <p><strong>Equipe Cirúrgica:</strong> Cirurgião(ã) responsável (com CRMV), auxiliar e médico veterinário anestesista.</p>
          <p><strong>Diagnóstico / Indicação Cirúrgica:</strong> Ex.: Piometra fechada / Urolitíase vesical / Neoplasia mamária.</p>
          <p><strong>Procedimento Realizado:</strong> Ex.: Ovariohisterectomia terapêutica (OSH) / Cistotomia / Mastectomia unilateral.</p>
          <p><strong>Descrição Técnica do Procedimento:</strong> Posicionamento, antissepsia, acesso cirúrgico (diérese), achados transoperatórios, hemostasia, técnica executada, lavagem cavitária e síntese por planos com fios e padrões de sutura utilizados.</p>
          <p><strong>Intercorrências e Material Enviado:</strong> Registro de eventuais intercorrências transoperatórias e amostras encaminhadas para exame histopatológico ou cultura.</p>
          <p><strong>Prognóstico e Recomendações Pós-operatórias:</strong> Orientações gerais de monitorização, analgesia, curativo e retorno conforme prescrição do clínico/cirurgião.</p>
        </div>
      </section>

      <section class="section">
        <h2>Biblioteca com modelos cirúrgicos prontos e personalizáveis</h2>
        <p>A Vetaro já inclui biblioteca de modelos cirúrgicos veterinários personalizáveis — e você também pode criar os seus próprios padrões a partir de arquivos <code>.docx</code> ou <code>.pages</code>:</p>
        <div class="grid-3">
          <div class="card"><h3>Tecidos Moles</h3><p>OSH eletiva e terapêutica (piometra), orquiectomia, cistotomia, esplenectomia, enterotomia e gastrotomia.</p></div>
          <div class="card"><h3>Oncologia e Reconstrutiva</h3><p>Mastectomia regional/unilateral, nodulectomias cutâneas, flaps reconstrutivos e envio para histopatologia.</p></div>
          <div class="card"><h3>Hérnias e Procedimentos Gerais</h3><p>Herniorrafia umbilical, inguinal e perineal, profilaxia dentária/extrações e procedimentos emergenciais.</p></div>
        </div>
      </section>

      ${renderizarCtaBox({
        titulo: 'Dite sua cirurgia no pós-operatório e entregue o PDF em segundos',
        subtitulo:
          'Relatórios cirúrgicos ilimitados + 5 laudos de ultrassom grátis para testar a Vetaro sem cartão de crédito.'
      })}

      ${renderizarBlocoFaq(faqs)}
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    breadcrumbTitle: 'Relatório Cirúrgico Veterinário',
    jsonLdGraph: [
      {
        '@type': 'Article',
        headline: 'Relatório Cirúrgico Veterinário: Modelo Estruturado e Emissão por Áudio com IA',
        description,
        inLanguage: 'pt-BR',
        datePublished: '2026-12-11',
        dateModified: SEO_LASTMOD_PADRAO,
        author: { '@id': `${SEO_BASE_URL}/#organization` },
        publisher: { '@id': `${SEO_BASE_URL}/#organization` },
        mainEntityOfPage: `${SEO_BASE_URL}${path}`
      },
      montarFaqSchema(faqs, path)
    ],
    conteudoHtml
  });
}

// =============================================================================
// 5. /valores-referencia-ultrassom-veterinario
// =============================================================================
function renderizarPaginaValoresReferencia() {
  const path = '/valores-referencia-ultrassom-veterinario';
  const title = 'Valores de Referência Ultrassonografia Abdominal em Cães e Gatos | Vetaro';
  const description =
    'Tabela prática de valores de referência na ultrassonografia abdominal veterinária de cães e gatos: rins, adrenais, parede gástrica, duodeno, jejuno, cólon, bexiga e ducto biliar.';

  const faqs = [
    {
      q: 'Os valores de referência ultrassonográficos variam conforme o porte do cão?',
      a: 'Sim. Estruturas como rins, glândulas adrenais, alças intestinais e ducto biliar variam significativamente entre cães de pequeno, médio e grande porte. Por isso, relações como rim/aorta (R/Ao) e faixas estratificadas por peso corporal são essenciais na interpretação.'
    },
    {
      q: 'A Vetaro lê automaticamente as medidas (calipers) das imagens do ultrassom?',
      a: 'Sim. Ao enviar as capturas do aparelho de ultrassom, a Vetaro identifica os valores medidos nos calipers e incorpora as medidas diretamente no texto do órgão correspondente para revisão médica no Vetaro Studio.'
    }
  ];

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Tabela de Consulta Rápida · Pequenos Animais</span>
        <h1>Valores de Referência na Ultrassonografia Abdominal de Cães e Gatos</h1>
        <p class="lead">
          Guia de consulta rápida com as principais medidas ultrassonográficas abdominais utilizadas na rotina de diagnóstico por imagem veterinária. Salve esta página nos favoritos para consultar durante seus exames.
        </p>
        <div class="hero-actions">
          <a class="btn-primary" href="/?acao=cadastro">Automatizar meus laudos na Vetaro →</a>
          <a class="btn-secondary" href="/modelo-laudo-ultrassom-veterinario">Ver modelo de laudo abdominal</a>
        </div>
      </section>

      <div class="alert-note">
        <strong>Nota técnica:</strong> Os valores abaixo representam faixas amplamente descritas na literatura clássica de ultrassonografia veterinária (Penninck &amp; d’Anjou; Mattoon &amp; Nyland) para referência rápida. A interpretação final deve sempre considerar porte, raça, idade, estado de repleção e correlação clínica.
      </div>

      <section class="section">
        <h2>Trato Gastrointestinal (Espessura de Parede)</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Estrutura</th>
                <th>Cães (referência usual)</th>
                <th>Gatos (referência usual)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Estômago</strong></td>
                <td>0,30 a 0,50 cm (entre pregas)</td>
                <td>0,20 a 0,40 cm (entre pregas)</td>
              </tr>
              <tr>
                <td><strong>Duodeno</strong></td>
                <td>&lt; 20 kg: até 0,51 cm &nbsp;|&nbsp; 20–30 kg: até 0,53 cm &nbsp;|&nbsp; &gt; 30 kg: até 0,60 cm</td>
                <td>0,20 a 0,25 cm</td>
              </tr>
              <tr>
                <td><strong>Jejuno</strong></td>
                <td>&lt; 20 kg: até 0,41 cm &nbsp;|&nbsp; 20–40 kg: até 0,44 cm &nbsp;|&nbsp; &gt; 40 kg: até 0,47 cm</td>
                <td>0,20 a 0,25 cm</td>
              </tr>
              <tr>
                <td><strong>Íleo</strong></td>
                <td>Aproximadamente 0,30 a 0,45 cm (conforme porte)</td>
                <td>0,25 a 0,32 cm</td>
              </tr>
              <tr>
                <td><strong>Cólon</strong></td>
                <td>0,15 a 0,30 cm</td>
                <td>0,14 a 0,25 cm</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="section">
        <h2>Sistema Urinário, Adrenais e Trato Biliar</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Estrutura</th>
                <th>Cães</th>
                <th>Gatos</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Rins (comprimento / razão R/Ao)</strong></td>
                <td>Razão Rim/Aorta (R/Ao): 5,5 a 9,1</td>
                <td>Comprimento: 3,0 a 4,3 cm (média ~3,5–4,0 cm)</td>
              </tr>
              <tr>
                <td><strong>Bexiga urinária (parede)</strong></td>
                <td>0,14 a 0,23 cm (moderadamente repleta)</td>
                <td>0,13 a 0,17 cm (moderadamente repleta)</td>
              </tr>
              <tr>
                <td><strong>Adrenais (espessura polo caudal)</strong></td>
                <td>&lt; 10 kg: até 0,54 cm &nbsp;|&nbsp; 10–30 kg: até 0,68 cm &nbsp;|&nbsp; &gt; 30 kg: até 0,80 cm</td>
                <td>0,30 a 0,48 cm (comprimento ~0,9 a 1,1 cm)</td>
              </tr>
              <tr>
                <td><strong>Vesícula biliar (parede)</strong></td>
                <td>Até 0,20 cm (geralmente &lt; 0,15 cm)</td>
                <td>Até 0,10 cm</td>
              </tr>
              <tr>
                <td><strong>Ducto biliar comum</strong></td>
                <td>Até 0,30 cm</td>
                <td>Até 0,40 cm</td>
              </tr>
              <tr>
                <td><strong>Linfonodos jejunais (espessura)</strong></td>
                <td>Geralmente &lt; 0,50 a 0,80 cm (conforme porte/idade)</td>
                <td>Geralmente &lt; 0,40 a 0,50 cm</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      ${renderizarCtaBox({
        titulo: 'Deixe a IA ler seus calipers e redigir o laudo no seu padrão',
        subtitulo:
          'Com a Vetaro você envia as capturas do ultrassom, revisa todas as medidas lado a lado no Vetaro Studio e entrega o PDF pronto em segundos.'
      })}

      ${renderizarBlocoFaq(faqs)}
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    breadcrumbTitle: 'Valores de Referência Ultrassonografia Abdominal',
    jsonLdGraph: [
      {
        '@type': 'Article',
        headline: 'Valores de Referência na Ultrassonografia Abdominal de Cães e Gatos',
        description,
        inLanguage: 'pt-BR',
        datePublished: '2026-12-11',
        dateModified: SEO_LASTMOD_PADRAO,
        author: { '@id': `${SEO_BASE_URL}/#organization` },
        publisher: { '@id': `${SEO_BASE_URL}/#organization` },
        mainEntityOfPage: `${SEO_BASE_URL}${path}`
      },
      montarFaqSchema(faqs, path)
    ],
    conteudoHtml
  });
}

// =============================================================================
// 6. /sobre
// =============================================================================
function renderizarPaginaSobre() {
  const path = '/sobre';
  const title = 'Sobre a Vetaro — Inteligência Artificial para Medicina Veterinária';
  const description =
    'Conheça a Vetaro: plataforma brasileira criada para devolver tempo aos médicos veterinários na emissão de laudos de ultrassom, relatórios cirúrgicos e gestão volante.';

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Institucional</span>
        <h1>Sobre a Vetaro</h1>
        <p class="lead">
          A Vetaro nasceu dentro da rotina real de clínicas veterinárias e imaginologistas volantes brasileiros com um objetivo claro: eliminar o trabalho burocrático de digitar laudos e montar planilhas, sem abrir mão do rigor técnico e da identidade visual de cada médico veterinário.
        </p>
      </section>

      <section class="section">
        <h2>Nossa filosofia clínica e tecnológica</h2>
        <div class="grid-3">
          <div class="card">
            <h3>O veterinário sempre no controle</h3>
            <p>A IA acelera leitura de imagens, organização anatômica e diagramação, mas a revisão e a assinatura clínica pertencem exclusivamente ao médico veterinário com CRMV ativo.</p>
          </div>
          <div class="card">
            <h3>Fidelidade ao seu padrão</h3>
            <p>Em vez de impor um laudo genérico, a Vetaro aprende a partir dos seus PDFs reais — respeitando sua ordem de órgãos, vocabulário, fontes e identidade visual.</p>
          </div>
          <div class="card">
            <h3>Privacidade e LGPD por padrão</h3>
            <p>Links públicos de compartilhamento de laudos são protegidos por tokens criptográficos não indexados em buscadores (<code>noindex</code>) e controle de ativação pelo profissional.</p>
          </div>
        </div>
      </section>

      <section class="section">
        <h2>Fale com a equipe Vetaro</h2>
        <p>Dúvidas técnicas, parcerias com hospitais veterinários ou suporte comercial: escreva para <a href="mailto:contato@vetaro.com.br" style="color:#00D296;font-weight:700;">contato@vetaro.com.br</a>.</p>
      </section>

      ${renderizarCtaBox({
        titulo: 'Experimente a Vetaro na sua rotina',
        subtitulo: 'Comece gratuitamente com 5 laudos de ultrassom completos e relatórios cirúrgicos ilimitados.'
      })}
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    ogType: 'website',
    breadcrumbTitle: 'Sobre a Vetaro',
    conteudoHtml
  });
}

// =============================================================================
// 7. /privacidade
// =============================================================================
function renderizarPaginaPrivacidade() {
  const path = '/privacidade';
  const title = 'Política de Privacidade e LGPD — Vetaro';
  const description =
    'Entenda como a Vetaro protege os dados cadastrais, imagens de exames e laudos veterinários conforme a Lei Geral de Proteção de Dados (LGPD).';

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Conformidade LGPD</span>
        <h1>Política de Privacidade — Vetaro</h1>
        <p class="lead">Última atualização: 11 de dezembro de 2026. Transparência sobre como coletamos, armazenamos e protegemos dados na plataforma Vetaro.</p>
      </section>

      <section class="section">
        <h2>1. Dados coletados e finalidade</h2>
        <p>Coletamos apenas os dados necessários para autenticação do médico veterinário (nome, e-mail, CRMV, assinatura e identidade visual da clínica), emissão dos laudos de ultrassom e relatórios cirúrgicos solicitados, faturamento de assinaturas e controle financeiro volante cadastrado pelo próprio usuário.</p>

        <h2>2. Isolamento multi-tenant e links privados de laudos</h2>
        <p>Cada conta possui isolamento de acesso aos seus exames, modelos e clínicas parceiras. Quando o veterinário opta por compartilhar um laudo pelo WhatsApp, o documento é acessado por link com token aleatório protegido por cabeçalhos <code>X-Robots-Tag: noindex, nofollow, noarchive</code> para não ser indexado por mecanismos de busca, podendo ser revogado a qualquer momento no histórico.</p>

        <h2>3. Compartilhamento com provedores essenciais</h2>
        <p>Para operar a plataforma com segurança, utilizamos provedores especializados de infraestrutura em nuvem, processamento de IA multimodal, autenticação Google e processamento de pagamentos (Stripe), sem comercialização de dados pessoais a terceiros.</p>

        <h2>4. Direitos do titular e contato</h2>
        <p>Nos termos da LGPD (Lei nº 13.709/2018), você pode solicitar acesso, correção ou exclusão de seus dados a qualquer momento pelo e-mail <a href="mailto:contato@vetaro.com.br" style="color:#00D296;font-weight:700;">contato@vetaro.com.br</a>.</p>
      </section>
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    ogType: 'website',
    breadcrumbTitle: 'Política de Privacidade',
    conteudoHtml,
    incluirRelacionados: false
  });
}

// =============================================================================
// 8. /termos
// =============================================================================
function renderizarPaginaTermos() {
  const path = '/termos';
  const title = 'Termos de Uso — Vetaro';
  const description =
    'Termos de Uso da plataforma Vetaro para emissão assistida por IA de laudos de ultrassom e relatórios cirúrgicos veterinários.';

  const conteudoHtml = `
    <article>
      <section class="hero">
        <span class="eyebrow">Condições de Uso</span>
        <h1>Termos de Uso — Vetaro</h1>
        <p class="lead">Última atualização: 11 de dezembro de 2026. Regras de utilização da plataforma Vetaro por médicos veterinários, clínicas e hospitais.</p>
      </section>

      <section class="section">
        <h2>1. Objeto e natureza de apoio à redação</h2>
        <p>A Vetaro é uma ferramenta tecnológica de produtividade e apoio à redação e diagramação de laudos ultrassonográficos e relatórios cirúrgicos veterinários. A plataforma não substitui o julgamento clínico, o diagnóstico veterinário nem a responsabilidade técnica profissional.</p>

        <h2>2. Responsabilidade exclusiva do médico veterinário</h2>
        <p>Todo conteúdo gerado com auxílio de inteligência artificial (incluindo descrições por órgão, impressões diagnósticas e resumos em linguagem simples ao tutor) deve ser obrigatoriamente revisado, validado e aprovado pelo médico veterinário legalmente habilitado (CRMV ativo) antes da entrega ao tutor ou à clínica solicitante.</p>

        <h2>3. Degustação gratuita, planos e cancelamento</h2>
        <p>Novas contas recebem 5 laudos de ultrassom gratuitos para avaliação sem necessidade de cartão de crédito. Os planos pagos (Solo / Volante, Especialista Pro e Clínica &amp; Hospital 24h) não possuem fidelidade nem multa de cancelamento, podendo ser gerenciados diretamente no painel de assinatura.</p>

        <h2>4. Suporte e contato</h2>
        <p>Para dúvidas sobre estes Termos de Uso, entre em contato pelo e-mail <a href="mailto:contato@vetaro.com.br" style="color:#00D296;font-weight:700;">contato@vetaro.com.br</a>.</p>
      </section>
    </article>
  `;

  return renderizarLayoutBaseSeo({
    path,
    title,
    description,
    ogType: 'website',
    breadcrumbTitle: 'Termos de Uso',
    conteudoHtml,
    incluirRelacionados: false
  });
}

// =============================================================================
// 404 SEO-friendly (evita Soft 404 no Google Search Console)
// =============================================================================
function renderizarPagina404Seo(caminhoSolicitado = '') {
  const conteudoHtml = `
    <section class="hero" style="text-align:center;">
      <span class="eyebrow">Erro 404</span>
      <h1>Página não encontrada</h1>
      <p class="lead" style="margin:0 auto 24px;">
        O endereço <code>${escaparHtml(caminhoSolicitado || '/')}</code> não existe ou foi movido. Use os links abaixo para voltar à Vetaro ou acessar nossos guias veterinários.
      </p>
      <div class="hero-actions" style="justify-content:center;">
        <a class="btn-primary" href="/">Voltar para a página inicial →</a>
        <a class="btn-secondary" href="/modelo-laudo-ultrassom-veterinario">Ver modelo de laudo</a>
      </div>
    </section>
  `;

  return renderizarLayoutBaseSeo({
    path: '/404',
    canonicalPath: '/',
    title: 'Página não encontrada (404) — Vetaro',
    description: 'Página não encontrada na Vetaro.',
    robots: 'noindex, nofollow',
    ogType: 'website',
    conteudoHtml,
    incluirRelacionados: true
  });
}

const MAPA_PAGINAS_SSR = {
  '/modelo-laudo-ultrassom-veterinario': renderizarPaginaModeloLaudoUltrassom,
  '/sistema-laudo-ultrassom-veterinario': renderizarPaginaSistemaLaudoUltrassom,
  '/software-ultrassonografista-volante': renderizarPaginaVolante,
  '/relatorio-cirurgico-veterinario': renderizarPaginaRelatorioCirurgico,
  '/valores-referencia-ultrassom-veterinario': renderizarPaginaValoresReferencia,
  '/sobre': renderizarPaginaSobre,
  '/privacidade': renderizarPaginaPrivacidade,
  '/termos': renderizarPaginaTermos
};

module.exports = {
  SEO_BASE_URL,
  SEO_LASTMOD_PADRAO,
  ROTAS_PUBLICAS_SEO,
  MAPA_PAGINAS_SSR,
  escaparHtml,
  gerarSitemapXml,
  renderizarPaginaModeloLaudoUltrassom,
  renderizarPaginaSistemaLaudoUltrassom,
  renderizarPaginaVolante,
  renderizarPaginaRelatorioCirurgico,
  renderizarPaginaValoresReferencia,
  renderizarPaginaSobre,
  renderizarPaginaPrivacidade,
  renderizarPaginaTermos,
  renderizarPagina404Seo
};
