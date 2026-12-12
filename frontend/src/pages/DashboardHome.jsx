import React from 'react';
import {
  FileText,
  ArrowRight,
  ArrowUpRight,
  RefreshCw,
  Share2,
  Eye,
  Wallet,
  Palette
} from 'lucide-react';
import { UltrasoundIcon } from '../components/icons/VetaroIcons';

const LIMITE_ATIVIDADES_INICIO = 5;

export default function DashboardHome({
  isTabletLayout = false,
  isMobileLayout = false,
  activities = [],
  totalHistoryCount = 0,
  loadingHistory = false,
  onRefreshHistory,
  onNavigate,
  onSelectReport,
  onShareReport
}) {
  const recentActivities = activities.slice(0, LIMITE_ATIVIDADES_INICIO);
  const totalDocumentos = Math.max(Number(totalHistoryCount || 0), activities.length);

  return (
    <div className="space-y-8">
      {/* 1. Bancada de Emissão: Ultrassom (Primária) + Cirurgia (Secundária) */}
      <section aria-label="Iniciar novo documento">
        <div
          className={`grid ${
            isMobileLayout || isTabletLayout ? 'grid-cols-1 gap-4' : 'grid-cols-2 gap-5'
          }`}
        >
          {/* Módulo 01: Laudo de Ultrassom */}
          <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-6 flex flex-col justify-between gap-6 transition-colors hover:border-vetaro-accent/60">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-vetaro-accent font-medium">
                  01 · Ultrassonografia
                </span>
                <UltrasoundIcon className="w-5 h-5 text-vetaro-accent" />
              </div>

              <div>
                <h2 className="font-serif text-2xl font-normal tracking-[-0.02em] text-vetaro-ink">
                  Laudo de Ultrassom
                </h2>
                <p className="text-sm text-vetaro-muted mt-1.5 leading-relaxed">
                  Suba as capturas do aparelho, revise cada órgão sincronizado no Vetaro Studio e exporte em PDF e Word.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-vetaro-border-subtle flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNavigate('ultrassom')}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] inline-flex items-center gap-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
              >
                <span>Novo laudo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="font-mono text-[11px] text-vetaro-muted">
                Mindray · GE · Esaote
              </span>
            </div>
          </div>

          {/* Módulo 02: Relatório Cirúrgico */}
          <div className="rounded-xl border border-vetaro-border bg-vetaro-surface p-6 flex flex-col justify-between gap-6 transition-colors hover:border-vetaro-accent/60">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-vetaro-muted font-medium">
                  02 · Cirurgia
                </span>
                <FileText className="w-5 h-5 text-vetaro-muted" />
              </div>

              <div>
                <h2 className="font-serif text-2xl font-normal tracking-[-0.02em] text-vetaro-ink">
                  Relatório Cirúrgico
                </h2>
                <p className="text-sm text-vetaro-muted mt-1.5 leading-relaxed">
                  Dite o pós-operatório por áudio, digite ou anexe a ficha para estruturar o relatório oficial em página única.
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-vetaro-border-subtle flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onNavigate('relatorio')}
                className="px-4 py-2.5 rounded-lg text-sm font-semibold border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-2 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vetaro-accent"
              >
                <span>Novo relatório</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="font-mono text-[11px] text-vetaro-muted">
                Áudio · Texto · DOCX
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Faixa de Atalhos Operacionais */}
      <section
        aria-label="Atalhos operacionais"
        className="border-y border-vetaro-border py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
      >
        <div className="flex items-center gap-2 text-vetaro-muted">
          <span className="font-mono font-semibold text-vetaro-ink tabular-nums">
            {totalDocumentos}
          </span>
          <span>
            {totalDocumentos === 1 ? 'documento salvo no histórico' : 'documentos salvos no histórico'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => onNavigate('volante')}
            className="inline-flex items-center gap-1.5 font-medium text-vetaro-muted hover:text-vetaro-ink transition-colors"
          >
            <Wallet className="w-3.5 h-3.5 text-vetaro-accent" />
            <span>Modo Volante &amp; Repasses</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('meus-padroes')}
            className="inline-flex items-center gap-1.5 font-medium text-vetaro-muted hover:text-vetaro-ink transition-colors"
          >
            <Palette className="w-3.5 h-3.5 text-vetaro-accent" />
            <span>Meus Padrões</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 3. Atividade Recente */}
      <section aria-labelledby="recent-activity-heading" className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2
              id="recent-activity-heading"
              className="font-serif text-xl font-normal tracking-[-0.015em] text-vetaro-ink"
            >
              Atividade recente
            </h2>
            {onRefreshHistory && (
              <button
                type="button"
                onClick={onRefreshHistory}
                aria-label="Atualizar atividade recente"
                title="Atualizar histórico"
                className="p-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-vetaro-accent"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>

          {totalDocumentos > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('historico')}
              className="text-xs sm:text-sm font-medium text-vetaro-accent hover:text-vetaro-accent-hover inline-flex items-center gap-1.5 transition-colors"
            >
              <span>
                Ver histórico completo
                {totalDocumentos > LIMITE_ATIVIDADES_INICIO ? ` (${totalDocumentos})` : ''}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="rounded-xl border border-vetaro-border bg-vetaro-surface divide-y divide-vetaro-border-subtle overflow-hidden">
          {recentActivities.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-3">
              <p className="text-sm text-vetaro-muted">
                {loadingHistory
                  ? 'Carregando exames recentes...'
                  : 'Nenhum laudo de ultrassom ou relatório cirúrgico emitido ainda.'}
              </p>
              {!loadingHistory && (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate('ultrassom')}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors"
                  >
                    Emitir primeiro laudo
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('relatorio')}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-subtle hover:bg-vetaro-bg text-vetaro-ink transition-colors"
                  >
                    Criar relatório cirúrgico
                  </button>
                </div>
              )}
            </div>
          ) : (
            recentActivities.map((item) => {
              const isUltrasound = item.type === 'ultrassom' || item.tipo === 'ultrassom';
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectReport(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectReport(item);
                    }
                  }}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-vetaro-subtle transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-vetaro-accent"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center font-mono text-[11px] font-semibold shrink-0 ${
                        isUltrasound
                          ? 'border-vetaro-accent/30 bg-vetaro-accent-soft text-vetaro-accent'
                          : 'border-vetaro-border bg-vetaro-subtle text-vetaro-muted'
                      }`}
                    >
                      {isUltrasound ? 'US' : 'CIR'}
                    </span>

                    <div className="min-w-0">
                      <p className="text-sm font-medium text-vetaro-ink truncate">
                        <span>{item.title}</span>
                        {item.patient ? (
                          <span className="text-vetaro-muted font-normal"> — {item.patient}</span>
                        ) : null}
                      </p>
                      {(item.tutor || item.date) && (
                        <p className="text-xs text-vetaro-muted truncate mt-0.5">
                          {item.tutor ? `Tutor: ${item.tutor}` : ''}
                          {item.tutor && item.date ? ' · ' : ''}
                          <span className="font-mono text-[11px] tabular-nums">
                            {item.date || ''}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {Number(item.visualizacoes || 0) > 0 && (
                      <span
                        title={`Visualizado ${item.visualizacoes}x via link público`}
                        className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md border border-vetaro-border bg-vetaro-subtle font-mono text-[11px] tabular-nums text-vetaro-muted"
                      >
                        <Eye className="w-3 h-3 text-vetaro-accent" />
                        <span>{item.visualizacoes}x</span>
                      </span>
                    )}

                    <span className="hidden sm:inline-block px-2 py-1 rounded-md bg-vetaro-accent-soft text-vetaro-accent font-mono text-[11px] font-medium">
                      {item.status}
                    </span>

                    {onShareReport && (
                      <button
                        type="button"
                        aria-label={`Compartilhar ${item.title}`}
                        title="Compartilhar via WhatsApp / Link Público"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShareReport(item);
                        }}
                        className="p-2 rounded-lg border border-vetaro-border bg-vetaro-bg text-vetaro-muted hover:text-vetaro-accent hover:border-vetaro-accent/60 transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <ArrowUpRight className="w-4 h-4 text-vetaro-muted hidden sm:block" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
