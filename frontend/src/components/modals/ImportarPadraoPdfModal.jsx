import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Upload,
  FileText,
  X,
  AlertTriangle
} from 'lucide-react';

/**
 * Modal reutilizável para reimportação de padrão visual/clínico a partir de PDFs com IA.
 * Evita ocupar espaço permanente na tela quando o usuário já possui um padrão salvo.
 */
export function ImportarPadraoPdfModal({
  isOpen,
  darkMode,
  titulo = 'Importar Padrão com IA',
  subtitulo = 'Envie de 1 a 10 documentos em PDF para extrair layout, cores, tipografia e estrutura.',
  textoDropzone = 'Clique para selecionar até 10 arquivos em PDF',
  descricaoDropzone = 'Arquivos suportados: .pdf (máx. 15MB por arquivo).',
  textoBotaoAnalisar = 'Analisar e Extrair Padrão (IA)',
  arquivosPdfs = [],
  analisando = false,
  etapaAnalise = '',
  fileInputRef,
  onSelecionarArquivos,
  onRemoverArquivo,
  onAnalisar,
  onClose,
  formatarTamanho
}) {
  const [dragAtivo, setDragAtivo] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setDragAtivo(false);
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !analisando) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, analisando, onClose]);

  if (!isOpen) return null;

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!analisando && !dragAtivo) setDragAtivo(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragAtivo(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragAtivo(false);
    if (analisando) return;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0 && onSelecionarArquivos) {
      onSelecionarArquivos({ target: { files } });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={() => !analisando && onClose()}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-[#0F1C26] border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-[#0A141D]'
        }`}
      >
        {/* Cabeçalho */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            darkMode ? 'border-slate-800 bg-[#0A141D]/70' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#00D296]/15 text-[#00D296] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">{titulo}</h3>
              <p className={`text-[11px] truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>{subtitulo}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={analisando}
            onClick={onClose}
            aria-label="Fechar modal"
            className={`p-1.5 rounded-lg transition disabled:opacity-40 ${
              darkMode
                ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/40'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-200/70'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className={`font-medium ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              O padrão atual será atualizado para revisão antes de salvar.
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold shrink-0 ${
                arquivosPdfs.length > 0
                  ? darkMode
                    ? 'bg-[#00D296]/20 text-[#00D296]'
                    : 'bg-[#DDF7F0] text-[#0D5C56]'
                  : darkMode
                  ? 'bg-slate-800 text-slate-400'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {arquivosPdfs.length} / 10 PDFs
            </span>
          </div>

          <div
            onClick={() => !analisando && fileInputRef?.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
              analisando ? 'opacity-60 pointer-events-none' : ''
            } ${
              dragAtivo
                ? 'border-[#00D296] bg-[#00D296]/10 ring-2 ring-[#00D296]/25'
                : darkMode
                ? 'border-slate-700 bg-[#0A141D] hover:border-[#00D296] hover:bg-slate-800/40'
                : 'border-slate-300 bg-slate-50 hover:border-[#00D296] hover:bg-slate-100'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              multiple
              accept=".pdf,application/pdf"
              onChange={onSelecionarArquivos}
              className="hidden"
            />
            <div className="w-11 h-11 rounded-2xl bg-[#00D296]/15 text-[#00D296] flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-xs sm:text-sm font-extrabold">{textoDropzone}</p>
            <p className={`text-[11px] max-w-md ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {descricaoDropzone}
            </p>
          </div>

          {arquivosPdfs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
              {arquivosPdfs.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                    darkMode ? 'bg-[#0A141D] border-slate-800' : 'bg-slate-100 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="font-bold truncate">{file.name}</span>
                    {formatarTamanho && (
                      <span className="text-[10px] text-slate-400 shrink-0">
                        ({formatarTamanho(file.size)})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={analisando}
                    onClick={() => onRemoverArquivo(idx)}
                    className="p-1 hover:text-rose-400 transition text-slate-400 shrink-0 disabled:opacity-40"
                    title="Remover arquivo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {analisando && (
            <div
              className={`p-4 rounded-xl border text-center space-y-2 animate-pulse ${
                darkMode
                  ? 'bg-[#0A141D] border-[#00D296]/40'
                  : 'bg-[#00D296]/5 border-[#00D296]/30'
              }`}
            >
              <div className="w-8 h-8 rounded-full border-2 border-[#00D296] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs font-extrabold text-[#00D296]">
                {etapaAnalise || 'Processando documentos com IA Multimodal...'}
              </p>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div
          className={`px-5 py-3.5 border-t flex items-center justify-end gap-2 ${
            darkMode ? 'border-slate-800 bg-[#0A141D]/70' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <button
            type="button"
            disabled={analisando}
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition disabled:opacity-40 ${
              darkMode
                ? 'text-slate-300 hover:bg-slate-800'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={analisando || arquivosPdfs.length === 0}
            onClick={onAnalisar}
            className="px-5 py-2 rounded-xl font-extrabold text-xs inline-flex items-center gap-1.5 bg-[#00D296] text-[#062E2B] hover:bg-[#00ba84] shadow-sm transition disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{analisando ? 'Analisando...' : textoBotaoAnalisar}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Modal de confirmação segura para restauração de padrão (substitui window.confirm).
 */
export function ConfirmarRestauracaoModal({
  isOpen,
  darkMode,
  titulo = 'Restaurar padrão institucional?',
  descricao = 'Suas personalizações atuais de cores, cabeçalho e estrutura serão desativadas. Você poderá importar novos PDFs ou personalizar novamente depois.',
  textoConfirmar = 'Sim, restaurar padrão',
  carregando = false,
  onConfirm,
  onClose
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !carregando) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, carregando, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={() => !carregando && onClose()}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-4 ${
          darkMode
            ? 'bg-[#0F1C26] border-slate-700 text-slate-100'
            : 'bg-white border-slate-200 text-[#0A141D]'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold">{titulo}</h3>
            <p className={`text-xs mt-1 leading-relaxed ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {descricao}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={carregando}
            onClick={onClose}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition disabled:opacity-40 ${
              darkMode
                ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={carregando}
            onClick={onConfirm}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold transition disabled:opacity-50"
          >
            {carregando ? 'Restaurando...' : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
