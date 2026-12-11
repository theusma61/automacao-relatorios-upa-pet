const fs = require('fs');
const path = require('path');
const {
  SEO_BASE_URL,
  ROTAS_PUBLICAS_SEO,
  MAPA_PAGINAS_SSR,
  isCrawlerSemJs,
  obterJsonLdVetaro,
  gerarSitemapXml,
  renderizarLandingSemanticaParaCrawler,
  renderizarPagina404Seo
} = require('../src/services/servico_seo');

function extrairJsonLd(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  expect(match).not.toBeNull();
  return JSON.parse(match[1]);
}

describe('SEO & GEO/AEO — Páginas SSR, Sitemap, Schema e Anti-Soft-404', () => {
  test('todas as páginas SSR de SEO possuem title, description, canonical, H1 e JSON-LD válido', () => {
    const rotas = Object.keys(MAPA_PAGINAS_SSR);
    expect(rotas).toEqual(
      expect.arrayContaining([
        '/sistema-laudo-ultrassom-veterinario',
        '/modelo-laudo-ultrassom-veterinario',
        '/software-ultrassonografista-volante',
        '/relatorio-cirurgico-veterinario',
        '/valores-referencia-ultrassom-veterinario',
        '/sobre',
        '/privacidade',
        '/termos'
      ])
    );

    for (const [rota, renderizador] of Object.entries(MAPA_PAGINAS_SSR)) {
      const html = renderizador();
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html lang="pt-BR">');
      expect(html).toMatch(/<title>[^<]+<\/title>/);
      expect(html).toMatch(/<meta name="description" content="[^"]+"/);
      expect(html).toContain(`<link rel="canonical" href="${SEO_BASE_URL}${rota}" />`);
      expect(html).toMatch(/<h1>[^<]+<\/h1>/);
      expect(html).toContain('content="index, follow');

      const schema = extrairJsonLd(html);
      expect(schema['@context']).toBe('https://schema.org');
      expect(Array.isArray(schema['@graph'])).toBe(true);
      expect(schema['@graph'].some((node) => node['@type'] === 'Organization')).toBe(true);
      expect(schema['@graph'].some((node) => node['@type'] === 'BreadcrumbList')).toBe(true);
    }
  });

  test('página de modelo de laudo contém órgãos essenciais e CTA para teste gratuito', () => {
    const html = MAPA_PAGINAS_SSR['/modelo-laudo-ultrassom-veterinario']();
    expect(html).toContain('Bexiga urinária:');
    expect(html).toContain('Rins (esquerdo e direito):');
    expect(html).toContain('Fígado:');
    expect(html).toContain('Impressão Diagnóstica:');
    expect(html).toContain('/?acao=cadastro');
  });

  test('gerarSitemapXml inclui todas as rotas públicas canônicas e não inclui /llms.txt nem /l/', () => {
    const xml = gerarSitemapXml();
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');

    for (const rota of ROTAS_PUBLICAS_SEO) {
      const expectedLoc = rota.path === '/' ? `${SEO_BASE_URL}/` : `${SEO_BASE_URL}${rota.path}`;
      expect(xml).toContain(`<loc>${expectedLoc}</loc>`);
    }

    expect(xml).not.toContain('/llms.txt');
    expect(xml).not.toContain('/l/');
  });

  test('sitemap.xml estático em frontend/public está sincronizado com gerarSitemapXml()', () => {
    const staticSitemapPath = path.join(__dirname, '..', 'frontend', 'public', 'sitemap.xml');
    const staticXml = fs.readFileSync(staticSitemapPath, 'utf8').replace(/\r\n/g, '\n').trim();
    const dynamicXml = gerarSitemapXml().replace(/\r\n/g, '\n').trim();
    expect(staticXml).toBe(dynamicXml);
  });

  test('renderizarPagina404Seo retorna noindex e escapa XSS no caminho solicitado', () => {
    const html = renderizarPagina404Seo('/rota-<script>alert(1)</script>');
    expect(html).toContain('content="noindex, nofollow"');
    expect(html).toContain('Página não encontrada');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  test('renderizarLandingSemanticaParaCrawler e JSON-LD da home incluem WebSite, FAQ completo e links para guias', () => {
    const schema = obterJsonLdVetaro();
    expect(schema['@graph'].some((n) => n['@type'] === 'WebSite')).toBe(true);
    const faq = schema['@graph'].find((n) => n['@type'] === 'FAQPage');
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(7);

    const html = renderizarLandingSemanticaParaCrawler();
    expect(html).toContain('Laudos de Ultrassom Veterinário com IA');
    expect(html).toContain('/modelo-laudo-ultrassom-veterinario');
    expect(html).toContain('/software-ultrassonografista-volante');
  });

  test('isCrawlerSemJs detecta bots de IA/social e não intercepta Googlebot ou navegadores comuns', () => {
    expect(isCrawlerSemJs('GPTBot/1.0')).toBe(true);
    expect(isCrawlerSemJs('PerplexityBot/1.0')).toBe(true);
    expect(isCrawlerSemJs('WhatsApp/2.24')).toBe(true);
    expect(isCrawlerSemJs('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(false);
    expect(isCrawlerSemJs('Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36')).toBe(false);
  });
});
