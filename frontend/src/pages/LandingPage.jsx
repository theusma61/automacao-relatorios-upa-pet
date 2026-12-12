import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Headphones,
  Mail,
  Moon,
  Sun,
  X,
  FileText,
  MessageCircle,
  ScanSearch,
  Wallet
} from 'lucide-react';
import { VetaroLogo } from '../components/icons/VetaroIcons';

const STUDIO_ORGANS = [
  {
    id: 'bexiga',
    index: '01',
    name: 'Bexiga',
    shortMeasure: '0,15 cm',
    title: 'BEXIGA URINÁRIA',
    meta: 'Mindray Vetus · 8,0 MHz · Parede 0,15 cm',
    text: 'Moderada repleção por conteúdo anecoico homogêneo, sem sinais de sedimentos celulares ou estruturas formadoras de sombra acústica. Parede com espessura e estratificação preservadas (0,15 cm).'
  },
  {
    id: 'rins',
    index: '02',
    name: 'Rins (E / D)',
    shortMeasure: '4,82 cm',
    title: 'RINS ESQUERDO E DIREITO',
    meta: 'RE 4,82 cm · RD 4,76 cm · Rel. C/M preservada',
    text: 'Topografia habitual, simétricos, contornos regulares e cápsula bem definida. Relação e definição corticomedular preservadas bilateralmente, sem sinais de pielectasia ou litíase.'
  },
  {
    id: 'figado',
    index: '03',
    name: 'Fígado e VB',
    shortMeasure: 'Homogêneo',
    title: 'FÍGADO E VESÍCULA BILIAR',
    meta: 'Bordas finas · Ecotextura preservada',
    text: 'Dimensões preservadas, contornos regulares, parênquima com ecotextura homogênea e ecogenicidade habitual. Vesícula biliar moderadamente repleta por conteúdo anecoico, parede fina.'
  },
  {
    id: 'baco',
    index: '04',
    name: 'Baço',
    shortMeasure: 'Preservado',
    title: 'BAÇO',
    meta: 'Contornos regulares · Sem nódulos',
    text: 'Dimensões e contornos preservados, cápsula lisa e regular, parênquima homogêneo com ecogenicidade preservada. Vasos esplênicos de calibre habitual ao Doppler colorido.'
  }
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Suba fotos ou áudio',
    desc: 'Envie as capturas exportadas do ultrassom (Mindray, GE, Esaote e multimarcas) ou o áudio da cirurgia e selecione a clínica.'
  },
  {
    step: '02',
    title: 'Revise no Vetaro Studio',
    desc: 'Confira cada imagem ampliada lado a lado com o parágrafo sincronizado do órgão e o documento A4 atualizado em tempo real.'
  },
  {
    step: '03',
    title: 'Entregue no WhatsApp',
    desc: 'Envie o link privado do laudo em PDF com resumo acolhedor editável ao tutor e saiba exatamente quando foi visualizado.'
  },
  {
    step: '04',
    title: 'Feche o mês sem planilha',
    desc: 'Cada exame já entra na conta da clínica parceira com valor e repasse calculados, pronto para emitir o Extrato PDF com Pix.'
  }
];

const CORE_CAPABILITIES = [
  {
    num: '01',
    name: 'Vetaro Studio & Modo Análise',
    spec: 'Zoom 3x · Sincronização imagem-órgão',
    desc: 'Revise cada captura com ajuste de brilho e contraste, faixa de miniaturas embaixo e campos de órgãos ao lado. Ao avançar para a foto de um órgão, o texto correspondente entra em foco automaticamente.'
  },
  {
    num: '02',
    name: 'Clonagem de padrão por PDF',
    spec: '1 a 10 laudos antigos',
    desc: 'Importe laudos que você já emite e a Vetaro aprende sua ordem anatômica, vocabulário técnico, fontes, cabeçalho, rodapé e estilo de conclusão diagnóstica.'
  },
  {
    num: '03',
    name: 'Entrega WhatsApp + Resumo ao Tutor',
    spec: 'Link privado · QR Code opcional',
    desc: 'Compartilhe o PDF em um clique sem exigir login ou aplicativo do tutor. Inclui aviso de visualização e resumo em linguagem clara sempre revisável por você.'
  },
  {
    num: '04',
    name: 'Modo Volante & Financeiro',
    spec: 'Logo por clínica · Extrato Pix',
    desc: 'Cadastre clínicas parceiras com tabela própria, percentual de repasse e logotipo no cabeçalho. Dê baixa em lote e emita o Extrato de Cobrança mensal em PDF já com sua chave Pix.'
  },
  {
    num: '05',
    name: 'Relatórios cirúrgicos ilimitados',
    spec: 'Áudio, texto, Word ou Pages',
    desc: 'Dite o pós-operatório em segundos e gere o relatório cirúrgico oficial em página estruturada, com modelos personalizáveis e sem limite mensal de emissões.'
  },
  {
    num: '06',
    name: 'PDF A4 oficial + Word editável',
    spec: 'Saída dupla · Histórico em nuvem',
    desc: 'Todo exame sai diagramado em PDF pronto para assinatura e também em .docx editável, guardado em histórico pesquisável para reenviar ou revisar quando precisar.'
  }
];

const VOLANTE_LEDGER = [
  { clinic: 'Clínica Pet Vida', exams: 14, unit: 'R$ 180,00', total: 'R$ 2.520,00', status: 'Pago' },
  { clinic: 'Hospital Vet Sul', exams: 9, unit: 'R$ 180,00', total: 'R$ 1.620,00', status: 'A receber' },
  { clinic: 'Centro Clínico Jardins', exams: 6, unit: 'R$ 190,00', total: 'R$ 1.140,00', status: 'Extrato enviado' }
];

