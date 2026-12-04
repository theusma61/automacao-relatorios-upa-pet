import React, { useState, useEffect, useRef } from 'react';
import {
  Stethoscope,
  Trash2,
  Save,
  Sparkles,
  Upload,
  FileText,
  X,
  CheckCircle2,
  Loader2,
  PenLine,
  RotateCcw
} from 'lucide-react';
import { api } from '../../services/api';

const EXTENSOES_ACEITAS = '.pdf,.docx,.doc,.pages,.txt,.jpg,.jpeg,.png,.webp';

function formatarTamanhoArquivo(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ModeloCirurgicoModal({
  darkMode,
  mode, // 'view' | 'form' | 'import'
  modelo,
  canEdit,
  onClose,
  onSaved,
  onSwitchToEdit,
  onToast
}) {
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    id: '',
    nome: '',
    procedimento: '',
    diagnosticoPreCirurgico: '',
    sinonimos: '',
    descricaoProcedimento: '',
    evolucaoConsideracoes: ''
  });
  const [tabCriacao, setTabCriacao] = useState('manual'); // 'manual' | 'relatorio'
  const [arquivoRelatorio, setArquivoRelatorio] = useState(null);
  const [textoRelatorio, setTextoRelatorio] = useState('');
  const [arrastandoArquivo, setArrastandoArquivo] = useState(false);
  const [extraindo, setExtraindo] = useState(false);
  const [extraidoInfo, setExtraidoInfo] = useState(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (modelo) {
      setFormData({
        id: modelo.id || '',
        nome: modelo.nome || '',
        procedimento: modelo.procedimento || modelo.nome || '',
        diagnosticoPreCirurgico: modelo.diagnosticoPreCirurgico || '',
        sinonimos: Array.isArray(modelo.sinonimos)
          ? modelo.sinonimos.join(', ')
          : modelo.sinonimos || '',
        descricaoProcedimento: modelo.descricaoProcedimento || '',
        evolucaoConsideracoes: modelo.evolucaoConsideracoes || ''
      });
      setTabCriacao('manual');
    } else {
      setFormData({
        id: '',
        nome: '',
        procedimento: '',
        diagnosticoPreCirurgico: '',
        sinonimos: '',
        descricaoProcedimento: '',
        evolucaoConsideracoes: ''
      });
      setTabCriacao(mode === 'import' ? 'relatorio' : 'manual');
    }
    setArquivoRelatorio(null);
    setTextoRelatorio('');
    setArrastandoArquivo(false);
    setExtraindo(false);
    setExtraidoInfo(null);
    setErrorMsg('');
  }, [modelo, mode]);

  if (!mode) return null;

  const isNovoModelo = !formData.id;

  const selecionarArquivo = (file) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg('O arquivo excede o limite máximo de 25 MB.');
      return;
    }
    setErrorMsg('');
    setArquivoRelatorio(file);
  };

  const handleDropArquivo = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setArrastandoArquivo(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) selecionarArquivo(file);
  };

  const handleExtrairDeRelatorio = async () => {
    const textoLimpo = textoRelatorio.trim();
    if (!arquivoRelatorio && textoLimpo.length < 20) {
      setErrorMsg(
        'Envie um arquivo de relatório (PDF, DOCX, Pages, TXT ou imagem) ou cole o texto do relatório (mínimo 20 caracteres).'
      );
      return;
    }

    setExtraindo(true);
    setErrorMsg('');
    try {
      const fd = new FormData();
      if (arquivoRelatorio) {
        fd.append('relatorio', arquivoRelatorio);
      }
      if (textoLimpo) {
        fd.append('textoRelatorio', textoLimpo);
      }

      const res = await api.extrairModeloCirurgicoDeRelatorio(fd);
      const sugerido = res.modeloSugerido || {};

      setFormData({
        id: '',
        nome: sugerido.nome || '',
        procedimento: sugerido.procedimento || sugerido.nome || '',
        diagnosticoPreCirurgico: sugerido.diagnosticoPreCirurgico || '',
        sinonimos: Array.isArray(sugerido.sinonimos)
          ? sugerido.sinonimos.join(', ')
          : sugerido.sinonimos || '',
        descricaoProcedimento: sugerido.descricaoProcedimento || '',
        evolucaoConsideracoes: sugerido.evolucaoConsideracoes || ''
      });

      setExtraidoInfo({
        arquivo: res.arquivoOriginal || arquivoRelatorio?.name || null,
        modoSimulado: Boolean(res.modoSimulado)
      });
      setTabCriacao('manual');

      if (onToast) {
        onToast(
          res.modoSimulado
            ? 'Modelo estruturado em modo simulação local! Revise e clique em Salvar Modelo.'
            : 'Modelo estruturado a partir do seu relatório! Revise e clique em Salvar Modelo.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err.message || 'Não foi possível extrair o modelo a partir do relatório enviado.'
      );
    } finally {
      setExtraindo(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const sinonimosArr = formData.sinonimos
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        ...(formData.id ? { id: formData.id } : {}),
        nome: formData.nome.trim(),
        procedimento: formData.procedimento.trim(),
        diagnosticoPreCirurgico: formData.diagnosticoPreCirurgico.trim(),
        sinonimos: sinonimosArr,
        descricaoProcedimento: formData.descricaoProcedimento.trim(),
        evolucaoConsideracoes: formData.evolucaoConsideracoes.trim()
      };

      const res = await api.salvarModeloCirurgico(payload);
      onToast(`Modelo "${res.modelo?.nome || payload.nome}" salvo com sucesso!`);
      if (onSaved) await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao salvar modelo cirúrgico.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!formData.id) return;
    if (!window.confirm('Deseja realmente excluir este modelo cirúrgico?')) return;
    try {
      await api.excluirModeloCirurgico(formData.id);
      onToast('Modelo cirúrgico excluído com sucesso.');
      if (onSaved) await onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Erro ao excluir modelo.');
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/65 backdrop-blur-xs z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border p-6 shadow-2xl ${
          darkMode
            ? 'bg-[#121E28] border-slate-700 text-white'
            : 'bg-white border-slate-200 text-[#0A141D]'
        }`}
      >
        {mode === 'view' && modelo ? (
          <>
            <div className="flex items-start justify-between pb-3 border-b border-slate-700/40">
              <div>
                <h3 className="text-base font-extrabold">{modelo.nome}</h3>
                <p className="text-xs text-[#00D296] font-bold mt-0.5 flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5" />
                  <span>{modelo.procedimento || modelo.nome}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-white font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto py-4 space-y-4 text-xs leading-relaxed pr-1">
              <div>
                <span className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider block mb-1.5">
                  Sinônimos / Palavras-chave:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.isArray(modelo.sinonimos) && modelo.sinonimos.length > 0 ? (
                    modelo.sinonimos.map((s, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#00D296]/15 text-[#00D296] border border-[#00D296]/30"
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="italic text-slate-400">Nenhum sinônimo cadastrado</span>
                  )}
                </div>
              </div>

              <div>
                <span className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider block mb-1">
                  Diagnóstico Pré-Cirúrgico:
                </span>
                <p
                  className={`p-3 rounded-xl border ${
                    darkMode
                      ? 'bg-[#0A141D] border-slate-800 text-slate-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {modelo.diagnosticoPreCirurgico || 'Não informado / A critério clínico'}
                </p>
              </div>

              <div>
                <span className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider block mb-1">
                  Descrição do Procedimento Cirúrgico (Técnica Padronizada):
                </span>
                <div
                  className={`p-3.5 rounded-xl border whitespace-pre-line ${
                    darkMode
                      ? 'bg-[#0A141D] border-slate-800 text-slate-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {modelo.descricaoProcedimento || 'Nenhuma técnica cadastrada.'}
                </div>
              </div>

              <div>
                <span className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider block mb-1">
                  Evolução e Considerações:
                </span>
                <p
                  className={`p-3 rounded-xl border ${
                    darkMode
                      ? 'bg-[#0A141D] border-slate-800 text-slate-200'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  {modelo.evolucaoConsideracoes || 'Sem considerações adicionais cadastradas.'}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-700/40 flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-400">ID: {modelo.id}</span>
              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onSwitchToEdit(modelo)}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-extrabold bg-[#00D296]/20 text-[#00D296] border border-[#00D296]/40"
                  >
                    Editar este Modelo
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-xl text-xs font-bold bg-slate-500/20 text-slate-300"
                >
                  Fechar
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-700/40 mb-3">
              <div>
                <h3 className="text-base font-extrabold">
                  {formData.id ? 'Editar Modelo Cirúrgico' : 'Novo Modelo Cirúrgico'}
                </h3>
                {isNovoModelo && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Preencha manualmente ou envie um relatório pronto para a IA estruturar o modelo.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-white font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            {/* Alternador de modo (somente ao criar novo modelo) */}
            {isNovoModelo && (
              <div
                className={`p-1 rounded-xl border grid grid-cols-2 gap-1 mb-3.5 ${
                  darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setTabCriacao('manual');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                    tabCriacao === 'manual'
                      ? 'bg-[#00D296] text-[#062E2B] shadow-sm'
                      : darkMode
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-600 hover:text-[#0A141D] hover:bg-white/70'
                  }`}
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Preencher manualmente</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTabCriacao('relatorio');
                    setErrorMsg('');
                  }}
                  className={`py-2 px-3 rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
                    tabCriacao === 'relatorio'
                      ? 'bg-[#00D296] text-[#062E2B] shadow-sm'
                      : darkMode
                      ? 'text-slate-300 hover:text-white hover:bg-white/5'
                      : 'text-slate-600 hover:text-[#0A141D] hover:bg-white/70'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Criar a partir de relatório</span>
                </button>
              </div>
            )}

            {isNovoModelo && tabCriacao === 'relatorio' ? (
              <div className="flex flex-col flex-1 overflow-hidden">
                <div className="overflow-y-auto pr-1 space-y-3.5 text-xs flex-1">
                  {/* Dropzone de upload */}
                  <div>
                    <label className="block font-bold mb-1.5 text-slate-400">
                      Envie um relatório cirúrgico seu (PDF, DOCX, Pages, TXT ou foto)
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={EXTENSOES_ACEITAS}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) selecionarArquivo(f);
                        e.target.value = '';
                      }}
                    />

                    {arquivoRelatorio ? (
                      <div
                        className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                          darkMode
                            ? 'bg-[#0A141D] border-[#00D296]/50'
                            : 'bg-emerald-50/70 border-[#0D5C56]/30'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-[#00D296]/15 text-[#00D296] flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-extrabold truncate">{arquivoRelatorio.name}</p>
                            <p className="text-[11px] text-slate-400">
                              {formatarTamanhoArquivo(arquivoRelatorio.size)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setArquivoRelatorio(null)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                          title="Remover arquivo"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => fileInputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            fileInputRef.current?.click();
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setArrastandoArquivo(true);
                        }}
                        onDragLeave={() => setArrastandoArquivo(false)}
                        onDrop={handleDropArquivo}
                        className={`p-5 rounded-xl border-2 border-dashed text-center cursor-pointer transition ${
                          arrastandoArquivo
                            ? 'border-[#00D296] bg-[#00D296]/10'
                            : darkMode
                            ? 'border-slate-700 bg-[#0A141D]/70 hover:border-[#00D296]/60'
                            : 'border-slate-300 bg-slate-50 hover:border-[#0D5C56]/60'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-xl bg-[#00D296]/15 text-[#00D296] flex items-center justify-center mx-auto mb-2">
                          <Upload className="w-5 h-5" />
                        </div>
                        <p className="font-extrabold text-xs">
                          Clique para selecionar ou arraste o relatório aqui
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          Aceita PDF, Word (.docx), Apple Pages, TXT ou imagem (até 25 MB)
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Separador */}
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                    <span className="flex-1 h-px bg-slate-700/40" />
                    <span>ou cole o texto do relatório</span>
                    <span className="flex-1 h-px bg-slate-700/40" />
                  </div>

                  {/* Textarea para colar relatório */}
                  <div>
                    <textarea
                      rows={6}
                      value={textoRelatorio}
                      onChange={(e) => setTextoRelatorio(e.target.value)}
                      placeholder="Cole aqui um relatório cirúrgico já pronto. A IA removerá automaticamente os dados do paciente/tutor e preservará a sua técnica, fios, planos e estilo de redação..."
                      className={`w-full px-3.5 py-2.5 rounded-xl border font-semibold leading-relaxed ${
                        darkMode
                          ? 'bg-[#0A141D] border-slate-700 text-white placeholder:text-slate-500'
                          : 'bg-slate-50 border-slate-200 text-[#0A141D] placeholder:text-slate-400'
                      }`}
                    />
                  </div>

                  {/* Aviso de como funciona */}
                  <div
                    className={`p-3 rounded-xl border text-[11px] leading-relaxed ${
                      darkMode
                        ? 'bg-[#00D296]/5 border-[#00D296]/25 text-slate-300'
                        : 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                    }`}
                  >
                    <span className="font-extrabold text-[#00D296]">Como funciona:</span> a IA lê o
                    relatório enviado, remove dados identificáveis do paciente e do responsável, e
                    preenche automaticamente o nome do modelo, sinônimos, diagnóstico, técnica
                    cirúrgica e evolução para você revisar antes de salvar.
                  </div>

                  {errorMsg && (
                    <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold">
                      {errorMsg}
                    </div>
                  )}
                </div>

                <div className="pt-3 mt-3 border-t border-slate-700/40 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={extraindo}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-500/20 text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleExtrairDeRelatorio}
                    disabled={extraindo || (!arquivoRelatorio && textoRelatorio.trim().length < 20)}
                    className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[#00D296] text-[#062E2B] disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {extraindo ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Analisando relatório...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Extrair Modelo com IA</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
                <div className="overflow-y-auto pr-1 space-y-3.5 text-xs flex-1">
                  {extraidoInfo && (
                    <div
                      className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        darkMode
                          ? 'bg-[#00D296]/10 border-[#00D296]/40 text-emerald-200'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#00D296] shrink-0 mt-0.5" />
                        <span className="text-[11px] font-bold leading-snug">
                          Modelo estruturado a partir{' '}
                          {extraidoInfo.arquivo ? `de "${extraidoInfo.arquivo}"` : 'do relatório enviado'}
                          {extraidoInfo.modoSimulado ? ' (simulação local)' : ''}. Revise os campos abaixo e clique em Salvar Modelo.
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTabCriacao('relatorio')}
                        className="text-[11px] font-extrabold text-[#00D296] hover:underline inline-flex items-center gap-1 shrink-0 self-end sm:self-center"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Outro relatório</span>
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block font-bold mb-1 text-slate-400">
                      Nome do Modelo *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.nome}
                      onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                      placeholder="Ex: Celiotomia exploratória de urgência"
                      className={`w-full px-3.5 py-2 rounded-xl border font-semibold ${
                        darkMode
                          ? 'bg-[#0A141D] border-slate-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-[#0A141D]'
                      }`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold mb-1 text-slate-400">
                        Procedimento Oficial *
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.procedimento}
                        onChange={(e) =>
                          setFormData({ ...formData, procedimento: e.target.value })
                        }
                        placeholder="Ex: Celiotomia exploratória"
                        className={`w-full px-3.5 py-2 rounded-xl border font-semibold ${
                          darkMode
                            ? 'bg-[#0A141D] border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-200 text-[#0A141D]'
                        }`}
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1 text-slate-400">
                        Diagnóstico Pré-Cirúrgico Padrão
                      </label>
                      <input
                        type="text"
                        value={formData.diagnosticoPreCirurgico}
                        onChange={(e) =>
                          setFormData({ ...formData, diagnosticoPreCirurgico: e.target.value })
                        }
                        placeholder="Ex: Corpo estranho gástrico"
                        className={`w-full px-3.5 py-2 rounded-xl border font-semibold ${
                          darkMode
                            ? 'bg-[#0A141D] border-slate-700 text-white'
                            : 'bg-slate-50 border-slate-200 text-[#0A141D]'
                        }`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold mb-1 text-slate-400">
                      Sinônimos / Palavras-chave (separados por vírgula)
                    </label>
                    <input
                      type="text"
                      value={formData.sinonimos}
                      onChange={(e) => setFormData({ ...formData, sinonimos: e.target.value })}
                      placeholder="Ex: celiotomia, laparotomia, corpo estranho"
                      className={`w-full px-3.5 py-2 rounded-xl border font-semibold ${
                        darkMode
                          ? 'bg-[#0A141D] border-slate-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-[#0A141D]'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1 text-slate-400">
                      Descrição do Procedimento Cirúrgico (Técnica Padronizada) *
                    </label>
                    <textarea
                      required
                      rows={6}
                      value={formData.descricaoProcedimento}
                      onChange={(e) =>
                        setFormData({ ...formData, descricaoProcedimento: e.target.value })
                      }
                      placeholder="Descreva a técnica cirúrgica oficial..."
                      className={`w-full px-3.5 py-2 rounded-xl border font-semibold leading-relaxed ${
                        darkMode
                          ? 'bg-[#0A141D] border-slate-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-[#0A141D]'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1 text-slate-400">
                      Evolução e Considerações Pós-Operatórias
                    </label>
                    <textarea
                      rows={3}
                      value={formData.evolucaoConsideracoes}
                      onChange={(e) =>
                        setFormData({ ...formData, evolucaoConsideracoes: e.target.value })
                      }
                      placeholder="Considerações sobre o pós-cirúrgico..."
                      className={`w-full px-3.5 py-2 rounded-xl border font-semibold leading-relaxed ${
                        darkMode
                          ? 'bg-[#0A141D] border-slate-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-[#0A141D]'
                      }`}
                    />
                  </div>

                  {errorMsg && (
                    <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold">
                      {errorMsg}
                    </div>
                  )}
                </div>

                <div className="pt-3 mt-3 border-t border-slate-700/40 flex items-center justify-between">
                  {formData.id ? (
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="text-xs font-bold text-rose-400 hover:text-rose-300 flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Excluir Modelo
                    </button>
                  ) : (
                    <span />
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-500/20 text-slate-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-xl text-xs font-extrabold bg-[#00D296] text-[#062E2B] flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Salvando...' : 'Salvar Modelo'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
