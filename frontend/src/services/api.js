async function requestJson(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    ...options
  });
  let data = {};
  try {
    data = await res.json();
  } catch (_) {}
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

async function requestBlob(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    ...options
  });
  if (!res.ok) {
    let msg = `Erro HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch (_) {}
    throw new Error(msg);
  }
  return await res.blob();
}

async function requestText(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    ...options
  });
  if (!res.ok) {
    let msg = `Erro HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch (_) {}
    throw new Error(msg);
  }
  return await res.text();
}

export const api = {
  // Autenticação e Sessão
  getAuthConfig: () => requestJson('/api/auth/config'),
  getMe: () => requestJson('/api/auth/me'),
  loginWithGoogle: (credential) =>
    requestJson('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential })
    }),
  logout: () =>
    requestJson('/api/auth/logout', {
      method: 'POST'
    }),

  // Tema Claro / Escuro sincronizado com PostgreSQL
  getTema: () => requestJson('/api/usuario/tema'),
  saveTema: (tema) =>
    requestJson('/api/usuario/tema', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tema })
    }),

  // Perfil Profissional Multi-Médico (CRMV, Clínica, Logo, Assinatura)
  updatePerfilProfissional: (formData) =>
    requestJson('/api/perfil/profissional', {
      method: 'POST',
      body: formData
    }),

  // Histórico Multi-Tenant (Exames de Ultrassom + Relatórios Cirúrgicos)
  getHistorico: ({
    limit = 10,
    offset = 0,
    page,
    q = '',
    tipo = '',
    especie = '',
    periodo = '',
    dataInicio = '',
    dataFim = '',
    clinicaId = '',
    entrega = '',
    statusPagamento = '',
    sort = '',
    tzOffset
  } = {}) => {
    const qs = new URLSearchParams();
    if (limit) qs.set('limit', String(limit));
    if (page !== undefined && page !== null && page !== '') {
      qs.set('page', String(page));
    } else if (offset) {
      qs.set('offset', String(offset));
    }
    if (q) qs.set('q', q);
    if (tipo) qs.set('tipo', tipo);
    if (especie) qs.set('especie', especie);
    if (periodo) qs.set('periodo', periodo);
    if (dataInicio) qs.set('dataInicio', dataInicio);
    if (dataFim) qs.set('dataFim', dataFim);
    if (clinicaId) qs.set('clinicaId', clinicaId);
    if (entrega) qs.set('entrega', entrega);
    if (statusPagamento) qs.set('statusPagamento', statusPagamento);
    if (sort) qs.set('sort', sort);
    if (tzOffset !== undefined && tzOffset !== null && tzOffset !== '') {
      qs.set('tzOffset', String(tzOffset));
    }
    const query = qs.toString();
    return requestJson(`/api/historico${query ? `?${query}` : ''}`);
  },
  getHistoricoPaciente: ({ nome = '', excluirId = '', limit = 5 } = {}) => {
    const qs = new URLSearchParams();
    if (nome) qs.set('nome', nome);
    if (excluirId) qs.set('excluirId', excluirId);
    if (limit) qs.set('limit', String(limit));
    return requestJson(`/api/pacientes/historico?${qs.toString()}`);
  },

  // Geradores com IA Gemini
  triarImagensUltrassom: (formData) =>
    requestJson('/api/ultrassom/triagem', {
      method: 'POST',
      body: formData
    }),
  gerarUltrassom: (formData) =>
    requestJson('/api/ultrassom', {
      method: 'POST',
      body: formData
    }),
  gerarCirurgia: (formData) =>
    requestJson('/api/cirurgia', {
      method: 'POST',
      body: formData
    }),

  // Biblioteca de Modelos Cirúrgicos
  getModelosCirurgicos: () => requestJson('/api/modelos-cirurgicos'),
  getModeloPorId: (id) =>
    requestJson(`/api/modelos-cirurgicos/${encodeURIComponent(id)}`),
  salvarModeloCirurgico: (payload) =>
    requestJson('/api/modelos-cirurgicos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  extrairModeloCirurgicoDeRelatorio: (formData) =>
    requestJson('/api/modelos-cirurgicos/extrair-de-relatorio', {
      method: 'POST',
      body: formData
    }),
  clonarModeloCirurgico: (id) =>
    requestJson(`/api/modelos-cirurgicos/${encodeURIComponent(id)}/clonar`, {
      method: 'POST'
    }),
  excluirModeloCirurgico: (id) =>
    requestJson(`/api/modelos-cirurgicos/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  // Editor de Layout Tipográfico & Clonagem de 1 a 10 PDFs
  getLayoutConfig: () => requestJson('/api/layout-config'),
  saveLayoutConfig: (payload) =>
    requestJson('/api/layout-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  importarPadraoPdfs: (formData) =>
    requestJson('/api/layout-config/importar-pdfs', {
      method: 'POST',
      body: formData
    }),
  resetLayoutConfig: () =>
    requestJson('/api/layout-config/reset', {
      method: 'POST'
    }),

  // Painel Administrativo RBAC
  getAdminUsuarios: () => requestJson('/api/admin/usuarios'),
  updateAdminUserRole: (email, role) =>
    requestJson('/api/admin/usuarios/role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role })
    }),
  getAdminIaConfig: () => requestJson('/api/admin/ia-config'),
  updateAdminIaConfig: (usarHydrogenPago) =>
    requestJson('/api/admin/ia-config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usarHydrogenPago: Boolean(usarHydrogenPago) })
    }),
  // Modo Simulação Local (0 tokens — só ativo em localhost + ALLOW_LOCAL_AI_MOCK=true)
  getDevIaMock: () => requestJson('/api/dev/ia-mock'),
  setDevIaMock: (usarMockLocal) =>
    requestJson('/api/dev/ia-mock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usarMockLocal: Boolean(usarMockLocal) })
    }),
  updateAdminUserPlano: (email, plano) =>
    requestJson('/api/admin/usuarios/plano', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, plano })
    }),

  // Controle de Gastos, Cotas e Assinatura
  getUsoAssinatura: () => requestJson('/api/assinatura/uso'),
  getStatusCota: () => requestJson('/api/assinatura/status-cota'),
  trocarPlanoAssinatura: (plano, ciclo = 'mensal') =>
    requestJson('/api/assinatura/trocar-plano', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plano, ciclo })
    }),
  getStripeConfig: () => requestJson('/api/stripe/config'),
  criarCheckoutStripe: (plano, ciclo = 'mensal') =>
    requestJson('/api/stripe/checkout-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plano, ciclo })
    }),
  abrirPortalStripe: () =>
    requestJson('/api/stripe/portal-session', {
      method: 'POST'
    }),
  confirmarSessaoStripe: (sessionId) =>
    requestJson('/api/stripe/confirm-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId })
    }),

  // Personalização e Aprendizado de Padrão de Laudo por IA (Multimodal)
  aprenderPadraoLaudo: (formData) =>
    requestJson('/api/laudos/aprender-padrao', {
      method: 'POST',
      body: formData
    }),
  getPerfilLaudo: () => requestJson('/api/laudos/meu-perfil'),
  salvarPerfilLaudo: (payload) =>
    requestJson('/api/laudos/meu-perfil', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  resetPerfilLaudo: () =>
    requestJson('/api/laudos/meu-perfil', {
      method: 'DELETE'
    }),

  // Dicionário de Frases / Templates por Órgão (Vetaro Studio + Meus Padrões)
  listarTemplatesFrases: (orgao = '') =>
    requestJson(`/api/laudos/templates${orgao ? `?orgao=${encodeURIComponent(orgao)}` : ''}`),
  criarTemplateFrase: (payload) =>
    requestJson('/api/laudos/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  criarTemplatesFrasesLote: (templates) =>
    requestJson('/api/laudos/templates/lote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ templates })
    }),
  atualizarTemplateFrase: (id, payload) =>
    requestJson(`/api/laudos/templates/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  excluirTemplateFrase: (id) =>
    requestJson(`/api/laudos/templates/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),
  definirPadraoIaTemplateFrase: (id, padraoIa = true) =>
    requestJson(`/api/laudos/templates/${encodeURIComponent(id)}/padrao-ia`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ padraoIa: Boolean(padraoIa) })
    }),
  registrarUsoTemplateFrase: (id) =>
    requestJson(`/api/laudos/templates/${encodeURIComponent(id)}/uso`, {
      method: 'POST'
    }),
  listarLaudosParaImportarTemplates: (busca = '') =>
    requestJson(`/api/laudos/templates/laudos-disponiveis${busca ? `?busca=${encodeURIComponent(busca)}` : ''}`),
  extrairTemplatesDeHistorico: (exameIds) =>
    requestJson('/api/laudos/templates/extrair-historico', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exameIds })
    }),
  extrairTemplatesDePdfs: (formData) =>
    requestJson('/api/laudos/templates/extrair-pdfs', {
      method: 'POST',
      body: formData
    }),

  // Aprendizado Contínuo pelo Diff de Edições (laudoOriginalIA × laudo final)
  getAprendizadoLaudo: (incluirIgnoradas = true) =>
    requestJson(`/api/laudos/aprendizado?incluirIgnoradas=${incluirIgnoradas ? '1' : '0'}`),
  reanalisarAprendizadoLaudo: () =>
    requestJson('/api/laudos/aprendizado/reanalisar', {
      method: 'POST'
    }),
  atualizarPreferenciaAprendida: (id, payload) =>
    requestJson(`/api/laudos/aprendizado/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  excluirPreferenciaAprendida: (id) =>
    requestJson(`/api/laudos/aprendizado/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  // Personalização e Aprendizado de Padrão de Relatório Cirúrgico por IA (Multimodal)
  aprenderPadraoCirurgia: (formData) =>
    requestJson('/api/cirurgia/aprender-padrao', {
      method: 'POST',
      body: formData
    }),
  getPerfilCirurgico: () => requestJson('/api/cirurgia/meu-perfil'),
  salvarPerfilCirurgico: (payload) =>
    requestJson('/api/cirurgia/meu-perfil', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  resetPerfilCirurgico: () =>
    requestJson('/api/cirurgia/meu-perfil', {
      method: 'DELETE'
    }),

  // Recompilação e Edição em Tempo Real de Laudos e Cirurgias
  getExameDados: (jobId) =>
    requestJson(`/api/ultrassom/${encodeURIComponent(jobId)}/dados`),
  getCirurgiaDados: (jobId) =>
    requestJson(`/api/cirurgia/${encodeURIComponent(jobId)}/dados`),
  recompilarUltrassom: (payload, { signal } = {}) =>
    requestJson('/api/ultrassom/recompilar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),
  recompilarCirurgia: (payload, { signal } = {}) =>
    requestJson('/api/cirurgia/recompilar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),

  // Pré-visualização HTML A4 em tempo real (zero Puppeteer / zero DOCX — ideal para VPS 4 GB)
  previewUltrassomHtml: (payload, { signal } = {}) =>
    requestText('/api/ultrassom/preview-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),
  previewCirurgiaHtml: (payload, { signal } = {}) =>
    requestText('/api/cirurgia/preview-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),
  previewPadraoLaudoHtml: (payload, { signal } = {}) =>
    requestText('/api/laudos/preview-padrao-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),
  previewPadraoCirurgiaHtml: (payload, { signal } = {}) =>
    requestText('/api/cirurgia/preview-padrao-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),

  // Pré-visualização ao vivo em PDF real dos padrões (sem salvar no banco)
  previewPadraoCirurgia: (payload, { signal } = {}) =>
    requestBlob('/api/cirurgia/preview-padrao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),
  previewPadraoLaudo: (payload, { signal } = {}) =>
    requestBlob('/api/laudos/preview-padrao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal
    }),

  // Fase 1 — Entrega Inteligente (Link público, QR Code, Resumo ao Tutor e WhatsApp)
  obterLinkCompartilhamento: (tipo, id) =>
    requestJson(`/api/compartilhamento/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/link`, {
      method: 'POST'
    }),
  alterarStatusLink: (tipo, id, linkAtivo) =>
    requestJson(`/api/compartilhamento/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ linkAtivo: Boolean(linkAtivo) })
    }),
  gerarResumoTutor: (tipo, id, forcarRegeneracao = false) =>
    requestJson(`/api/compartilhamento/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/resumo-tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forcarRegeneracao: Boolean(forcarRegeneracao) })
    }),
  salvarResumoTutor: (tipo, id, resumoTutor) =>
    requestJson(`/api/compartilhamento/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/resumo-tutor`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resumoTutor })
    }),
  registrarEnvioCompartilhamento: (tipo, id) =>
    requestJson(`/api/compartilhamento/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/registrar-envio`, {
      method: 'POST'
    }),
  getPreferenciaQrCodeRodape: () =>
    requestJson('/api/preferencias/qrcode-rodape'),
  salvarPreferenciaQrCodeRodape: (exibirQrCodeRodape) =>
    requestJson('/api/preferencias/qrcode-rodape', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ exibirQrCodeRodape: Boolean(exibirQrCodeRodape) })
    }),

  // Fase 2 — Modo Volante (Clínicas Parceiras e Controle Financeiro)
  listarClinicasParceiras: (incluirInativas = false) =>
    requestJson(`/api/clinicas-parceiras${incluirInativas ? '?incluirInativas=1' : ''}`),
  criarClinicaParceira: (formData) =>
    requestJson('/api/clinicas-parceiras', {
      method: 'POST',
      body: formData
    }),
  atualizarClinicaParceira: (id, formData) =>
    requestJson(`/api/clinicas-parceiras/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: formData
    }),
  desativarClinicaParceira: (id) =>
    requestJson(`/api/clinicas-parceiras/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),
  getResumoFinanceiro: (mes = '') =>
    requestJson(`/api/financeiro/resumo${mes ? `?mes=${encodeURIComponent(mes)}` : ''}`),
  getLancamentosFinanceiros: ({ mes = '', clinicaId = '', statusPagamento = '', tipo = '' } = {}) => {
    const qs = new URLSearchParams();
    if (mes) qs.set('mes', mes);
    if (clinicaId) qs.set('clinicaId', clinicaId);
    if (statusPagamento) qs.set('statusPagamento', statusPagamento);
    if (tipo) qs.set('tipo', tipo);
    const q = qs.toString();
    return requestJson(`/api/financeiro/lancamentos${q ? `?${q}` : ''}`);
  },
  atualizarLancamentoFinanceiro: (tipo, id, payload) =>
    requestJson(`/api/financeiro/lancamentos/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  quitarPendentesClinica: (clinicaId, payload = {}) =>
    requestJson(`/api/financeiro/clinicas/${encodeURIComponent(clinicaId)}/quitar-pendentes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }),
  getUrlExtratoPdfClinica: (clinicaId, mes = '') =>
    `/api/financeiro/clinicas/${encodeURIComponent(clinicaId)}/extrato.pdf${mes ? `?mes=${encodeURIComponent(mes)}` : ''}`,
  getUrlExportarCsvFinanceiro: ({ mes = '', clinicaId = '', statusPagamento = '' } = {}) => {
    const qs = new URLSearchParams();
    if (mes) qs.set('mes', mes);
    if (clinicaId) qs.set('clinicaId', clinicaId);
    if (statusPagamento) qs.set('statusPagamento', statusPagamento);
    const q = qs.toString();
    return `/api/financeiro/exportar.csv${q ? `?${q}` : ''}`;
  }
};