const GUIDES = [
  {
    href: '/modelo-laudo-ultrassom-veterinario',
    category: 'Modelo gratuito',
    title: 'Modelo de laudo de ultrassom veterinário (cães e gatos)',
    desc: 'Estrutura órgão por órgão, frases de normalidade, exemplos de achados comuns e checklist técnico completo.'
  },
  {
    href: '/valores-referencia-ultrassom-veterinario',
    category: 'Consulta rápida',
    title: 'Valores de referência em ultrassonografia abdominal',
    desc: 'Tabela prática de medidas para cães e gatos: rins, adrenais, parede gástrica, alças intestinais e bexiga.'
  },
  {
    href: '/sistema-laudo-ultrassom-veterinario',
    category: 'Sistema clínico',
    title: 'Sistema de laudo de ultrassom veterinário com IA',
    desc: 'Como gerar laudos a partir de capturas Mindray e multimarcas mantendo integralmente o seu padrão visual.'
  },
  {
    href: '/software-ultrassonografista-volante',
    category: 'Modo Volante',
    title: 'Software para ultrassonografista veterinário volante',
    desc: 'Múltiplas clínicas parceiras, logo própria por clínica no cabeçalho, controle de repasses e extrato Pix.'
  },
  {
    href: '/relatorio-cirurgico-veterinario',
    category: 'Cirurgia',
    title: 'Relatório cirúrgico veterinário: modelo e ditado por áudio',
    desc: 'Estrutura oficial em página única e fluxo de transcrição pós-operatória para PDF e Word.'
  }
];

const FAQ_ITEMS = [
  {
    q: 'Preciso cadastrar o cartão de crédito para testar?',
    a: 'Não. Você ganha 5 laudos gratuitos imediatamente após o cadastro, sem informar cartão de crédito nem assumir compromisso financeiro. Você só assina um plano se o sistema realmente economizar seu tempo.'
  },
  {
    q: 'Como a Vetaro garante que o laudo sai no meu padrão?',
    a: 'A Vetaro aprende com os modelos institucionais e com 1 a 10 laudos em PDF seus, identificando ordem dos órgãos, vocabulário técnico, leitura de calipers na tela do aparelho, fontes, cores, cabeçalho e estilo de conclusão.'
  },
  {
    q: 'Por quanto tempo os laudos gerados ficam salvos?',
    a: 'Seus arquivos, imagens e documentos em Word (.docx) e PDF ficam salvos em nuvem por no mínimo 30 dias — ou permanentemente no plano Especialista Pro — permitindo consultar, revisar ou reenviar sem refazer do zero.'
  },
  {
    q: 'Atendo em várias clínicas como volante. Posso usar logos diferentes e controlar quanto cada uma me deve?',
    a: 'Sim. No Modo Volante você cadastra suas clínicas parceiras com valores padrão de ultrassom e cirurgia, percentual de repasse, WhatsApp da recepção e logo própria opcional no cabeçalho dos laudos. No fim do mês, emite o Extrato de Cobrança em PDF já com sua chave Pix.'
  },
  {
    q: 'O tutor precisa baixar aplicativo ou criar conta para abrir o laudo pelo WhatsApp?',
    a: 'Não. Cada laudo gera um link privado (não indexado em buscadores, seguindo boas práticas da LGPD) que abre direto no celular do tutor ou da clínica solicitante para visualização e download do PDF, com aviso de leitura.'
  },
  {
    q: 'O resumo para o tutor feito por IA dá diagnóstico ou receita?',
    a: 'Nunca. O resumo parte do laudo já revisado por você em linguagem acolhedora, é sempre editável antes do envio e reforça que a conduta pertence exclusivamente ao médico veterinário responsável.'
  },
  {
    q: 'Funciona com qualquer aparelho de ultrassom veterinário?',
    a: 'Sim. A Vetaro lê capturas exportadas de aparelhos Mindray, GE, Esaote, Samsung, Sonosite, Chison, Vinno e outras marcas em JPG ou PNG, identificando órgãos, medidas (calipers) e cabeçalho do exame.'
  },
  {
    q: 'Posso cancelar a assinatura a qualquer momento?',
    a: 'Sim, sem fidelidade nem multas contratuais. O cancelamento pode ser feito diretamente no painel de configurações.'
  }
];

