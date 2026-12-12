import React, { useEffect, useRef } from 'react';
import { ArrowLeft, Lock, Mail, Moon, Sun } from 'lucide-react';
import { VetaroLogo } from '../components/icons/VetaroIcons';

const ACCESS_HIGHLIGHTS = [
  {
    num: '01',
    title: '5 laudos gratuitos na hora',
    desc: 'Teste com capturas reais do seu aparelho de ultrassom, sem cadastrar cartão.'
  },
  {
    num: '02',
    title: 'Seu padrão visual e textual',
    desc: 'Suba de 1 a 10 PDFs antigos para clonar ordem dos órgãos, fontes e cabeçalho.'
  },
  {
    num: '03',
    title: 'Ambiente clínico isolado (LGPD)',
    desc: 'Autenticação Google sem senha extra e histórico protegido exclusivamente na sua conta.'
  }
];

export default function LoginPage({
  darkMode,
  setDarkMode,
  ssoConfig,
  onGoogleCredential,
  onBackToLanding,
  onToast
}) {
  const googleBtnRef = useRef(null);

  useEffect(() => {
    if (!ssoConfig?.googleClientId) return;
    let timer = null;
    let cancelled = false;

    const renderBtn = () => {
      if (cancelled) return;
      if (
        window.google &&
        window.google.accounts &&
        window.google.accounts.id &&
        googleBtnRef.current
      ) {
        googleBtnRef.current.innerHTML = '';
        window.google.accounts.id.initialize({
          client_id: ssoConfig.googleClientId,
          callback: async (response) => {
            try {
              await onGoogleCredential(response.credential);
              onToast('Autenticado com sucesso.');
            } catch (err) {
              onToast('Erro no login Google: ' + (err?.message || 'tente novamente'));
            }
          }
        });
        const containerWidth = Math.min(
          Math.max(googleBtnRef.current.offsetWidth || 320, 240),
          360
        );
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: darkMode ? 'filled_black' : 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: containerWidth
        });
      } else {
        timer = setTimeout(renderBtn, 350);
      }
    };

    renderBtn();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [ssoConfig, darkMode, onGoogleCredential, onToast]);

  return (
    <div className="min-h-screen bg-vetaro-bg text-vetaro-ink flex flex-col justify-between transition-colors duration-200">
      {/* Barra superior minimalista */}
      <header className="border-b border-vetaro-border bg-vetaro-bg/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 sm:gap-6">
            {onBackToLanding ? (
              <button
                type="button"
                onClick={onBackToLanding}
                aria-label="Voltar para a página inicial da Vetaro"
                className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-vetaro-accent rounded-md"
              >
                <VetaroLogo size={28} dark={darkMode} textSize="text-xl" />
              </button>
            ) : (
              <VetaroLogo size={28} dark={darkMode} textSize="text-xl" />
            )}

            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-vetaro-muted hover:text-vetaro-ink transition-colors px-2.5 py-1.5 rounded-lg hover:bg-vetaro-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Voltar ao site</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            aria-label={darkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={darkMode ? 'Modo Claro (Papel Clínico)' : 'Modo Escuro (Sala de Exame)'}
            className="px-3 py-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink text-xs font-medium inline-flex items-center gap-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span className="hidden sm:inline">
              {darkMode ? 'Papel Clínico' : 'Sala de Exame'}
            </span>
          </button>
        </div>
      </header>

      {/* Corpo principal: Split Editorial Assimétrico */}
      <main className="flex-1 flex items-center py-10 sm:py-16">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            {/* Coluna Esquerda: Contexto Editorial */}
            <div className="lg:col-span-6 space-y-6 order-2 lg:order-1">
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-vetaro-accent font-medium">
                Acesso Profissional · Vetaro Studio
              </p>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[46px] font-normal tracking-[-0.025em] leading-[1.1] text-vetaro-ink">
                Entre na sua bancada de laudos em um clique.
              </h1>

              <p className="text-sm sm:text-base text-vetaro-muted leading-relaxed max-w-lg">
                Acesse seus modelos de ultrassonografia, relatórios cirúrgicos e o controle das clínicas parceiras com a sua conta Google.
              </p>

              <ol className="pt-2 border-t border-vetaro-border divide-y divide-vetaro-border-subtle max-w-lg">
                {ACCESS_HIGHLIGHTS.map((item) => (
                  <li key={item.num} className="py-4 flex items-baseline gap-4">
                    <span className="font-mono text-xs font-semibold text-vetaro-accent tabular-nums shrink-0">
                      {item.num}
                    </span>
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-vetaro-ink">{item.title}</p>
                      <p className="text-xs sm:text-sm text-vetaro-muted leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Coluna Direita: Painel de Autenticação */}
            <div className="lg:col-span-6 lg:pl-6 order-1 lg:order-2">
              <div className="w-full max-w-md mx-auto lg:ml-auto lg:mr-0 rounded-xl border border-vetaro-border bg-vetaro-surface overflow-hidden">
                <div className="px-6 sm:px-8 py-4 border-b border-vetaro-border-subtle bg-vetaro-subtle flex items-center justify-between gap-3">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-vetaro-muted whitespace-nowrap">
                    Google SSO
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-vetaro-accent whitespace-nowrap">
                    <Lock className="w-3 h-3 shrink-0" />
                    Conexão segura
                  </span>
                </div>

                <div className="p-6 sm:p-8 space-y-6">
                  <div className="space-y-1.5">
                    <h2 className="font-serif text-2xl sm:text-[26px] font-normal tracking-[-0.02em] text-vetaro-ink">
                      Entrar ou criar conta
                    </h2>
                    <p className="text-sm text-vetaro-muted leading-relaxed">
                      Se for seu primeiro acesso, sua conta gratuita com 5 laudos será ativada automaticamente.
                    </p>
                  </div>

                  {/* Ação principal: Google Identity Services */}
                  <div className="pt-1">
                    {ssoConfig?.googleClientId ? (
                      <div className="w-full flex justify-center min-h-[44px]" ref={googleBtnRef} />
                    ) : (
                      <div className="w-full p-4 rounded-lg border border-vetaro-border bg-vetaro-subtle space-y-2 text-left">
                        <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent font-semibold">
                          Configuração local pendente
                        </p>
                        <p className="text-xs text-vetaro-muted leading-relaxed">
                          Defina a variável{' '}
                          <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-vetaro-bg border border-vetaro-border text-vetaro-ink">
                            GOOGLE_CLIENT_ID
                          </code>{' '}
                          no arquivo{' '}
                          <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-vetaro-bg border border-vetaro-border text-vetaro-ink">
                            .env
                          </code>{' '}
                          do servidor para habilitar o botão de acesso Google.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Nota de privacidade e termos */}
                  <div className="pt-5 border-t border-vetaro-border-subtle space-y-3">
                    <p className="text-xs text-vetaro-muted leading-relaxed">
                      Não solicitamos senha separada nem cartão de crédito. Ao continuar, você concorda com os{' '}
                      <a
                        href="/termos"
                        className="text-vetaro-ink underline underline-offset-2 decoration-vetaro-border hover:decoration-vetaro-accent transition-colors"
                      >
                        Termos de Uso
                      </a>{' '}
                      e a{' '}
                      <a
                        href="/privacidade"
                        className="text-vetaro-ink underline underline-offset-2 decoration-vetaro-border hover:decoration-vetaro-accent transition-colors"
                      >
                        Política de Privacidade
                      </a>
                      .
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Rodapé discreto */}
      <footer className="border-t border-vetaro-border-subtle py-5 text-xs text-vetaro-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>© 2026 Vetaro · Plataforma clínica veterinária</p>
          <div className="flex items-center gap-5">
            <a
              href="mailto:contato@vetaro.com.br"
              className="inline-flex items-center gap-1.5 hover:text-vetaro-ink transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-vetaro-accent" />
              <span>contato@vetaro.com.br</span>
            </a>
            <a href="/termos" className="hover:text-vetaro-ink transition-colors">
              Termos
            </a>
            <a href="/privacidade" className="hover:text-vetaro-ink transition-colors">
              Privacidade
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
