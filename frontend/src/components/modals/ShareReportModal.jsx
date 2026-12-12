import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Eye,
  EyeOff,
  MessageCircle,
  Building2,
  QrCode,
  ShieldCheck,
  Save,
  Loader2,
  AlertCircle,
  FileText
} from 'lucide-react';
import { api } from '../../services/api';

function formatarDataHoraPtBr(isoString) {
  if (!isoString) return '';
  try {
    const dt = new Date(isoString);
    if (isNaN(dt.getTime())) return '';
    return dt.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (_) {
    return '';
  }
}

function normalizarTelefoneWhatsApp(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export default function ShareReportModal({
  isOpen,
  onClose,
  tipo = 'ultrassom',
  documentoId = '',
  pacienteNome = 'Paciente',
  pacienteEspecie = '',
  tutorNome = '',
  procedimento = '',
  onToast,
  onStatusChanged
}) {
  const dialogRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');
  const [dados, setDados] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);

  const [resumoText, setResumoText] = useState('');
  const [resumoOriginal, setResumoOriginal] = useState('');
  const [gerandoResumo, setGerandoResumo] = useState(false);
  const [salvandoResumo, setSalvandoResumo] = useState(false);

  const [telefoneDestino, setTelefoneDestino] = useState('');
  const [exibirQrRodape, setExibirQrRodape] = useState(false);
  const [salvandoQrRodape, setSalvandoQrRodape] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      if (isOpen) onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [isOpen, onClose]);

  const carregarDadosLink = useCallback(async () => {
    if (!isOpen || !documentoId) return;
    setLoading(true);
    setErro('');
    try {
      const [res, qrPref] = await Promise.all([
        api.obterLinkCompartilhamento(tipo, documentoId),
        api.getPreferenciaQrCodeRodape().catch(() => ({ exibirQrCodeRodape: false }))
      ]);
      setDados(res);
      setExibirQrRodape(Boolean(qrPref?.exibirQrCodeRodape));
      const txt = res?.resumoTutor || '';
      setResumoText(txt);
      setResumoOriginal(txt);
    } catch (err) {
      setErro(err?.message || 'Não foi possível carregar o link de compartilhamento.');
    } finally {
      setLoading(false);
    }
  }, [isOpen, tipo, documentoId]);

  useEffect(() => {
    if (isOpen) {
      carregarDadosLink();
    } else {
      setCopiado(false);
      setErro('');
    }
  }, [isOpen, carregarDadosLink]);

  const linkAtivo = dados?.linkAtivo !== false;
  const urlPublica = dados?.urlPublica || '';
  const visualizacoes = Number(dados?.visualizacoes || 0);
  const ultimaVis = formatarDataHoraPtBr(dados?.ultimaVisualizacaoEm);
  const resumoModificado = resumoText.trim() !== resumoOriginal.trim();

  const handleCopiarLink = async () => {
    if (!urlPublica) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(urlPublica);
      } else {
        const el = document.createElement('textarea');
        el.value = urlPublica;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
      api.registrarEnvioCompartilhamento(tipo, documentoId).catch(() => {});
      if (onToast) onToast('Link público copiado para a área de transferência.');
    } catch (_) {
      if (onToast) onToast('Não foi possível copiar automaticamente. Selecione o link acima.');
    }
  };

  const handleToggleLinkAtivo = async () => {
    if (!documentoId || togglingStatus) return;
    const proximo = !linkAtivo;
    setTogglingStatus(true);
    try {
      const res = await api.alterarStatusLink(tipo, documentoId, proximo);
      setDados((prev) => (prev ? { ...prev, linkAtivo: res.linkAtivo } : prev));
      if (onStatusChanged) {
        onStatusChanged({ id: dados?.id || documentoId, linkAtivo: res.linkAtivo });
      }
      if (onToast) {
        onToast(
          res.linkAtivo
            ? 'Link público reativado com sucesso.'
            : 'Link público desativado (acesso externo bloqueado).'
        );
      }
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao alterar status do link.');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleGerarResumoIA = async (forcarRegeneracao = false) => {
    if (!documentoId || gerandoResumo) return;
    setGerandoResumo(true);
    setErro('');
    try {
      const res = await api.gerarResumoTutor(tipo, documentoId, forcarRegeneracao);
      const novoTexto = res?.resumoTutor || '';
      setResumoText(novoTexto);
      setResumoOriginal(novoTexto);
      setDados((prev) => (prev ? { ...prev, resumoTutor: novoTexto } : prev));
      if (onToast) onToast('Resumo em linguagem simples pronto para revisão.');
    } catch (err) {
      const msg = err?.message || 'Erro ao gerar resumo com IA.';
      setErro(msg);
      if (onToast) onToast(msg);
    } finally {
      setGerandoResumo(false);
    }
  };

  const handleSalvarResumo = async () => {
    if (!documentoId || salvandoResumo) return;
    setSalvandoResumo(true);
    try {
      const res = await api.salvarResumoTutor(tipo, documentoId, resumoText);
      const salvo = res?.resumoTutor || '';
      setResumoText(salvo);
      setResumoOriginal(salvo);
      setDados((prev) => (prev ? { ...prev, resumoTutor: salvo } : prev));
      if (onToast) onToast('Resumo para o tutor salvo com sucesso.');
    } catch (err) {
      if (onToast) onToast(err?.message || 'Erro ao salvar resumo.');
    } finally {
      setSalvandoResumo(false);
    }
  };

  const abrirWhatsApp = (destino) => {
    if (!urlPublica) return;
    if (!linkAtivo) {
      if (onToast) onToast('Reative o link público antes de enviar pelo WhatsApp.');
      return;
    }

    const tipoLabel = tipo === 'cirurgia' ? 'relatório cirúrgico' : 'laudo de ultrassonografia';
    const nomeLimpo = pacienteNome || 'seu pet';
    const resumoLimpo = resumoText.trim();

    let mensagem = '';
    if (destino === 'tutor') {
      const saudacao = tutorNome ? `Olá, ${tutorNome}!` : 'Olá!';
      mensagem = [
        `${saudacao} Segue o ${tipoLabel} do(a) ${nomeLimpo}.`,
        resumoLimpo ? `\n${resumoLimpo}` : '',
        `\nAcesse o documento completo em PDF pelo link:\n${urlPublica}`
      ]
        .filter(Boolean)
        .join('\n');
    } else {
      const detalheClinico = [
        pacienteEspecie ? `(${pacienteEspecie})` : '',
        tipo === 'cirurgia' && procedimento ? `— ${procedimento}` : ''
      ]
        .filter(Boolean)
        .join(' ');
      mensagem = [
        `Olá! Segue o ${tipoLabel} do paciente ${nomeLimpo}${
          detalheClinico ? ` ${detalheClinico}` : ''
        }.`,
        `\nLink direto para visualização e download do PDF:\n${urlPublica}`
      ].join('\n');
    }

    const telefoneEfetivo =
      telefoneDestino.trim() ||
      (destino === 'clinica' ? dados?.clinicaParceira?.whatsapp || '' : '');
    const phone = normalizarTelefoneWhatsApp(telefoneEfetivo);
    const whatsappUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(mensagem)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(mensagem)}`;

    api.registrarEnvioCompartilhamento(tipo, documentoId).catch(() => {});
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-modal-title"
      {...{ closedby: 'any' }}
      className="vetaro-dialog w-[calc(100%-1.5rem)] max-w-xl rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-0 shadow-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent truncate">
            Entrega digital · {pacienteNome}
            {pacienteEspecie ? ` (${pacienteEspecie})` : ''}
          </p>
          <h1
            id="share-modal-title"
            className="font-serif text-xl font-normal text-vetaro-ink mt-0.5 truncate"
          >
            Compartilhar {tipo === 'cirurgia' ? 'relatório cirúrgico' : 'laudo digital'}
          </h1>
        </div>

        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Fechar modal de compartilhamento"
          className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto vetaro-scrollbar">
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-vetaro-muted">
            <Loader2 className="w-6 h-6 animate-spin text-vetaro-accent" />
            <p className="text-xs font-medium">Preparando link privado e QR Code...</p>
          </div>
        ) : (
          <>
            {erro && (
              <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{erro}</span>
              </div>
            )}

            {/* Bloco 1: Link Público, QR Code e Status LGPD */}
            <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  {visualizacoes > 0 ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] tabular-nums bg-vetaro-accent-soft text-vetaro-accent">
                      <Eye className="w-3.5 h-3.5" />
                      Visualizado {visualizacoes}x{ultimaVis ? ` · ${ultimaVis}` : ''}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] bg-vetaro-surface border border-vetaro-border text-vetaro-muted">
                      <Eye className="w-3.5 h-3.5" />
                      Aguardando visualização
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={togglingStatus || !dados}
                  onClick={handleToggleLinkAtivo}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] font-medium border transition-colors disabled:opacity-50 ${
                    linkAtivo
                      ? 'border-vetaro-accent/40 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  {linkAtivo ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  <span>{linkAtivo ? 'Link ativo' : 'Link desativado'}</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {dados?.qrCodeDataUri ? (
                  <div className="p-1.5 rounded-lg bg-white border border-vetaro-border shrink-0">
                    <img
                      src={dados.qrCodeDataUri}
                      alt="QR Code do laudo"
                      className="w-16 h-16 block"
                    />
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted flex items-center justify-center shrink-0">
                    <QrCode className="w-6 h-6" />
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    readOnly
                    aria-label="Link privado do documento"
                    value={urlPublica}
                    onFocus={(e) => e.target.select()}
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono border border-vetaro-border bg-vetaro-bg text-vetaro-ink outline-none focus:border-vetaro-accent"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopiarLink}
                      disabled={!urlPublica}
                      className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {copiado ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiado ? 'Link copiado' : 'Copiar link'}</span>
                    </button>
                    {urlPublica && (
                      <a
                        href={urlPublica}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-3 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-vetaro-border-subtle flex items-center justify-between gap-2">
                <span className="text-xs text-vetaro-muted">
                  Imprimir QR Code no rodapé dos próximos PDFs
                </span>
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-vetaro-ink">
                  <input
                    type="checkbox"
                    checked={exibirQrRodape}
                    disabled={salvandoQrRodape}
                    onChange={async (e) => {
                      const val = e.target.checked;
                      setExibirQrRodape(val);
                      setSalvandoQrRodape(true);
                      try {
                        await api.salvarPreferenciaQrCodeRodape(val);
                        if (onToast) {
                          onToast(
                            val
                              ? 'QR Code ativado no rodapé dos próximos PDFs.'
                              : 'QR Code removido do rodapé dos próximos PDFs.'
                          );
                        }
                      } catch (_) {
                        setExibirQrRodape(!val);
                      } finally {
                        setSalvandoQrRodape(false);
                      }
                    }}
                    className="w-4 h-4 rounded"
                  />
                  <span>{exibirQrRodape ? 'Ativo' : 'Desativado'}</span>
                </label>
              </div>
            </div>

            {/* Bloco 2: Resumo em linguagem simples para o tutor */}
            <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-vetaro-ink flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-vetaro-accent" />
                    <span>Resumo para o tutor</span>
                  </h2>
                  <p className="text-xs text-vetaro-muted mt-0.5">
                    Opcional — acompanha a mensagem do WhatsApp e a página do laudo.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={gerandoResumo || !dados}
                  onClick={() => handleGerarResumoIA(Boolean(resumoText.trim()))}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-vetaro-accent/40 bg-vetaro-accent-soft text-vetaro-accent hover:border-vetaro-accent inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${gerandoResumo ? 'animate-spin' : ''}`} />
                  <span>
                    {gerandoResumo
                      ? 'Gerando...'
                      : resumoText.trim()
                      ? 'Regerar resumo'
                      : 'Gerar resumo'}
                  </span>
                </button>
              </div>

              <textarea
                rows={4}
                value={resumoText}
                onChange={(e) => setResumoText(e.target.value)}
                placeholder="Clique em 'Gerar resumo' para traduzir os achados técnicos em linguagem acolhedora ao tutor, ou escreva sua própria mensagem..."
                className="w-full rounded-lg p-3 text-xs sm:text-sm leading-relaxed border border-vetaro-border bg-vetaro-bg text-vetaro-ink placeholder:text-vetaro-muted/70 outline-none focus:border-vetaro-accent resize-y"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-vetaro-muted">
                  Revise antes de enviar. Não substitui a avaliação clínica do médico veterinário.
                </span>
                {resumoModificado && (
                  <button
                    type="button"
                    disabled={salvandoResumo}
                    onClick={handleSalvarResumo}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{salvandoResumo ? 'Salvando...' : 'Salvar resumo'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Bloco 3: Envio em 1 clique no WhatsApp */}
            <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 space-y-3">
              <div>
                <label
                  htmlFor="share-whatsapp-phone"
                  className="block text-xs font-medium text-vetaro-muted mb-1.5"
                >
                  WhatsApp do destinatário (opcional, com DDD)
                </label>
                <input
                  id="share-whatsapp-phone"
                  type="tel"
                  value={telefoneDestino}
                  onChange={(e) => setTelefoneDestino(e.target.value)}
                  placeholder="Ex: (31) 99999-8888 — ou deixe em branco para escolher no WhatsApp"
                  className="w-full px-3 py-2 rounded-lg text-xs sm:text-sm font-mono border border-vetaro-border bg-vetaro-bg text-vetaro-ink placeholder:text-vetaro-muted/70 outline-none focus:border-vetaro-accent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!urlPublica || !linkAtivo}
                  onClick={() => abrirWhatsApp('tutor')}
                  className="py-2.5 px-4 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Enviar para o Tutor</span>
                </button>

                <button
                  type="button"
                  disabled={!urlPublica || !linkAtivo}
                  onClick={() => abrirWhatsApp('clinica')}
                  className="py-2.5 px-4 rounded-lg text-xs sm:text-sm font-medium border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-bg text-vetaro-ink transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  <Building2 className="w-4 h-4 text-vetaro-accent" />
                  <span className="truncate">
                    {dados?.clinicaParceira?.nome
                      ? `Enviar p/ ${dados.clinicaParceira.nome.slice(0, 18)}`
                      : 'Enviar para Clínica'}
                  </span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
