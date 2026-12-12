import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Upload,
  Trash2,
  Save,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { api } from '../../services/api';

export default function ClinicaParceiraModal({
  isOpen,
  onClose,
  clinica = null,
  onSaved,
  onToast
}) {
  const isEditing = Boolean(clinica?.id);
  const logoInputRef = useRef(null);
  const dialogRef = useRef(null);

  const [nome, setNome] = useState('');
  const [nomeContato, setNomeContato] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [cidade, setCidade] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [valorPadraoUltrassom, setValorPadraoUltrassom] = useState('');
  const [valorPadraoCirurgia, setValorPadraoCirurgia] = useState('');
  const [percentualRepasse, setPercentualRepasse] = useState('');
  const [diaFechamento, setDiaFechamento] = useState('');
  const [rodapeContato, setRodapeContato] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [usarIdentidadePropria, setUsarIdentidadePropria] = useState(false);

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [removerLogo, setRemoverLogo] = useState(false);

  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState('');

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

  useEffect(() => {
    if (!isOpen) return;
    setErro('');
    setLogoFile(null);
    setRemoverLogo(false);
    if (clinica) {
      setNome(clinica.nome || '');
      setNomeContato(clinica.nomeContato || '');
      setWhatsapp(clinica.whatsapp || '');
      setEmail(clinica.email || '');
      setCidade(clinica.cidade || '');
      setCnpj(clinica.cnpj || '');
      setValorPadraoUltrassom(clinica.valorPadraoUltrassom ? String(clinica.valorPadraoUltrassom) : '');
      setValorPadraoCirurgia(clinica.valorPadraoCirurgia ? String(clinica.valorPadraoCirurgia) : '');
      setPercentualRepasse(clinica.percentualRepasse ? String(clinica.percentualRepasse) : '');
      setDiaFechamento(clinica.diaFechamento ? String(clinica.diaFechamento) : '');
      setRodapeContato(clinica.rodapeContato || '');
      setObservacoes(clinica.observacoes || '');
      setUsarIdentidadePropria(Boolean(clinica.usarIdentidadePropria));
      setLogoPreview(clinica.logoUrl || '');
    } else {
      setNome('');
      setNomeContato('');
      setWhatsapp('');
      setEmail('');
      setCidade('');
      setCnpj('');
      setValorPadraoUltrassom('');
      setValorPadraoCirurgia('');
      setPercentualRepasse('');
      setDiaFechamento('');
      setRodapeContato('');
      setObservacoes('');
      setUsarIdentidadePropria(false);
      setLogoPreview('');
    }
  }, [isOpen, clinica]);

  const handleSelectLogo = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoFile(file);
    setRemoverLogo(false);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoPreview('');
    setRemoverLogo(true);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!nome.trim()) {
      setErro('Informe o nome da clínica parceira.');
      return;
    }

    setSaving(true);
    setErro('');
    try {
      const fd = new FormData();
      fd.append('nome', nome.trim());
      fd.append('nomeContato', nomeContato.trim());
      fd.append('whatsapp', whatsapp.trim());
      fd.append('email', email.trim());
      fd.append('cidade', cidade.trim());
      fd.append('cnpj', cnpj.trim());
      fd.append('valorPadraoUltrassom', valorPadraoUltrassom || '0');
      fd.append('valorPadraoCirurgia', valorPadraoCirurgia || '0');
      fd.append('percentualRepasse', percentualRepasse || '0');
      fd.append('diaFechamento', diaFechamento || '');
      fd.append('rodapeContato', rodapeContato.trim());
      fd.append('observacoes', observacoes.trim());
      fd.append('usarIdentidadePropria', String(Boolean(usarIdentidadePropria)));
      if (logoFile) fd.append('logo', logoFile);
      if (removerLogo) fd.append('removerLogo', 'true');

      const res = isEditing
        ? await api.atualizarClinicaParceira(clinica.id, fd)
        : await api.criarClinicaParceira(fd);

      if (onToast) {
        onToast(
          isEditing
            ? `Clínica "${res.clinica?.nome || nome}" atualizada.`
            : `Clínica "${res.clinica?.nome || nome}" cadastrada.`
        );
      }
      if (onSaved) onSaved(res.clinica);
      onClose();
    } catch (err) {
      setErro(err?.message || 'Erro ao salvar clínica parceira.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 rounded-lg text-sm bg-vetaro-bg border border-vetaro-border text-vetaro-ink placeholder:text-vetaro-muted/70 outline-none focus:border-vetaro-accent transition-colors';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="clinica-modal-title"
      {...{ closedby: 'any' }}
      className="vetaro-dialog w-[calc(100%-1.5rem)] max-w-2xl rounded-xl border border-vetaro-border bg-vetaro-surface text-vetaro-ink p-0 shadow-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-vetaro-border bg-vetaro-subtle flex items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent">
            Modo Volante · Cadastro
          </p>
          <h1 id="clinica-modal-title" className="font-serif text-xl font-normal text-vetaro-ink mt-0.5">
            {isEditing ? 'Editar clínica parceira' : 'Nova clínica parceira'}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar modal"
          className="p-2 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-muted hover:text-vetaro-ink transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto vetaro-scrollbar">
          {erro && (
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                Nome da clínica *
              </label>
              <input
                type="text"
                required
                autoFocus
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Hospital Veterinário Pet Vida"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                WhatsApp da clínica / recepção
              </label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ex: (31) 99999-8888"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                Pessoa de contato
              </label>
              <input
                type="text"
                value={nomeContato}
                onChange={(e) => setNomeContato(e.target.value)}
                placeholder="Ex: Dra. Juliana / Financeiro"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                Cidade
              </label>
              <input
                type="text"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                placeholder="Ex: Belo Horizonte - MG"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-vetaro-muted mb-1.5">
                CNPJ (opcional)
              </label>
              <input
                type="text"
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>

          {/* Regras financeiras padrão */}
          <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-vetaro-accent font-medium">
              Regras financeiras padrão
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1">
                  Ultrassom (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valorPadraoUltrassom}
                  onChange={(e) => setValorPadraoUltrassom(e.target.value)}
                  placeholder="180,00"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1">
                  Cirurgia (R$)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={valorPadraoCirurgia}
                  onChange={(e) => setValorPadraoCirurgia(e.target.value)}
                  placeholder="450,00"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1">
                  Repasse (%)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={percentualRepasse}
                  onChange={(e) => setPercentualRepasse(e.target.value)}
                  placeholder="20"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-vetaro-muted mb-1">
                  Dia fechamento
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={diaFechamento}
                  onChange={(e) => setDiaFechamento(e.target.value)}
                  placeholder="5"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
            <p className="text-xs text-vetaro-muted">
              O percentual de repasse é aplicado automaticamente quando o tutor paga direto a você.
            </p>
          </div>

          {/* Identidade visual opcional */}
          <div className="rounded-lg border border-vetaro-border bg-vetaro-subtle p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-vetaro-ink">
                  Logo da clínica no cabeçalho do laudo
                </p>
                <p className="text-xs text-vetaro-muted mt-0.5">
                  Ative para emitir os PDFs desta clínica com o logotipo dela.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-vetaro-ink">
                <input
                  type="checkbox"
                  checked={usarIdentidadePropria}
                  onChange={(e) => setUsarIdentidadePropria(e.target.checked)}
                  className="w-4 h-4 rounded"
                />
                <span>Usar logo própria</span>
              </label>
            </div>

            {usarIdentidadePropria && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {logoPreview ? (
                  <div className="p-2 rounded-lg bg-white border border-vetaro-border">
                    <img
                      src={logoPreview}
                      alt="Logo da clínica"
                      className="h-11 max-w-[160px] object-contain"
                    />
                  </div>
                ) : null}
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleSelectLogo}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="px-3 py-2 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-bg text-vetaro-ink inline-flex items-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-vetaro-accent" />
                  <span>{logoPreview ? 'Trocar logo' : 'Enviar logo'}</span>
                </button>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    className="px-2.5 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-vetaro-border bg-vetaro-subtle flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-medium border border-vetaro-border bg-vetaro-surface hover:bg-vetaro-bg text-vetaro-ink transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-vetaro-accent hover:bg-vetaro-accent-hover text-[var(--vetaro-accent-contrast)] transition-colors inline-flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>
              {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar clínica'}
            </span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
