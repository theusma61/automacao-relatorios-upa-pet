import React, { useState, useEffect, useRef } from 'react';
import { Palette, Eye, RotateCcw, Check, FileUp } from 'lucide-react';
import { api } from '../../services/api';

const DEFAULT_LAYOUT = {
  font_family: 'Calibri, sans-serif',
  font_size_body: '11pt',
  font_size_titulo: '14pt',
  margin_top: '20mm',
  margin_bottom: '20mm',
  margin_left: '15mm',
  margin_right: '15mm',
  line_height: '1.4',
  paragraph_spacing: '8pt',
  cor_primaria: '#1B365D',
  cor_secundaria: '#4A777A',
  modo_template: 'padrao_upa',
  pdfs_referencia_qtd: 0
};

export default function LayoutEditorDrawer({
  darkMode,
  isOpen,
  onClose,
  layoutConfig,
  setLayoutConfig,
  userProfile,
  onToast
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [serverLayout, setServerLayout] = useState(DEFAULT_LAYOUT);
  const [saving, setSaving] = useState(false);
  const [cloningPdfs, setCloningPdfs] = useState(false);
  const [selectedPdfs, setSelectedPdfs] = useState([]);
  const pdfInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      api
        .getLayoutConfig()
        .then((res) => {
          if (res && res.layout) {
            setServerLayout({ ...DEFAULT_LAYOUT, ...res.layout });
          }
        })
        .catch(() => {});
    }
  }, [isOpen, advancedOpen]);

  if (!isOpen) return null;

  const handleImportPdfs = async (filesList) => {
    const files = Array.from(filesList || selectedPdfs).slice(0, 10);
    if (!files.length) {
      onToast('Selecione de 1 a 10 arquivos PDF de laudos anteriores.');
      return;
    }
    setCloningPdfs(true);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('pdfs', f));
      const res = await api.importarPadraoPdfs(fd);
      if (res && res.layout) {
        setServerLayout({ ...DEFAULT_LAYOUT, ...res.layout });
      }
      onToast(`Padrão visual e estilo de escrita extraídos de ${files.length} PDF(s) com sucesso!`);
      setSelectedPdfs([]);
    } catch (err) {
      onToast('Erro ao clonar PDFs: ' + err.message);
    } finally {
      setCloningPdfs(false);
    }
  };

  const normalizeUnit = (val, unit) => {
    const s = String(val ?? '').trim();
    if (!s) return undefined;
    return /^[0-9]+(\.[0-9]+)?$/.test(s) ? `${s}${unit}` : s;
  };

  const handleSaveServerLayout = async () => {
    setSaving(true);
    try {
      // Envia apenas os campos editáveis para o servidor mesclar com o template clonado sem sobrescrever com JSON antigo
      const payloadLimpo = {
        font_family: serverLayout.font_family,
        font_size_body: normalizeUnit(serverLayout.font_size_body, 'pt'),
        font_size_titulo: normalizeUnit(serverLayout.font_size_titulo, 'pt'),
        margin_top: normalizeUnit(serverLayout.margin_top, 'mm'),
        margin_bottom: normalizeUnit(serverLayout.margin_bottom, 'mm'),
        margin_left: normalizeUnit(serverLayout.margin_left, 'mm'),
        margin_right: normalizeUnit(serverLayout.margin_right, 'mm'),
        line_height: String(serverLayout.line_height || '1.4'),
        paragraph_spacing: normalizeUnit(serverLayout.paragraph_spacing, 'pt'),
        cor_primaria: serverLayout.cor_primaria,
        cor_secundaria: serverLayout.cor_secundaria
      };
      const res = await api.saveLayoutConfig(payloadLimpo);
      if (res && res.layout) {
        setServerLayout({ ...DEFAULT_LAYOUT, ...res.layout });
      }
      onToast('Tipografia e margens salvas com sucesso! Os próximos laudos já usarão estes valores.');
      setAdvancedOpen(false);
      onClose();
    } catch (err) {
      onToast('Erro ao salvar layout no servidor: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetServerLayout = async () => {
    try {
      const res = await api.resetLayoutConfig();
      if (res && res.layout) {
        setServerLayout({ ...DEFAULT_LAYOUT, ...res.layout });
      } else {
        setServerLayout(DEFAULT_LAYOUT);
      }
      onToast('Padrão Vetaro restaurado com sucesso!');
    } catch (_) {
      setServerLayout(DEFAULT_LAYOUT);
      onToast('Padrão Vetaro restaurado!');
    }
  };

  return (
    <div className="relative z-10 mb-5 p-4 rounded-xl border border-vetaro-accent/35 bg-vetaro-subtle text-vetaro-ink space-y-4">
      {/* Linha Rápida + Clonagem de 1 a 10 PDFs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="font-semibold text-vetaro-accent flex items-center gap-1.5">
            <Palette className="w-4 h-4" /> Modo atual:
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium font-mono tabular-nums ${
              serverLayout.modo_template === 'clonado_pdf'
                ? 'bg-vetaro-accent-soft text-vetaro-accent border border-vetaro-accent/25'
                : 'bg-vetaro-surface text-vetaro-muted border border-vetaro-border'
            }`}
          >
            {serverLayout.modo_template === 'clonado_pdf'
              ? `Padrão Clonado (${serverLayout.pdfs_referencia_qtd || 1} PDF)`
              : 'Padrão Vetaro'}
          </span>

          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files || []).slice(0, 10);
              setSelectedPdfs(list);
              if (list.length > 0) handleImportPdfs(list);
            }}
          />
          <button
            type="button"
            disabled={cloningPdfs}
            onClick={() => pdfInputRef.current && pdfInputRef.current.click()}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent text-white dark:text-[#05241D] flex items-center gap-1.5 hover:bg-vetaro-accent-hover transition disabled:opacity-50"
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>
              {cloningPdfs ? 'Extraindo Padrão (300 DPI)...' : 'Subir até 10 PDFs (Clonar Padrão)'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAdvancedOpen(!advancedOpen)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium border border-vetaro-border bg-vetaro-surface text-vetaro-ink hover:border-vetaro-accent transition"
          >
            {advancedOpen ? 'Ocultar Tipografia A4' : 'Tipografia & Preview A4'}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onToast('Preferências do Editor de Layout aplicadas!');
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover transition"
          >
            Fechar
          </button>
        </div>
      </div>

      {/* Painel Completo de Tipografia + Preview A4 */}
      {advancedOpen && (
        <div className="pt-4 border-t border-vetaro-border grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-medium mb-1 text-vetaro-muted">Fonte Oficial</label>
                <select
                  value={serverLayout.font_family}
                  onChange={(e) =>
                    setServerLayout({ ...serverLayout, font_family: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-medium focus:outline-none focus:border-vetaro-accent"
                >
                  <option value="Calibri, sans-serif">Calibri (Padrão)</option>
                  <option value="'Microsoft New Tai Lue', 'Segoe UI', Carlito, Calibri, sans-serif">
                    Microsoft New Tai Lue
                  </option>
                  <option value="Arial, sans-serif">Arial</option>
                  <option value="'Times New Roman', serif">Times New Roman</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1 text-vetaro-muted">Corpo (pt)</label>
                <select
                  value={serverLayout.font_size_body}
                  onChange={(e) =>
                    setServerLayout({ ...serverLayout, font_size_body: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-mono text-xs focus:outline-none focus:border-vetaro-accent"
                >
                  <option value="9pt">9pt</option>
                  <option value="9.5pt">9.5pt</option>
                  <option value="10pt">10pt</option>
                  <option value="10.5pt">10.5pt</option>
                  <option value="11pt">11pt (Padrão)</option>
                  <option value="11.5pt">11.5pt</option>
                  <option value="12pt">12pt</option>
                  <option value="13pt">13pt</option>
                  <option value="14pt">14pt</option>
                  <option value="15pt">15pt</option>
                  <option value="16pt">16pt</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1 text-vetaro-muted">Título (pt)</label>
                <select
                  value={serverLayout.font_size_titulo}
                  onChange={(e) =>
                    setServerLayout({ ...serverLayout, font_size_titulo: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-mono text-xs focus:outline-none focus:border-vetaro-accent"
                >
                  <option value="10.5pt">10.5pt</option>
                  <option value="11pt">11pt</option>
                  <option value="12pt">12pt</option>
                  <option value="13pt">13pt</option>
                  <option value="14pt">14pt (Padrão)</option>
                  <option value="15pt">15pt</option>
                  <option value="16pt">16pt</option>
                  <option value="18pt">18pt</option>
                  <option value="20pt">20pt</option>
                  <option value="22pt">22pt</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { key: 'margin_top', label: 'Margem Sup.' },
                { key: 'margin_bottom', label: 'Margem Inf.' },
                { key: 'margin_left', label: 'Margem Esq.' },
                { key: 'margin_right', label: 'Margem Dir.' }
              ].map((m) => (
                <div key={m.key}>
                  <label className="block font-medium mb-1 text-vetaro-muted">{m.label}</label>
                  <input
                    type="text"
                    value={serverLayout[m.key]}
                    onChange={(e) =>
                      setServerLayout({ ...serverLayout, [m.key]: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-mono text-xs focus:outline-none focus:border-vetaro-accent"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-medium mb-1 text-vetaro-muted">Espaço entre Categorias (Órgãos)</label>
                <select
                  value={serverLayout.paragraph_spacing}
                  onChange={(e) =>
                    setServerLayout({ ...serverLayout, paragraph_spacing: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-mono text-xs focus:outline-none focus:border-vetaro-accent"
                >
                  {['4pt', '6pt', '8pt', '10pt', '12pt', '14pt', '16pt', '18pt', '20pt'].map((sp) => (
                    <option key={sp} value={sp}>{sp}</option>
                  ))}
                  {serverLayout.paragraph_spacing && !['4pt', '6pt', '8pt', '10pt', '12pt', '14pt', '16pt', '18pt', '20pt'].includes(serverLayout.paragraph_spacing) && (
                    <option value={serverLayout.paragraph_spacing}>{serverLayout.paragraph_spacing}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1 text-vetaro-muted">Entrelinha</label>
                <select
                  value={serverLayout.line_height}
                  onChange={(e) =>
                    setServerLayout({ ...serverLayout, line_height: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-vetaro-border bg-vetaro-surface text-vetaro-ink font-mono text-xs focus:outline-none focus:border-vetaro-accent"
                >
                  {['1.15', '1.2', '1.25', '1.3', '1.35', '1.4', '1.5', '1.6'].map((lh) => (
                    <option key={lh} value={lh}>{lh}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={handleResetServerLayout}
                className="text-xs font-medium text-vetaro-muted hover:text-vetaro-accent flex items-center gap-1 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restaurar Padrão Vetaro
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveServerLayout}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-vetaro-accent text-white dark:text-[#05241D] hover:bg-vetaro-accent-hover flex items-center gap-1.5 transition disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Salvando...' : 'Salvar Tipografia no Servidor'}</span>
              </button>
            </div>
          </div>

          {/* Simulação A4 em Tempo Real */}
          <div className="lg:col-span-6">
            <div className="flex items-center justify-between mb-1.5 text-[11px]">
              <span className="font-medium flex items-center gap-1 text-vetaro-accent">
                <Eye className="w-3.5 h-3.5" /> Preview A4 em Tempo Real (Pág. 1)
              </span>
              <span className="text-vetaro-muted font-mono">{serverLayout.font_family.split(',')[0]}</span>
            </div>
            <div
              style={{ fontFamily: serverLayout.font_family }}
              className="bg-white text-slate-800 rounded-xl p-4 shadow-sm border border-vetaro-border text-[10px] space-y-2"
            >
              <div className="flex items-center justify-between border-b border-slate-300 pb-2">
                <span
                  style={{ color: serverLayout.cor_primaria }}
                  className="font-bold text-sm tracking-tight"
                >
                  {serverLayout.modo_template === 'clonado_pdf'
                    ? 'Template Clonado do Veterinário (Ativo)' : userProfile.clinicName || 'Vetaro'}
                </span>
                <div className="text-right text-[8px] text-slate-600">
                  <p>
                    <strong>Paciente:</strong> REBECA • <strong>Espécie:</strong> CANINA
                  </p>
                  <p>
                    <strong>Proprietário (a):</strong> LUZINETE • <strong>Raça:</strong> PINCHER
                  </p>
                </div>
              </div>
              <div className="text-center py-1">
                <p
                  style={{
                    color: serverLayout.cor_primaria,
                    fontSize: serverLayout.font_size_titulo,
                    textDecoration: serverLayout.modo_template === 'clonado_pdf' ? 'underline' : 'none'
                  }}
                  className="font-bold"
                >
                  {serverLayout.modo_template === 'clonado_pdf'
                    ? 'LAUDO ULTRASSONOGRÁFICO'
                    : 'RELATÓRIO DE ULTRASSONOGRAFIA ABDOMINAL'}
                </p>
              </div>
              <div
                style={{
                  fontSize: serverLayout.font_size_body,
                  lineHeight: serverLayout.line_height
                }}
                className="space-y-1 text-left"
              >
                <p>
                  <strong>Bexiga:</strong> Com repleção liquida adequada. Contornos internos regulares e paredes normoespessas (0,13 cm).
                </p>
                <p>
                  <strong>Rins:</strong> Simétricos (RE=3,28 cm/ RD=3,37 cm),
                </p>
                <p>
                  <strong>Rim esquerdo:</strong> Apresentando topografia, dimensões anatômicas normais com contorno regular, ecogenicidade mantida.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
