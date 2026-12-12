import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FileUp,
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

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={() => !analisando && onClose()}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink shadow-xl overflow-hidden"
      >
        {/* Cabeçalho */}
        <div className="px-5 py-4 border-b border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center shrink-0">
              <FileUp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif text-base font-medium tracking-tight truncate">{titulo}</h3>
              <p className="text-xs text-vetaro-muted truncate">{subtitulo}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={analisando}
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-surface transition disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-vetaro-muted">
              O padrão atual será atualizado para revisão antes de salvar.
            </span>
            <span
              className={`px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-medium shrink-0 ${
                arquivosPdfs.length > 0
                  ? 'bg-vetaro-accent-soft text-vetaro-accent'
                  : 'bg-vetaro-subtle text-vetaro-muted border border-vetaro-border'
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
            className={`border border-dashed rounded-xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 ${
              analisando ? 'opacity-60 pointer-events-none' : ''
            } ${
              dragAtivo
                ? 'border-vetaro-accent bg-vetaro-accent-soft'
                : 'border-vetaro-border bg-vetaro-subtle hover:border-vetaro-accent hover:bg-vetaro-accent-soft/40'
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
            <div className="w-10 h-10 rounded-lg bg-vetaro-accent-soft text-vetaro-accent flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <p className="text-xs sm:text-sm font-semibold text-vetaro-ink">{textoDropzone}</p>
            <p className="text-[11px] max-w-md text-vetaro-muted">
              {descricaoDropzone}
            </p>
          </div>

          {arquivosPdfs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1 vetaro-scrollbar">
              {arquivosPdfs.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="px-3 py-2 rounded-lg border border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="font-medium truncate text-vetaro-ink">{file.name}</span>
                    {formatarTamanho && (
                      <span className="font-mono tabular-nums text-[10px] text-vetaro-muted shrink-0">
                        ({formatarTamanho(file.size)})
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={analisando}
                    onClick={() => onRemoverArquivo(idx)}
                    className="p-1 hover:text-rose-500 transition text-vetaro-muted shrink-0 disabled:opacity-40"
                    title="Remover arquivo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {analisando && (
            <div className="p-4 rounded-xl border border-vetaro-accent/35 bg-vetaro-accent-soft/50 text-center space-y-2">
              <div className="w-7 h-7 rounded-full border-2 border-vetaro-accent border-t-transparent animate-spin mx-auto" />
              <p className="text-xs font-medium text-vetaro-accent">
                {etapaAnalise || 'Processando documentos...'}
              </p>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="px-5 py-3.5 border-t border-vetaro-border bg-vetaro-subtle flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={analisando}
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-surface transition disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={analisando || arquivosPdfs.length === 0}
            onClick={onAnalisar}
            className="px-4 py-2 rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover transition disabled:opacity-40"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>{analisando ? 'Analisando...' : textoBotaoAnalisar}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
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

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={() => !carregando && onClose()}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink shadow-xl p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-serif text-base font-medium tracking-tight">{titulo}</h3>
            <p className="text-xs mt-1 leading-relaxed text-vetaro-muted">
              {descricao}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={carregando}
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium border border-vetaro-border text-vetaro-muted hover:text-vetaro-ink hover:bg-vetaro-subtle transition disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={carregando}
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition disabled:opacity-50"
          >
            {carregando ? 'Restaurando...' : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