export default function LandingPage({
  darkMode,
  setDarkMode,
  onStartFree,
  onLogin,
  onOpenSupport
}) {
  const [isAnnual, setIsAnnual] = useState(false);
  const [previewTab, setPreviewTab] = useState('analise');
  const [activeOrganId, setActiveOrganId] = useState('bexiga');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSent, setNewsletterSent] = useState(false);
  const sampleDialogRef = useRef(null);

  const activeOrgan =
    STUDIO_ORGANS.find((o) => o.id === activeOrganId) || STUDIO_ORGANS[0];

  // Light-dismiss fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = sampleDialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const openSampleDialog = () => {
    sampleDialogRef.current?.showModal();
  };

  const closeSampleDialog = () => {
    sampleDialogRef.current?.close();
  };

  const handleNewsletterSubmit = (e) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterSent(true);
    setTimeout(() => {
      setNewsletterEmail('');
      setNewsletterSent(false);
    }, 3500);
  };

  return (
    <div className="min-h-screen bg-vetaro-bg text-vetaro-ink transition-colors duration-200">
      {/* ========================================================= */}
      {/* 1. NAVBAR SUPERIOR                                        */}
      {/* ========================================================= */}
      <header className="sticky top-0 z-40 border-b border-vetaro-border bg-vetaro-bg/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <a
            href="#"
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-vetaro-accent rounded-md"
          >
            <VetaroLogo size={28} dark={darkMode} textSize="text-xl" />
          </a>

          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-vetaro-muted"
          >
            <a href="#fluxo" className="hover:text-vetaro-ink transition-colors">
              Fluxo clínico
            </a>
            <a href="#recursos" className="hover:text-vetaro-ink transition-colors">
              Recursos
            </a>
            <a href="#volante" className="hover:text-vetaro-ink transition-colors">
              Modo Volante
            </a>
            <a href="#planos" className="hover:text-vetaro-ink transition-colors">
              Planos
            </a>
            <a href="#guias" className="hover:text-vetaro-ink transition-colors">
              Guias
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
              aria-label={darkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
              title={darkMode ? 'Modo Claro (Papel Clínico)' : 'Modo Escuro (Sala de Exame)'}
              className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onLogin}
              className="hidden sm:inline-flex px-3 py-2 rounded-lg text-sm font-medium text-vetaro-muted hover:text-vetaro-ink transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
            >
              Entrar
            </button>

            <button
              type="button"
              onClick={onStartFree}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
            >
              <span>Começar grátis</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* ========================================================= */}
        {/* 2. HERO — EDITORIAL MÉDICO + PREVIEW INTERATIVO           */}
        {/* ========================================================= */}
        <section className="pt-12 pb-16 md:pt-16 md:pb-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Coluna Esquerda: Headline Editorial e CTAs */}
              <div className="lg:col-span-6 space-y-6 pt-1">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent font-medium">
                  Ultrassonografia &amp; Cirurgia Veterinária
                </p>

                <h1 className="font-serif text-4xl sm:text-5xl lg:text-[54px] font-normal tracking-[-0.025em] leading-[1.08] text-vetaro-ink">
                  Laudos veterinários no seu padrão clínico, prontos antes do tutor sair da sala.
                </h1>

                <p className="text-base sm:text-[17px] text-vetaro-muted leading-relaxed max-w-xl">
                  Suba as capturas do Mindray ou GE, revise cada órgão sincronizado com a imagem no Vetaro Studio e entregue o PDF oficial no WhatsApp com o financeiro volante já registrado.
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onStartFree}
                    className="px-5 py-3 rounded-lg text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent whitespace-nowrap"
                  >
                    <span>Testar 5 laudos grátis</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={openSampleDialog}
                    className="px-4 py-3 rounded-lg text-sm font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink hover:bg-vetaro-subtle inline-flex items-center gap-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4 text-vetaro-accent" />
                    <span>Ver exemplo de laudo A4</span>
                  </button>
                </div>

                {/* Faixa objetiva de especificações técnicas */}
                <dl className="pt-6 border-t border-vetaro-border grid grid-cols-3 gap-4 sm:gap-6">
                  <div>
                    <dt className="font-mono text-sm sm:text-base font-semibold tabular-nums text-vetaro-ink">
                      5 laudos
                    </dt>
                    <dd className="text-xs text-vetaro-muted mt-0.5">
                      grátis para testar
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-sm sm:text-base font-semibold tabular-nums text-vetaro-ink">
                      PDF + DOCX
                    </dt>
                    <dd className="text-xs text-vetaro-muted mt-0.5">
                      no seu cabeçalho
                    </dd>
                  </div>
                  <div>
                    <dt className="font-mono text-sm sm:text-base font-semibold tabular-nums text-vetaro-ink">
                      Multimarcas
                    </dt>
                    <dd className="text-xs text-vetaro-muted mt-0.5">
                      Mindray, GE, Esaote
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Coluna Direita: Preview Interativo do Vetaro Studio */}
              <div className="lg:col-span-6">
                <div className="rounded-xl border border-vetaro-border bg-vetaro-surface overflow-hidden">
                  {/* Cabeçalho Técnico do Studio */}
                  <div className="px-5 py-3.5 border-b border-vetaro-border-subtle bg-vetaro-subtle flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted">
                        Vetaro Studio · Exame #2026-0418
                      </p>
                      <p className="text-sm font-semibold text-vetaro-ink mt-0.5">
                        Thor · Canino, SRD, 8 anos
                      </p>
                    </div>

                    {/* Seletor de Modo Real */}
                    <div
                      role="tablist"
                      aria-label="Visualização do Vetaro Studio"
                      className="inline-flex p-0.5 rounded-lg border border-vetaro-border bg-vetaro-bg text-xs"
                    >
                      {[
                        { id: 'analise', label: 'Análise', icon: ScanSearch },
                        { id: 'a4', label: 'Laudo A4', icon: FileText },
                        { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle }
                      ].map((tab) => {
                        const Icon = tab.icon;
                        const active = previewTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setPreviewTab(tab.id)}
                            className={`px-2.5 py-1.5 rounded-md font-medium inline-flex items-center gap-1.5 transition-colors ${
                              active
                                ? 'bg-vetaro-surface text-vetaro-ink border border-vetaro-border shadow-2xs'
                                : 'text-vetaro-muted hover:text-vetaro-ink border border-transparent'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 text-vetaro-accent" />
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Corpo do Preview conforme aba */}
                  <div className="p-5 sm:min-h-[272px] flex flex-col justify-center">
                    {previewTab === 'analise' && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                        {/* Lista interativa de órgãos */}
                        <div className="sm:col-span-5 space-y-1.5">
                          <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted mb-2">
                            Órgãos sincronizados
                          </p>
                          {STUDIO_ORGANS.map((organ) => {
                            const selected = organ.id === activeOrgan.id;
                            return (
                              <button
                                key={organ.id}
                                type="button"
                                onClick={() => setActiveOrganId(organ.id)}
                                className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-vetaro-accent ${
                                  selected
                                    ? 'border-vetaro-accent bg-vetaro-accent-soft text-vetaro-ink'
                                    : 'border-vetaro-border-subtle bg-vetaro-subtle text-vetaro-muted hover:text-vetaro-ink hover:border-vetaro-border'
                                }`}
                              >
                                <span className="font-medium truncate">
                                  <span className="font-mono text-vetaro-accent mr-1.5">
                                    {organ.index}
                                  </span>
                                  {organ.name}
                                </span>
                                <span className="font-mono text-[11px] tabular-nums shrink-0">
                                  {organ.shortMeasure}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Trecho do Laudo Sincronizado */}
                        <div className="sm:col-span-7 rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 flex flex-col justify-between gap-4">
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-vetaro-border-subtle">
                              <div>
                                <p className="text-xs font-semibold tracking-wide text-vetaro-ink">
                                  {activeOrgan.title}
                                </p>
                                <p className="font-mono text-[11px] text-vetaro-muted mt-0.5 tabular-nums">
                                  {activeOrgan.meta}
                                </p>
                              </div>
                              <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent shrink-0">
                                Em foco
                              </span>
                            </div>

                            <p className="text-sm leading-relaxed text-vetaro-ink/90">
                              {activeOrgan.text}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-vetaro-border-subtle flex items-center justify-between text-xs text-vetaro-muted">
                            <span className="inline-flex items-center gap-1.5 text-vetaro-accent font-medium">
                              <Check className="w-3.5 h-3.5" />
                              Padrão textual aplicado
                            </span>
                            <span className="font-mono text-[11px]">PDF · DOCX</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {previewTab === 'a4' && (
                      <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 sm:p-5 space-y-3.5 text-xs">
                        <div className="flex items-start justify-between gap-4 pb-3 border-b border-vetaro-border">
                          <div>
                            <p className="font-serif text-base font-medium text-vetaro-ink">
                              Laudo de Ultrassonografia Abdominal
                            </p>
                            <p className="text-vetaro-muted mt-0.5">
                              Dra. Camila Bastos · CRMV/MG 22904
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-vetaro-muted tabular-nums">
                            12/12/2026
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 py-2 border-b border-vetaro-border-subtle text-[11px]">
                          <div>
                            <span className="text-vetaro-muted block">Paciente</span>
                            <span className="font-medium text-vetaro-ink">Thor</span>
                          </div>
                          <div>
                            <span className="text-vetaro-muted block">Espécie / Idade</span>
                            <span className="font-medium text-vetaro-ink">Canina · 8 anos</span>
                          </div>
                          <div>
                            <span className="text-vetaro-muted block">Tutora</span>
                            <span className="font-medium text-vetaro-ink">Mariana Alves</span>
                          </div>
                          <div>
                            <span className="text-vetaro-muted block">Solicitante</span>
                            <span className="font-medium text-vetaro-ink">Clínica Pet Vida</span>
                          </div>
                        </div>

                        <div className="space-y-2 text-[12px] leading-relaxed text-vetaro-muted">
                          <p>
                            <strong className="text-vetaro-ink">Bexiga:</strong> parede normoespessa (0,15 cm), conteúdo anecoico homogêneo sem sedimentos.
                          </p>
                          <p>
                            <strong className="text-vetaro-ink">Rins:</strong> simétricos (RE 4,82 cm · RD 4,76 cm), relação corticomedular preservada.
                          </p>
                          <p>
                            <strong className="text-vetaro-ink">Impressão diagnóstica:</strong> exame ultrassonográfico abdominal dentro dos padrões de normalidade para a espécie e faixa etária.
                          </p>
                        </div>
                      </div>
                    )}

                    {previewTab === 'whatsapp' && (
                      <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 space-y-3 text-xs">
                        <div className="flex items-center justify-between pb-2.5 border-b border-vetaro-border-subtle">
                          <span className="font-medium text-vetaro-ink">
                            Mensagem pronta para Mariana Alves (Tutora)
                          </span>
                          <span className="font-mono text-[11px] text-vetaro-accent">
                            Editável
                          </span>
                        </div>
                        <div className="space-y-2 text-sm leading-relaxed text-vetaro-ink/90">
                          <p>
                            Olá, Mariana! O laudo de ultrassom abdominal do <strong>Thor</strong> já está pronto.
                          </p>
                          <p className="text-vetaro-muted text-xs leading-relaxed">
                            Em resumo simples: os órgãos avaliados (fígado, baço, rins e bexiga) apresentaram aspecto preservado no exame de hoje. A interpretação clínica completa e eventuais orientações ficam sempre a cargo do veterinário que acompanha o Thor.
                          </p>
                          <p className="font-mono text-xs text-vetaro-accent underline underline-offset-2">
                            vetaro.com.br/l/thor-petvida-8f2a
                          </p>
                        </div>
                        <p className="text-[11px] text-vetaro-muted pt-2 border-t border-vetaro-border-subtle">
                          Link privado não indexado (LGPD) · Aviso automático quando o tutor abrir o PDF.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Rodapé Operacional do Preview */}
                  <div className="px-5 py-3 border-t border-vetaro-border-subtle bg-vetaro-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-vetaro-muted">
                      Clínica parceira: <strong className="text-vetaro-ink font-medium">Pet Vida</strong>
                    </span>
                    <span className="font-mono tabular-nums text-vetaro-accent font-medium inline-flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5" />
                      Repasse lançado: R$ 180,00
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 3. FLUXO PONTA A PONTA (FAIXA ARQUITETÔNICA 4 COLUNAS)    */}
        {/* ========================================================= */}
        <section id="fluxo" className="py-16 md:py-20 border-t border-vetaro-border bg-vetaro-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent mb-2">
                  Do exame ao recebimento
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] leading-tight text-vetaro-ink">
                  Quatro etapas diretas, sem trocar de ferramenta.
                </h2>
              </div>
              <p className="text-sm text-vetaro-muted max-w-sm">
                Projetado para eliminar a digitação repetitiva depois do expediente e evitar exames esquecidos no fechamento do mês.
              </p>
            </div>

            <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-vetaro-border">
              {WORKFLOW_STEPS.map((item, idx) => (
                <li
                  key={item.step}
                  className={`pt-6 pb-4 lg:pr-6 ${
                    idx > 0 ? 'lg:border-l lg:border-vetaro-border-subtle lg:pl-6' : ''
                  }`}
                >
                  <span className="font-mono text-xs font-semibold text-vetaro-accent tabular-nums">
                    {item.step}
                  </span>
                  <h3 className="text-base font-semibold text-vetaro-ink mt-2 mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-vetaro-muted leading-relaxed">
                    {item.desc}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 4. RECURSOS PRINCIPAIS (ÍNDICE EDITORIAL COM DIVISÓRIAS)  */}
        {/* ========================================================= */}
        <section id="recursos" className="py-16 md:py-24 border-t border-vetaro-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] leading-[1.12] text-vetaro-ink">
                  Uma IA que respeita a sua nomenclatura e o seu ritmo clínico.
                </h2>
                <p className="text-sm text-vetaro-muted leading-relaxed">
                  Em vez de forçar um modelo engessado, a Vetaro adapta a pré-análise ao jeito que você já escreve, mede e entrega seus exames.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onStartFree}
                    className="text-sm font-semibold text-vetaro-accent hover:text-vetaro-accent-hover inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Testar com 5 laudos reais</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8 border-t border-vetaro-border divide-y divide-vetaro-border">
                {CORE_CAPABILITIES.map((cap) => (
                  <article
                    key={cap.num}
                    className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-5 items-baseline"
                  >
                    <span className="sm:col-span-1 font-mono text-xs text-vetaro-accent font-medium tabular-nums">
                      {cap.num}
                    </span>
                    <div className="sm:col-span-4">
                      <h3 className="text-base font-semibold text-vetaro-ink leading-snug">
                        {cap.name}
                      </h3>
                      <p className="font-mono text-[11px] text-vetaro-muted mt-1">
                        {cap.spec}
                      </p>
                    </div>
                    <p className="sm:col-span-7 text-sm text-vetaro-muted leading-relaxed">
                      {cap.desc}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 5. DESTAQUE OPERACIONAL: MODO VOLANTE & FINANCEIRO        */}
        {/* ========================================================= */}
        <section id="volante" className="py-16 md:py-24 border-t border-vetaro-border bg-vetaro-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-5 space-y-5">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent">
                  Modo Volante
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] leading-[1.12] text-vetaro-ink">
                  Cada clínica com sua logo no cabeçalho e o repasse fechado no fim do mês.
                </h2>
                <p className="text-sm text-vetaro-muted leading-relaxed">
                  Quem atende em várias clínicas perde horas cruzando mensagens de WhatsApp e planilhas para cobrar exames. Na Vetaro, basta escolher a clínica parceira ao iniciar o laudo: o sistema aplica o cabeçalho correto, registra o valor e gera o Extrato de Cobrança em PDF com sua chave Pix.
                </p>
                <ul className="space-y-2.5 text-sm text-vetaro-ink pt-1">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-1" />
                    <span>Tabela individual de valores e percentual de repasse por clínica</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-1" />
                    <span>Baixa de pagamentos em lote e filtro por período</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-1" />
                    <span>Extrato PDF limpo pronto para enviar ao financeiro da clínica</span>
                  </li>
                </ul>
              </div>

              {/* Tabela Operacional Realista do Extrato Volante */}
              <div className="lg:col-span-7">
                <div className="rounded-xl border border-vetaro-border bg-vetaro-bg overflow-hidden">
                  <div className="px-5 py-4 border-b border-vetaro-border bg-vetaro-surface flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-vetaro-ink">
                        Extrato Mensal · Clínicas Parceiras
                      </p>
                      <p className="font-mono text-xs text-vetaro-muted tabular-nums">
                        Competência: Dez/2026 · 29 exames lançados
                      </p>
                    </div>
                    <span className="font-mono text-xs px-2.5 py-1 rounded-md border border-vetaro-border bg-vetaro-subtle text-vetaro-ink">
                      PDF + Chave Pix
                    </span>
                  </div>

                  {/* Versão mobile empilhada (sem corte lateral nem quebra de valor) */}
                  <div className="sm:hidden divide-y divide-vetaro-border-subtle bg-vetaro-surface">
                    {VOLANTE_LEDGER.map((row) => (
                      <div key={row.clinic} className="px-4 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-vetaro-ink truncate">{row.clinic}</p>
                          <p className="font-mono text-xs text-vetaro-muted tabular-nums mt-0.5">
                            {row.exams} exames · {row.unit}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-semibold tabular-nums whitespace-nowrap text-vetaro-ink">
                            {row.total}
                          </p>
                          <span
                            className={`mt-1 inline-block font-mono text-[11px] px-2 py-0.5 rounded-md whitespace-nowrap ${
                              row.status === 'Pago'
                                ? 'bg-vetaro-accent-soft text-vetaro-accent'
                                : 'bg-vetaro-subtle border border-vetaro-border text-vetaro-muted'
                            }`}
                          >
                            {row.status}
                          </span>
                        </div>
                      </div>
                    ))}
                    <div className="px-4 py-3.5 bg-vetaro-subtle flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-vetaro-muted">
                          Total consolidado
                        </p>
                        <p className="font-mono text-[11px] text-vetaro-muted tabular-nums">
                          29 exames · Pronto p/ envio
                        </p>
                      </div>
                      <p className="font-mono text-sm font-semibold tabular-nums whitespace-nowrap text-vetaro-accent">
                        R$ 5.280,00
                      </p>
                    </div>
                  </div>

                  {/* Versão tablet/desktop tabular */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-vetaro-border text-[11px] font-mono uppercase tracking-wider text-vetaro-muted bg-vetaro-subtle">
                          <th className="py-3 px-5 font-medium">Clínica</th>
                          <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Exames</th>
                          <th className="py-3 px-3 font-medium text-right whitespace-nowrap">Total</th>
                          <th className="py-3 px-5 font-medium text-right whitespace-nowrap">Situação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-vetaro-border-subtle bg-vetaro-surface">
                        {VOLANTE_LEDGER.map((row) => (
                          <tr key={row.clinic}>
                            <td className="py-3.5 px-5 font-medium text-vetaro-ink">
                              {row.clinic}
                            </td>
                            <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-vetaro-muted">
                              {row.exams}
                            </td>
                            <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap font-medium text-vetaro-ink">
                              {row.total}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <span
                                className={`inline-block font-mono text-[11px] px-2 py-0.5 rounded-md whitespace-nowrap ${
                                  row.status === 'Pago'
                                    ? 'bg-vetaro-accent-soft text-vetaro-accent'
                                    : 'bg-vetaro-subtle border border-vetaro-border text-vetaro-muted'
                                }`}
                              >
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-vetaro-border bg-vetaro-subtle">
                          <td className="py-3.5 px-5 text-xs font-semibold uppercase tracking-wider text-vetaro-muted">
                            Total consolidado
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-xs font-semibold text-vetaro-ink">
                            29
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-sm font-semibold text-vetaro-accent">
                            R$ 5.280,00
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono text-[11px] whitespace-nowrap text-vetaro-muted">
                            Pronto p/ envio
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 6. PLANOS E PREÇOS (SÓBRIO, SEM SCALE-105)                */}
        {/* ========================================================= */}
        <section id="planos" className="py-16 md:py-24 border-t border-vetaro-border">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent">
                  Planos e preços
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] leading-tight text-vetaro-ink">
                  Planos transparentes para volantes, especialistas e hospitais.
                </h2>
                <p className="text-sm text-vetaro-muted">
                  Comece com 5 laudos gratuitos sem cartão. Troque ou cancele quando quiser.
                </p>
              </div>

              {/* Switcher Mensal / Anual */}
              <div
                role="group"
                aria-label="Ciclo de cobrança"
                className="inline-flex self-start md:self-auto p-1 rounded-lg border border-vetaro-border bg-vetaro-surface"
              >
                <button
                  type="button"
                  onClick={() => setIsAnnual(false)}
                  aria-pressed={!isAnnual}
                  className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                    !isAnnual
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)]'
                      : 'text-vetaro-muted hover:text-vetaro-ink'
                  }`}
                >
                  Mensal
                </button>
                <button
                  type="button"
                  onClick={() => setIsAnnual(true)}
                  aria-pressed={isAnnual}
                  className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                    isAnnual
                      ? 'bg-vetaro-accent text-[var(--vetaro-accent-contrast)]'
                      : 'text-vetaro-muted hover:text-vetaro-ink'
                  }`}
                >
                  <span>Anual</span>
                  <span
                    className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                      isAnnual
                        ? 'bg-black/15 text-current'
                        : 'bg-vetaro-accent-soft text-vetaro-accent'
                    }`}
                  >
                    -20%
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {/* Plano 1: Solo / Volante */}
              <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-vetaro-ink">Solo / Volante</h3>
                  <p className="text-xs text-vetaro-muted mt-1">
                    Para veterinários autônomos e rotina inicial
                  </p>

                  <div className="mt-6 pb-6 border-b border-vetaro-border-subtle">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-vetaro-ink">
                        R$ {isAnnual ? '99' : '119'}
                      </span>
                      <span className="text-xs text-vetaro-muted">/mês</span>
                    </div>
                    <p className="font-mono text-[11px] text-vetaro-muted mt-1.5 tabular-nums min-h-[16px]">
                      {isAnnual ? 'Faturado anualmente (R$ 1.188/ano)' : 'Cobrança mensal sem fidelidade'}
                    </p>
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-vetaro-muted">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Até 40 laudos de ultrassom/mês (PDF e Word)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Vetaro Studio (Modo Análise + Split-View)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Entrega WhatsApp + Resumo ao Tutor</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Modo Volante (até 3 clínicas parceiras + CSV)</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-8">
                  <button
                    type="button"
                    onClick={onStartFree}
                    className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Começar grátis</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Plano 2: Especialista Pro (Destaque sóbrio por borda, mesma altura) */}
              <div className="rounded-xl border-2 border-vetaro-accent bg-vetaro-surface p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold text-vetaro-ink">Especialista Pro</h3>
                    <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded-md bg-vetaro-accent-soft text-vetaro-accent">
                      Mais escolhido
                    </span>
                  </div>
                  <p className="text-xs text-vetaro-muted mt-1">
                    Para ultrassonografistas com agenda cheia
                  </p>

                  <div className="mt-6 pb-6 border-b border-vetaro-border-subtle">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-vetaro-ink">
                        R$ {isAnnual ? '209' : '249'}
                      </span>
                      <span className="text-xs text-vetaro-muted">/mês</span>
                    </div>
                    <p className="font-mono text-[11px] text-vetaro-muted mt-1.5 tabular-nums min-h-[16px]">
                      {isAnnual ? 'Faturado anualmente (R$ 2.508/ano)' : 'Cobrança mensal sem fidelidade'}
                    </p>
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-vetaro-ink">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Até 150 laudos/mês + Cirúrgicos ilimitados</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Clínicas parceiras ilimitadas com logo própria</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Extrato de Cobrança em PDF com Pix + baixa em lote</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Clonagem de padrão por PDF + histórico permanente</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-8">
                  <button
                    type="button"
                    onClick={onStartFree}
                    className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Começar com Pro</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Plano 3: Clínica & Hospital 24h */}
              <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-vetaro-ink">Clínica &amp; Hospital 24h</h3>
                  <p className="text-xs text-vetaro-muted mt-1">
                    Para centros de diagnóstico e equipes
                  </p>

                  <div className="mt-6 pb-6 border-b border-vetaro-border-subtle">
                    <div className="flex items-baseline gap-1">
                      <span className="font-mono text-3xl font-semibold tabular-nums text-vetaro-ink">
                        R$ {isAnnual ? '419' : '497'}
                      </span>
                      <span className="text-xs text-vetaro-muted">/mês</span>
                    </div>
                    <p className="font-mono text-[11px] text-vetaro-muted mt-1.5 tabular-nums min-h-[16px]">
                      {isAnnual ? 'Faturado anualmente (R$ 5.028/ano)' : 'Cobrança mensal sem fidelidade'}
                    </p>
                  </div>

                  <ul className="mt-6 space-y-3 text-sm text-vetaro-muted">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Até 350 laudos/mês + Cirúrgicos ilimitados</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Tudo do Pro + até 5 veterinários (multi-usuário)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Logomarca, CRMV e assinatura individuais</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-vetaro-accent shrink-0 mt-0.5" />
                      <span>Onboarding assistido para a equipe</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-8">
                  <button
                    type="button"
                    onClick={onOpenSupport}
                    className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <span>Falar com a equipe</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 7. BIBLIOTECA E GUIAS TÉCNICOS GRATUITOS                  */}
        {/* ========================================================= */}
        <section id="guias" className="py-16 md:py-20 border-t border-vetaro-border bg-vetaro-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent mb-2">
                  Biblioteca técnica
                </p>
                <h2 className="font-serif text-3xl font-normal tracking-[-0.02em] text-vetaro-ink">
                  Guias práticos, modelos e valores de referência gratuitos.
                </h2>
              </div>
              <p className="text-sm text-vetaro-muted max-w-sm">
                Material de consulta rápida para ultrassonografistas e cirurgiões veterinários.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 border-t border-vetaro-border">
              {GUIDES.map((guide, index) => (
                <a
                  key={guide.href}
                  href={guide.href}
                  className={`group py-6 border-b border-vetaro-border flex flex-col justify-between gap-3 transition-colors hover:bg-vetaro-subtle/60 ${
                    index % 2 === 0 ? 'md:pr-8' : 'md:pl-8 md:border-l'
                  }`}
                >
                  <div className="space-y-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent">
                      {guide.category}
                    </span>
                    <h3 className="text-base font-semibold text-vetaro-ink group-hover:text-vetaro-accent transition-colors flex items-start justify-between gap-3">
                      <span>{guide.title}</span>
                      <ArrowUpRight className="w-4 h-4 shrink-0 mt-1 text-vetaro-muted group-hover:text-vetaro-accent transition-colors" />
                    </h3>
                    <p className="text-sm text-vetaro-muted leading-relaxed">
                      {guide.desc}
                    </p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 8. DÚVIDAS FREQUENTES (NATIVE <details> / <summary>)      */}
        {/* ========================================================= */}
        <section
          id="duvidas"
          aria-labelledby="faq-heading"
          className="vetaro-faq py-16 md:py-24 border-t border-vetaro-border"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              <div className="lg:col-span-4 space-y-4">
                <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent">
                  Dúvidas frequentes
                </p>
                <h2
                  id="faq-heading"
                  className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] leading-tight text-vetaro-ink"
                >
                  Respostas diretas antes de você testar.
                </h2>
                <p className="text-sm text-vetaro-muted leading-relaxed">
                  Ficou alguma dúvida específica sobre o seu aparelho de ultrassom ou sobre o padrão da sua clínica?
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onOpenSupport}
                    className="px-4 py-2.5 rounded-lg text-sm font-medium border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-subtle text-vetaro-ink inline-flex items-center gap-2 transition-colors"
                  >
                    <Headphones className="w-4 h-4 text-vetaro-accent" />
                    <span>Falar com o suporte</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-8 border-t border-vetaro-border divide-y divide-vetaro-border">
                {FAQ_ITEMS.map((item) => (
                  <details key={item.q} className="group py-1">
                    <summary className="py-4 cursor-pointer flex items-start gap-3 text-left text-sm sm:text-base font-medium text-vetaro-ink hover:text-vetaro-accent transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent rounded-md">
                      <ChevronRight className="w-4 h-4 shrink-0 mt-1 text-vetaro-accent transition-transform duration-200 group-open:rotate-90" />
                      <span className="leading-snug">{item.q}</span>
                    </summary>
                    <div className="pl-7 pb-5 text-sm text-vetaro-muted leading-relaxed">
                      {item.a}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* 9. FAIXA FINAL DE CONVERSÃO                               */}
        {/* ========================================================= */}
        <section className="py-16 border-t border-vetaro-border bg-vetaro-surface">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="font-serif text-3xl sm:text-4xl font-normal tracking-[-0.02em] text-vetaro-ink">
                Teste com 5 exames reais da sua rotina hoje mesmo.
              </h2>
              <p className="text-sm text-vetaro-muted">
                Sem cartão de crédito, sem fidelidade e mantendo integralmente o seu padrão de laudo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onStartFree}
                className="px-5 py-3 rounded-lg text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-2 transition-colors"
              >
                <span>Criar conta gratuita</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onLogin}
                className="px-4 py-3 rounded-lg text-sm font-medium border border-vetaro-border bg-vetaro-bg hover:bg-vetaro-subtle text-vetaro-ink transition-colors"
              >
                Já tenho conta
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* ========================================================= */}
      {/* 10. FOOTER INSTITUCIONAL                                  */}
      {/* ========================================================= */}
      <footer className="border-t border-vetaro-border bg-vetaro-bg pt-14 pb-10 text-vetaro-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-vetaro-border">
            <div className="md:col-span-3 space-y-4">
              <VetaroLogo size={28} dark={darkMode} textSize="text-xl" />
              <p className="text-xs leading-relaxed max-w-xs">
                Plataforma brasileira para médicos veterinários emitirem laudos de ultrassom e relatórios cirúrgicos com agilidade e controle financeiro volante.
              </p>
              <a
                href="mailto:contato@vetaro.com.br"
                className="inline-flex items-center gap-2 text-xs font-medium text-vetaro-ink hover:text-vetaro-accent transition-colors"
              >
                <Mail className="w-4 h-4 text-vetaro-accent" />
                <span>contato@vetaro.com.br</span>
              </a>
            </div>

            <div className="md:col-span-3 space-y-3">
              <h4 className="font-mono text-xs uppercase tracking-wider text-vetaro-ink font-semibold">
                Soluções e Guias
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <a href="/sistema-laudo-ultrassom-veterinario" className="hover:text-vetaro-ink transition-colors">
                    Sistema de Laudo de Ultrassom
                  </a>
                </li>
                <li>
                  <a href="/modelo-laudo-ultrassom-veterinario" className="hover:text-vetaro-ink transition-colors">
                    Modelo de Laudo Veterinário
                  </a>
                </li>
                <li>
                  <a href="/software-ultrassonografista-volante" className="hover:text-vetaro-ink transition-colors">
                    Software para Volantes
                  </a>
                </li>
                <li>
                  <a href="/relatorio-cirurgico-veterinario" className="hover:text-vetaro-ink transition-colors">
                    Relatório Cirúrgico Veterinário
                  </a>
                </li>
                <li>
                  <a href="/valores-referencia-ultrassom-veterinario" className="hover:text-vetaro-ink transition-colors">
                    Valores de Referência Ultrassom
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-3">
              <h4 className="font-mono text-xs uppercase tracking-wider text-vetaro-ink font-semibold">
                Institucional
              </h4>
              <ul className="space-y-2 text-xs">
                <li>
                  <a href="#recursos" className="hover:text-vetaro-ink transition-colors">
                    Recursos
                  </a>
                </li>
                <li>
                  <a href="#planos" className="hover:text-vetaro-ink transition-colors">
                    Planos e Preços
                  </a>
                </li>
                <li>
                  <a href="/sobre" className="hover:text-vetaro-ink transition-colors">
                    Sobre a Vetaro
                  </a>
                </li>
                <li>
                  <a href="/termos" className="hover:text-vetaro-ink transition-colors">
                    Termos de Uso
                  </a>
                </li>
                <li>
                  <a href="/privacidade" className="hover:text-vetaro-ink transition-colors">
                    Política de Privacidade
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-3">
              <h4 className="font-mono text-xs uppercase tracking-wider text-vetaro-ink font-semibold">
                Atualizações da plataforma
              </h4>
              <p className="text-xs leading-relaxed">
                Receba novidades sobre recursos clínicos e melhorias do Vetaro Studio.
              </p>

              <form onSubmit={handleNewsletterSubmit} className="flex items-center gap-2 pt-1">
                <label htmlFor="vetaro-newsletter-email" className="sr-only">
                  Seu e-mail
                </label>
                <input
                  id="vetaro-newsletter-email"
                  type="email"
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="seuemail@clinica.com.br"
                  required
                  className="flex-1 min-w-0 py-2 px-3 rounded-lg bg-vetaro-surface border border-vetaro-border text-xs text-vetaro-ink placeholder:text-vetaro-muted/70 focus:outline-none focus:border-vetaro-accent"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] text-xs font-semibold transition-colors shrink-0"
                >
                  Inscrever
                </button>
              </form>

              {newsletterSent && (
                <p className="text-xs text-vetaro-accent font-medium">
                  Inscrição registrada com sucesso.
                </p>
              )}
            </div>
          </div>

          <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs gap-3">
            <p>© 2026 Vetaro. Todos os direitos reservados.</p>
            <p className="font-mono text-[11px]">Feito no Brasil para médicos veterinários</p>
          </div>
        </div>
      </footer>

      {/* ========================================================= */}
      {/* 11. MODAL NATIVO <dialog> — EXEMPLO DE LAUDO A4           */}
      {/* ========================================================= */}
      <dialog
        ref={sampleDialogRef}
        aria-labelledby="sample-report-title"
        {...{ closedby: 'any' }}
        className="vetaro-dialog w-[calc(100%-2rem)] max-w-2xl rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-0 shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-vetaro-border flex items-center justify-between gap-4 bg-vetaro-subtle">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent">
              Exemplo de saída oficial · PDF A4 + Word (.docx)
            </p>
            <h1 id="sample-report-title" className="font-serif text-xl font-normal text-vetaro-ink mt-0.5">
              Laudo de Ultrassonografia Abdominal
            </h1>
          </div>
          <button
            type="button"
            onClick={closeSampleDialog}
            aria-label="Fechar exemplo de laudo"
            autoFocus
            className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[62vh] overflow-y-auto vetaro-scrollbar">
          {/* Cabeçalho simulado do documento A4 */}
          <div className="rounded-lg border border-vetaro-border bg-vetaro-bg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-vetaro-muted block">Paciente</span>
              <strong className="font-semibold text-vetaro-ink">Thor (SRD, Macho)</strong>
            </div>
            <div>
              <span className="text-vetaro-muted block">Idade</span>
              <strong className="font-semibold text-vetaro-ink font-mono tabular-nums">8 anos</strong>
            </div>
            <div>
              <span className="text-vetaro-muted block">Tutora</span>
              <strong className="font-semibold text-vetaro-ink">Mariana Alves</strong>
            </div>
            <div>
              <span className="text-vetaro-muted block">Clínica</span>
              <strong className="font-semibold text-vetaro-ink">Pet Vida</strong>
            </div>
          </div>

          {/* Achados Estruturados */}
          <div className="space-y-3 text-xs sm:text-sm leading-relaxed">
            {STUDIO_ORGANS.map((organ) => (
              <div key={organ.id} className="pb-3 border-b border-vetaro-border-subtle last:border-b-0">
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-vetaro-ink">
                    {organ.title}
                  </h2>
                  <span className="font-mono text-[11px] text-vetaro-accent tabular-nums">
                    {organ.shortMeasure}
                  </span>
                </div>
                <p className="text-vetaro-muted">{organ.text}</p>
              </div>
            ))}

            <div className="rounded-lg border border-vetaro-border bg-vetaro-accent-soft/60 p-3.5">
              <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent font-semibold mb-1">
                Impressão Diagnóstica
              </p>
              <p className="text-xs sm:text-sm text-vetaro-ink">
                Estruturas abdominais avaliadas dentro dos padrões ultrassonográficos de normalidade para a espécie e faixa etária. Correlacionar com os achados clínicos e laboratoriais.
              </p>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-vetaro-border bg-vetaro-subtle flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-vetaro-muted">
            Personalizável com seu logotipo, CRMV, assinatura digital e ordem de órgãos.
          </p>
          <button
            type="button"
            onClick={() => {
              closeSampleDialog();
              onStartFree();
            }}
            className="px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Testar 5 laudos grátis</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </dialog>
    </div>
  );
}
