const fs = require('fs');
const path = require('path');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { obterTextoModelosParaPrompt, inferirModeloPorTexto } = require('../services/gerenciador_modelos');
const { isAmbienteLocalSeguro } = require('./analisador_ia');
const { extrairConteudoPages } = require('../documents/leitor_pages');
const { extrairTextoDocx } = require('../documents/leitor_docx');

function formatarDataHoje() {
  const d = new Date();
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const ano = d.getFullYear();
  return `${dia}/${mes}/${ano}`;
}

function obterMimeTypeAudio(caminhoArquivo) {
  const ext = path.extname(caminhoArquivo).toLowerCase();
  switch (ext) {
    case '.m4a':
      return 'audio/mp4';
    case '.mp3':
      return 'audio/mp3';
    case '.wav':
      return 'audio/wav';
    case '.ogg':
    case '.opus':
      return 'audio/ogg';
    default:
      return 'audio/mp4';
  }
}

function obterMimeTypeImagem(caminhoArquivo) {
  const ext = path.extname(caminhoArquivo).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

async function analisarCirurgiaComIA(arquivos, apiKey, opcoes = {}) {
  if (opcoes?.usarMockLocal === true && isAmbienteLocalSeguro(opcoes.req || null)) {
    console.log('🧪 [MODO LOCAL - 0 TOKENS] Gerando relatório cirúrgico simulado sem chamar API Gemini.');
    const dataHojeMock = formatarDataHoje();
    const textoBase = String(opcoes.textoDigitado || '').trim();
    const modeloInferido = textoBase ? await inferirModeloPorTexto(textoBase, opcoes.usuario?.id || null).catch(() => null) : null;
    return {
      paciente: {
        nome: 'Mel (Teste Local)',
        especie: 'Canina',
        raca: 'SRD',
        sexo: 'Fêmea',
        idade: '4 anos',
        peso: '12 kg',
        tutor: 'Tutor Simulado',
        data: dataHojeMock
      },
      cirurgia: {
        procedimento: modeloInferido?.procedimento || 'Ovariossalpingohisterectomia (OSH) Eletiva — Simulação Local',
        diagnosticoPreCirurgico: modeloInferido?.diagnosticoPreCirurgico || 'Indicação cirúrgica eletiva (teste local sem gasto de tokens).',
        descricaoProcedimento:
          textoBase ||
          modeloInferido?.descricaoProcedimento ||
          'Paciente posicionada em decúbito dorsal após preparo anestésico e antissepsia cirúrgica rigorosa em três ciclos com clorexidina degermante e alcoólica. Realizada abordagem cirúrgica conforme técnica padrão, hemostasia revisada sem intercorrências e síntese anatômica por planos.',
        evolucaoConsideracoes:
          modeloInferido?.evolucaoConsideracoes ||
          '[MODO SIMULAÇÃO LOCAL — 0 TOKENS] Recuperação anestésica estável, sem intercorrências transoperatórias.'
      },
      modeloUtilizado: modeloInferido?.nome || 'Simulação Local (0 tokens)',
      tokens: {
        modelo: 'mock-local',
        totalTokens: 0,
        custoEstimadoUsd: 0
      }
    };
  }
  const genAI = new GoogleGenerativeAI(apiKey);
  const usuario = opcoes.usuario || null;
  const modelosBiblioteca = await obterTextoModelosParaPrompt(usuario?.id || null);
  const dataHoje = formatarDataHoje();

  const perfilCirurgico = (opcoes.perfilCirurgico && opcoes.perfilCirurgico.ativo !== false) ? opcoes.perfilCirurgico : null;
  const nomeClinica = perfilCirurgico?.clinicaDetectada || usuario?.nomeClinica || 'Vetaro';
  const nomeMedEfetivo = perfilCirurgico?.nomeDetectado || usuario?.nome || 'Dra. Camila Bastos';
  const crmvMedEfetivo = perfilCirurgico?.crmvDetectado || usuario?.crmv || 'CRMV/MG: 22904';
  const identificacaoMedico = `${nomeMedEfetivo}${crmvMedEfetivo ? ' - ' + crmvMedEfetivo : ''}`;

  let blocoEstiloCirurgicoPersonalizado = '';
  if (perfilCirurgico) {
    const er = perfilCirurgico.estiloRedacao || {};
    const vocab = perfilCirurgico.vocabularioPreferido && Object.keys(perfilCirurgico.vocabularioPreferido).length > 0
      ? JSON.stringify(perfilCirurgico.vocabularioPreferido)
      : '';
    blocoEstiloCirurgicoPersonalizado = `
### PADRÃO PERSONALIZADO DO CIRURGIÃO (PRIORIDADE MÁXIMA DE ESTILO):
- Pessoa verbal preferida: ${er.pessoaVerbal || 'impessoal / 3ª pessoa'}
- Detalhamento de fios e planos: ${er.detalhamentoFios || 'detalhado por planos anatômicos'}
${er.frasePadraoAntissepsia ? `- Frase/padrão preferido de preparo e antissepsia: "${er.frasePadraoAntissepsia}"` : ''}
${er.frasePadraoEvolucao ? `- Frase/padrão preferido de evolução/considerações finais: "${er.frasePadraoEvolucao}"` : ''}
${perfilCirurgico.observacoesEstilo ? `- Diretrizes gerais de redação deste profissional: ${perfilCirurgico.observacoesEstilo}` : ''}
${vocab ? `- Vocabulário preferido: ${vocab}` : ''}
Siga fielmente o estilo de redação acima mantendo a precisão técnica do caso.
`;
  }

  const promptInstrucoes = `
Você é o assistente cirúrgico veterinário sênior oficial de ${nomeClinica} (${identificacaoMedico}).
Sua missão é ouvir o áudio gravado pelo cirurgião veterinário (ou ler os arquivos de texto e fotos anexas) e redigir o RELATÓRIO CIRÚRGICO oficial da clínica, seguindo rigorosamente o padrão institucional já estabelecido.

${modelosBiblioteca}
${blocoEstiloCirurgicoPersonalizado}

REGRAS DE FORMATAÇÃO E ESTILO (CRÍTICAS):
1. **Padrão Institucional**:
   - Utilize a terminologia médica cirúrgica formal dos modelos fornecidos.
   - A antissepsia deve sempre citar clorexidina degermante seguida de alcoólica em no mínimo 3 ciclos.
   - A monitorização é sempre contínua sob anestesia geral.
   - A síntese por planos deve especificar detalhadamente os fios e padrões (ex: peritônio e musculatura com nylon em padrão reverdin; subcutâneo com proliglecaprone ou poliglactina em padrão intradérmico; pele com nylon em padrão sultan ou simples).
2. **Uso dos Modelos da Biblioteca**:
   - Se o procedimento realizado corresponder a um dos modelos cadastrados, **COPIE O TEXTO EXATO** dos campos diagnosticoPreCirurgico, descricaoProcedimento e evolucaoConsideracoes daquele modelo — o texto do modelo é a fonte primária. Adapte SOMENTE: (a) dados específicos do paciente (nome, tutor, idade, peso, data, espécie), e (b) achados citados pelo veterinário que se divergem do modelo (fios diferentes, complicações, lavagem, hemostasia). NÃO reescreva do zero: mantenha a estrutura, os parágrafos e o vocabulário cirúrgico do modelo.
   - Se for uma cirurgia diferente dos modelos cadastrados, formule o relatório mantendo o mesmo altíssimo rigor técnico, formalidade cirúrgica e clareza.
   - Identifique o modelo correspondente e reporte o nome exato no campo "modelo".
3. **Extração de Dados do Paciente**:
   - Identifique nome, espécie (Canina/Felina), sexo (Macho/Fêmea), idade, peso e tutor. Se o veterinário não citar algum campo (ex: peso ou tutor), coloque "Não informado".
   - Data do procedimento: se o cirurgião falar ou escrever a data, use-a; se não falar, use a data de hoje: "${dataHoje}".
4. **Suporte a Arquivos de Texto com Ficha Cirúrgica**:
   Quando o cirurgião fornecer um arquivo de texto (.txt) contendo o formulário:
   ----------------------------------------------------
   INFORMAÇÕES GERAIS DO ANIMAL/TUTOR: [dados do paciente e tutor]
   DATA: [data da cirurgia]
   PROCEDIMENTO: [nome do procedimento]
   DIAGNÓSTICO: [diagnóstico ou suspeita]
   DESCRIÇÃO DO PROCEDIMENTO CIRÚRGICO: [descrição e achados]
   CONSIDERAÇÕES: [evolução e pós-operatório]
   ----------------------------------------------------
   - Extraia de "INFORMAÇÕES GERAIS DO ANIMAL/TUTOR" todos os dados do paciente: Nome, Espécie, Sexo, Idade, Peso e Tutor.
   - Utilize a "DATA" informada (ou data de hoje caso vazia).
   - Analise o "PROCEDIMENTO" e encontre o modelo correspondente na biblioteca (ex: Ovariohisterectomia terapêutica / piometra, OSH eletiva, Celiotomia exploratória, Orquiectomia aberta, etc.).
   - Preencha o "DIAGNÓSTICO PRÉ-CIRÚRGICO" com o diagnóstico informado.
   - Na "DESCRIÇÃO DO PROCEDIMENTO CIRÚRGICO": mescle as informações e achados fornecidos pelo veterinário com o padrão institucional do modelo correspondente (antissepsia 3 ciclos com clorexidina degermante e alcoólica, posicionamento em decúbito dorsal, monitorização contínua, ligaduras transfixantes e fechamento por planos em reverdin, intradérmico e sultan). Caso o veterinário tenha citado fios ou técnicas específicas, priorize o que ele descreveu.
   - Preencha "EVOLUÇÃO E CONSIDERAÇÕES" com o campo informado (ou padrão de recuperação anestésica estável sem intercorrências).
5. **Retorno Obrigatório em JSON**:
   Retorne APENAS um bloco JSON válido (sem comentários adicionais), no seguinte formato exato:
\`\`\`json
{
  "paciente": {
    "nome": "Nome do Paciente",
    "tutor": "Nome do Tutor",
    "especie": "Canina ou Felina",
    "sexo": "Fêmea ou Macho",
    "idade": "X anos",
    "peso": "X,XXX kg",
    "data": "DD/MM/AAAA"
  },
  "cirurgia": {
    "procedimento": "Nome formal do procedimento (ex: Ovariohisterectomia terapêutica.)",
    "diagnosticoPreCirurgico": "Diagnóstico ou suspeita que indicou a cirurgia",
    "descricaoProcedimento": "Texto completo da descrição cirúrgica, separado em parágrafos coerentes (utilizando dupla quebra de linha \\n\\n entre os parágrafos). Inclui antissepsia, abordagem anatômica, hemostasia, ligaduras, achados e síntese por planos.",
    "evolucaoConsideracoes": "Texto descrevendo a recuperação anestésica imediata, parâmetros e intercorrências ou ausência delas."
  }
}
\`\`\`
`;

  const partes = [{ text: promptInstrucoes }];

  if (opcoes.textoDigitado && typeof opcoes.textoDigitado === 'string' && opcoes.textoDigitado.trim()) {
    partes.push({
      text: `[INFORMAÇÕES E ANOTAÇÕES CIRÚRGICAS DIGITADAS DIRETAMENTE PELO MÉDICO VETERINÁRIO]:\n"""\n${opcoes.textoDigitado.trim()}\n"""`
    });
  }

  for (const arq of arquivos) {
    const ext = path.extname(arq).toLowerCase();
    if (/\.(m4a|mp3|wav|ogg|opus)$/i.test(ext)) {
      const buffer = fs.readFileSync(arq);
      partes.push({
        inlineData: {
          mimeType: obterMimeTypeAudio(arq),
          data: buffer.toString('base64')
        }
      });
      partes.push({ text: `[Arquivo de áudio da cirurgia fornecido: ${path.basename(arq)}]` });
    } else if (/\.(jpe?g|png|webp)$/i.test(ext) && !arq.includes('logo_') && !arq.includes('assinatura_')) {
      const buffer = fs.readFileSync(arq);
      partes.push({
        inlineData: {
          mimeType: obterMimeTypeImagem(arq),
          data: buffer.toString('base64')
        }
      });
      partes.push({ text: `[Foto do procedimento/peça cirúrgica fornecida: ${path.basename(arq)}]` });
    } else if (/\.(txt|json)$/i.test(ext)) {
      const conteudo = fs.readFileSync(arq, 'utf8');
      partes.push({ text: `[Arquivo de texto com dados da cirurgia (${path.basename(arq)})]:\n${conteudo}` });
    } else if (ext === '.pages') {
      try {
        const conteudoPages = await extrairConteudoPages(arq);
        if (conteudoPages.tipo === 'pdf') {
          partes.push({
            inlineData: {
              mimeType: 'application/pdf',
              data: conteudoPages.buffer.toString('base64')
            }
          });
          partes.push({ text: `[Documento Apple Pages (${path.basename(arq)}) fornecido com layout PDF original]` });
        } else if (conteudoPages.tipo === 'imagem') {
          partes.push({
            inlineData: {
              mimeType: 'image/jpeg',
              data: conteudoPages.buffer.toString('base64')
            }
          });
          partes.push({ text: `[Documento Apple Pages (${path.basename(arq)}) fornecido como imagem]` });
        } else if (conteudoPages.tipo === 'texto') {
          partes.push({ text: `[Texto extraído do documento Apple Pages (${path.basename(arq)})]:\n${conteudoPages.texto}` });
        }
      } catch (errPages) {
        console.warn(`Aviso ao ler arquivo .pages (${path.basename(arq)}):`, errPages.message);
      }
    } else if (ext === '.docx' && !path.basename(arq).startsWith('Relatorio_Cirurgico_') && !path.basename(arq).startsWith('Laudo_') && !path.basename(arq).startsWith('~$')) {
      try {
        const textoDocx = await extrairTextoDocx(arq);
        partes.push({ text: `[Documento Word DOCX com dados da cirurgia (${path.basename(arq)})]:\n${textoDocx}` });
      } catch (errDocx) {
        console.warn(`Aviso ao ler arquivo .docx (${path.basename(arq)}):`, errDocx.message);
      }
    } else if (ext === '.pdf' && !path.basename(arq).startsWith('Relatorio_Cirurgico_')) {
      const pdfBuffer = fs.readFileSync(arq);
      partes.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: pdfBuffer.toString('base64')
        }
      });
      partes.push({ text: `[Documento PDF anexo com informações da cirurgia: ${path.basename(arq)}]` });
    }
  }

  const modelosIA = [
    'gemini-flash-lite-latest',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
    'gemini-3.5-flash',
    'gemini-3.8-flash'
  ];

  let ultimoErro = null;
  const paidApiKey = opcoes.paidApiKey || process.env.GEMINI_API_KEY_PAID || process.env.GEMINI_PAID_API_KEY;

  for (const modeloNome of modelosIA) {
    try {
      console.log(`Tentando análise cirúrgica com o modelo ${modeloNome}...`);
      const model = genAI.getGenerativeModel({ model: modeloNome });
      const resultado = await model.generateContent(partes);
      const texto = resultado.response.text();

      const jsonMatch = texto.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (err) {
      console.warn(`Aviso: Falha com ${modeloNome} (chave free): ${err.message}${err.cause ? ' (Detalhe: ' + (err.cause.code || err.cause.message) + ')' : ''}.`);
      ultimoErro = err;
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  // Fallback para a Chave Paga
  if (paidApiKey && paidApiKey !== apiKey) {
    console.log(`💳 [CIRURGIA] Chave principal/free esgotada. Acionando fallback para CHAVE PAGA...`);
    const genAIPaid = new GoogleGenerativeAI(paidApiKey);
    const modelosPagos = [
      'gemini-flash-lite-latest',
      'gemini-3.5-flash-lite',
      'gemini-flash-latest',
      'gemini-3.8-flash',
      'gemini-3.5-flash'
    ];

    for (const modeloPago of modelosPagos) {
      try {
        console.log(`💎 [CIRURGIA - CHAVE PAGA] Tentando com modelo prioritário ${modeloPago}...`);
        const model = genAIPaid.getGenerativeModel({ model: modeloPago });
        const resultado = await model.generateContent(partes);
        const texto = resultado.response.text();

        const jsonMatch = texto.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0]);
        }
      } catch (errPago) {
        console.warn(`Aviso: Falha no fallback pago com ${modeloPago}: ${errPago.message}${errPago.cause ? ' (Detalhe: ' + (errPago.cause.code || errPago.cause.message) + ')' : ''}.`);
        ultimoErro = errPago;
        await new Promise(r => setTimeout(r, 1000));
      }
    }
  }

  throw new Error(`Não foi possível analisar os dados cirúrgicos: ${ultimoErro?.message}`);
}


function normalizarModeloExtraido(raw = {}, fallbackNome = '') {
  const nomeBruto = String(raw.nome || raw.procedimento || fallbackNome || 'Modelo Cirúrgico Extraído')
    .replace(/\s+/g, ' ')
    .trim();
  const nome = (nomeBruto.length >= 3 ? nomeBruto : 'Modelo Cirúrgico Extraído').slice(0, 120);

  const procBruto = String(raw.procedimento || nome).replace(/\s+/g, ' ').trim();
  const procedimento = (procBruto.length >= 5 ? procBruto : nome).slice(0, 5000);

  const diagnosticoPreCirurgico = String(raw.diagnosticoPreCirurgico || raw.diagnostico || '')
    .trim()
    .slice(0, 2000);

  let sinonimosArr = [];
  if (Array.isArray(raw.sinonimos)) {
    sinonimosArr = raw.sinonimos;
  } else if (typeof raw.sinonimos === 'string') {
    sinonimosArr = raw.sinonimos.split(',');
  }
  const vistos = new Set();
  const sinonimos = [];
  for (const item of sinonimosArr) {
    const limpo = String(item || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const chave = limpo.toLowerCase();
    if (limpo && !vistos.has(chave)) {
      vistos.add(chave);
      sinonimos.push(limpo);
      if (sinonimos.length >= 20) break;
    }
  }

  const descricaoProcedimento = String(raw.descricaoProcedimento || raw.descricao || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, 15000);

  const evolucaoConsideracoes = String(raw.evolucaoConsideracoes || raw.evolucao || raw.consideracoes || '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, 5000);

  return {
    nome,
    procedimento,
    diagnosticoPreCirurgico,
    sinonimos,
    descricaoProcedimento,
    evolucaoConsideracoes
  };
}

async function montarModeloLocalSimulado(arquivoPath, textoRelatorio = '', nomeArquivoOriginal = '') {
  let textoBase = String(textoRelatorio || '').trim();
  if (!textoBase && arquivoPath && fs.existsSync(arquivoPath)) {
    const ext = path.extname(arquivoPath).toLowerCase();
    if (ext === '.txt' || ext === '.json') {
      textoBase = fs.readFileSync(arquivoPath, 'utf8').trim();
    } else if (ext === '.docx') {
      try {
        textoBase = (await extrairTextoDocx(arquivoPath)).trim();
      } catch (_) {}
    } else if (ext === '.pages') {
      try {
        const conteudoPages = await extrairConteudoPages(arquivoPath);
        if (conteudoPages?.texto) textoBase = String(conteudoPages.texto).trim();
      } catch (_) {}
    }
  }

  const baseNomeArq = nomeArquivoOriginal
    ? path.basename(nomeArquivoOriginal, path.extname(nomeArquivoOriginal)).replace(/[_-]+/g, ' ').trim()
    : '';

  const matchProc = textoBase.match(/PROCEDIMENTO\s*:\s*([^\n]+)/i);
  const matchDiag = textoBase.match(/DIAGN[ÓO]STICO(?:\s+PR[ÉE]-CIR[ÚU]RGICO)?\s*:\s*([^\n]+)/i);
  const matchDesc = textoBase.match(/DESCRI[ÇC][ÃA]O(?:\s+DO\s+PROCEDIMENTO(?:\s+CIR[ÚU]RGICO)?)?\s*:\s*([\s\S]*?)(?=\n\s*(?:EVOLU[ÇC][ÃA]O|CONSIDERA[ÇC][ÕO]ES|$))/i);
  const matchEvol = textoBase.match(/(?:EVOLU[ÇC][ÃA]O(?:\s+E\s+CONSIDERA[ÇC][ÕO]ES)?|CONSIDERA[ÇC][ÕO]ES(?:\s+P[ÓO]S-OPERAT[ÓO]RIAS)?)\s*:\s*([\s\S]*)$/i);

  const nomeInferido = (matchProc?.[1] || baseNomeArq || 'Modelo Extraído (Simulação Local)').trim();
  const descricaoInferida =
    (matchDesc?.[1] || '').trim() ||
    (textoBase.length >= 20 ? textoBase : '') ||
    'Paciente posicionado em decúbito dorsal sob anestesia geral e monitorização contínua. Realizada antissepsia cirúrgica rigorosa em três ciclos com clorexidina degermante seguida de alcoólica. Executada abordagem cirúrgica padronizada conforme relatório enviado, revisão cuidadosa de hemostasia e síntese anatômica por planos.';
  const evolucaoInferida =
    (matchEvol?.[1] || '').trim() ||
    '[MODO SIMULAÇÃO LOCAL — 0 TOKENS] Recuperação anestésica estável, sem intercorrências transoperatórias.';

  const sinonimosBase = nomeInferido
    .toLowerCase()
    .split(/[^a-z0-9à-ÿ]+/i)
    .filter((p) => p.length >= 4)
    .slice(0, 6);

  return {
    modelo: normalizarModeloExtraido(
      {
        nome: nomeInferido,
        procedimento: nomeInferido,
        diagnosticoPreCirurgico: (matchDiag?.[1] || '').trim() || 'Indicação cirúrgica conforme avaliação clínica pré-operatória.',
        sinonimos: sinonimosBase.length > 0 ? sinonimosBase : ['cirurgia', 'modelo personalizado'],
        descricaoProcedimento: descricaoInferida,
        evolucaoConsideracoes: evolucaoInferida
      },
      nomeInferido
    ),
    modoSimulado: true,
    tokens: {
      modelo: 'mock-local',
      totalTokens: 0,
      custoEstimadoUsd: 0
    }
  };
}

async function extrairModeloCirurgicoDeRelatorio(arquivoPath, apiKey, opcoes = {}) {
  const textoRelatorio = typeof opcoes.textoRelatorio === 'string' ? opcoes.textoRelatorio.trim() : '';
  const nomeArquivoOriginal = String(opcoes.nomeArquivoOriginal || (arquivoPath ? path.basename(arquivoPath) : '')).trim();

  if (!arquivoPath && textoRelatorio.length < 20) {
    throw new Error('Envie um arquivo de relatório (PDF, DOCX, Pages, TXT ou imagem) ou cole o texto do relatório (mínimo 20 caracteres).');
  }

  if (opcoes?.usarMockLocal === true && isAmbienteLocalSeguro(opcoes.req || null)) {
    console.log('🧪 [MODO LOCAL - 0 TOKENS] Extraindo modelo cirúrgico simulado sem chamar API Gemini.');
    return montarModeloLocalSimulado(arquivoPath, textoRelatorio, nomeArquivoOriginal);
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const promptInstrucoes = `
Você é um especialista sênior em cirurgia veterinária e estruturação de modelos padronizados de relatórios cirúrgicos.
Sua missão é analisar o relatório cirúrgico enviado pelo médico veterinário (seja em PDF, DOCX, Pages, TXT, imagem ou texto colado) e criar a partir dele um **MODELO CIRÚRGICO REUTILIZÁVEL** (template) para a biblioteca do sistema.

REGRAS CRÍTICAS DE EXTRAÇÃO E PADRONIZAÇÃO:
1. **Preservação fiel da técnica e do estilo do veterinário**:
   - Mantenha a terminologia cirúrgica, sequência de tempos operatórios, antissepsia, fios, calibres, padrões de sutura, abordagem anatômica e estilo de redação presentes no relatório enviado.
   - Preserve a separação em parágrafos coerentes usando dupla quebra de linha (\\n\\n) no campo "descricaoProcedimento".
2. **Anonimização / Generalização obrigatória**:
   - REMOVA todos os dados específicos do paciente e do atendimento individual: nome do animal, nome do tutor/responsável, data específica, clínica, CRMV/assinatura do veterinário, idade/peso/raça particulares (a menos que a técnica seja específica para uma espécie, ex: canina ou felina).
   - O texto resultante deve estar pronto para ser reutilizado como padrão em futuros pacientes submetidos ao mesmo procedimento.
3. **Campos estruturados**:
   - "nome": Nome curto, claro e descritivo para identificar este modelo na biblioteca (ex: "Cistotomia com Cistolitotomia", "OSH Terapêutica — Piometra", "Exérese de Nódulo Cutâneo"). Entre 3 e 100 caracteres.
   - "procedimento": Nome técnico oficial do procedimento cirúrgico.
   - "diagnosticoPreCirurgico": Diagnóstico pré-cirúrgico padrão inferido do relatório (sem dados pessoais). Se não houver no documento, indique um diagnóstico típico compatível ou deixe string vazia "".
   - "sinonimos": Array com 4 a 10 sinônimos, siglas, termos populares e palavras-chave em português que ajudem a IA a reconhecer este procedimento no futuro (ex: ["osh", "castração", "ovariohisterectomia", "piometra"]).
   - "descricaoProcedimento": Texto completo da técnica cirúrgica padronizada extraída do relatório, limpa de dados identificáveis do paciente.
   - "evolucaoConsideracoes": Texto padrão de evolução e considerações pós-operatórias extraído do relatório (anonimizado). Se o relatório não tiver essa seção, redija uma frase padrão sóbria e concisa compatível com o procedimento.
4. **Retorno Obrigatório em JSON**:
   Retorne APENAS um bloco JSON válido, sem comentários ou markdown fora do JSON, no formato exato:
\`\`\`json
{
  "nome": "Nome do Modelo",
  "procedimento": "Nome oficial do procedimento",
  "diagnosticoPreCirurgico": "Diagnóstico pré-cirúrgico padrão",
  "sinonimos": ["palavra 1", "palavra 2", "sigla"],
  "descricaoProcedimento": "Parágrafo 1 da técnica cirúrgica...\\n\\nParágrafo 2 da técnica cirúrgica...",
  "evolucaoConsideracoes": "Texto padrão de evolução e considerações pós-operatórias."
}
\`\`\`
`;

  const partes = [{ text: promptInstrucoes }];

  if (textoRelatorio) {
    partes.push({
      text: `[TEXTO DO RELATÓRIO CIRÚRGICO FORNECIDO PELO VETERINÁRIO]:\n"""\n${textoRelatorio}\n"""`
    });
  }

  if (arquivoPath && fs.existsSync(arquivoPath)) {
    const ext = path.extname(arquivoPath).toLowerCase();
    const labelArq = nomeArquivoOriginal || path.basename(arquivoPath);

    if (ext === '.pdf') {
      const pdfBuffer = fs.readFileSync(arquivoPath);
      partes.push({
        inlineData: {
          mimeType: 'application/pdf',
          data: pdfBuffer.toString('base64')
        }
      });
      partes.push({ text: `[Relatório cirúrgico em PDF fornecido: ${labelArq}]` });
    } else if (ext === '.docx') {
      const textoDocx = await extrairTextoDocx(arquivoPath);
      if (!textoDocx || !textoDocx.trim()) {
        throw new Error('Não foi possível extrair texto do arquivo DOCX enviado.');
      }
      partes.push({ text: `[Relatório cirúrgico em Word DOCX (${labelArq})]:\n${textoDocx}` });
    } else if (ext === '.pages') {
      const conteudoPages = await extrairConteudoPages(arquivoPath);
      if (conteudoPages.tipo === 'pdf') {
        partes.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: conteudoPages.buffer.toString('base64')
          }
        });
        partes.push({ text: `[Relatório cirúrgico em Apple Pages (${labelArq}) — visualização PDF]` });
      } else if (conteudoPages.tipo === 'imagem') {
        partes.push({
          inlineData: {
            mimeType: 'image/jpeg',
            data: conteudoPages.buffer.toString('base64')
          }
        });
        partes.push({ text: `[Relatório cirúrgico em Apple Pages (${labelArq}) — visualização em imagem]` });
      } else if (conteudoPages.tipo === 'texto') {
        partes.push({ text: `[Relatório cirúrgico em Apple Pages (${labelArq})]:\n${conteudoPages.texto}` });
      }
    } else if (/\.(txt|json|md)$/i.test(ext)) {
      const conteudoTxt = fs.readFileSync(arquivoPath, 'utf8');
      partes.push({ text: `[Relatório cirúrgico em texto (${labelArq})]:\n${conteudoTxt}` });
    } else if (/\.(jpe?g|png|webp)$/i.test(ext)) {
      const imgBuffer = fs.readFileSync(arquivoPath);
      partes.push({
        inlineData: {
          mimeType: obterMimeTypeImagem(arquivoPath),
          data: imgBuffer.toString('base64')
        }
      });
      partes.push({ text: `[Foto/imagem do relatório cirúrgico fornecido: ${labelArq}]` });
    } else {
      throw new Error(`Formato de arquivo não suportado para extração de modelo (${ext || 'desconhecido'}). Use PDF, DOCX, Pages, TXT ou imagem.`);
    }
  }

  const modelosIA = [
    'gemini-flash-lite-latest',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
    'gemini-3.5-flash',
    'gemini-3.8-flash'
  ];

  const fallbackNome = nomeArquivoOriginal
    ? path.basename(nomeArquivoOriginal, path.extname(nomeArquivoOriginal)).replace(/[_-]+/g, ' ').trim()
    : '';

  const tentarComCliente = async (client, listaModelos, rotulo) => {
    let ultimoErroLocal = null;
    for (const modeloNome of listaModelos) {
      try {
        console.log(`🧩 [EXTRAIR MODELO CIRÚRGICO - ${rotulo}] Tentando com ${modeloNome}...`);
        const model = client.getGenerativeModel({ model: modeloNome });
        const resultado = await model.generateContent(partes);
        const texto = resultado.response.text();
        const jsonMatch = texto.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          const normalizado = normalizarModeloExtraido(parsed, fallbackNome);
          if (!normalizado.descricaoProcedimento || normalizado.descricaoProcedimento.length < 20) {
            throw new Error('A IA não conseguiu extrair uma descrição técnica cirúrgica suficiente do documento enviado.');
          }
          return {
            modelo: normalizado,
            modoSimulado: false,
            tokens: { modelo: modeloNome }
          };
        }
      } catch (err) {
        console.warn(`Aviso [Extrair Modelo - ${rotulo}] falha com ${modeloNome}: ${err.message}`);
        ultimoErroLocal = err;
        await new Promise((r) => setTimeout(r, 800));
      }
    }
    throw ultimoErroLocal || new Error('Falha ao extrair modelo cirúrgico.');
  };

  let ultimoErro = null;
  try {
    return await tentarComCliente(genAI, modelosIA, 'CHAVE FREE');
  } catch (errFree) {
    ultimoErro = errFree;
  }

  const paidApiKey = opcoes.paidApiKey || process.env.GEMINI_API_KEY_PAID || process.env.GEMINI_PAID_API_KEY;
  if (paidApiKey && paidApiKey !== apiKey) {
    console.log('💳 [EXTRAIR MODELO CIRÚRGICO] Acionando fallback para CHAVE PAGA...');
    const genAIPaid = new GoogleGenerativeAI(paidApiKey);
    const modelosPagos = [
      'gemini-flash-lite-latest',
      'gemini-3.5-flash-lite',
      'gemini-flash-latest',
      'gemini-3.8-flash',
      'gemini-3.5-flash'
    ];
    try {
      return await tentarComCliente(genAIPaid, modelosPagos, 'CHAVE PAGA');
    } catch (errPago) {
      ultimoErro = errPago;
    }
  }

  throw new Error(`Não foi possível criar o modelo a partir do relatório enviado: ${ultimoErro?.message || 'erro desconhecido'}`);
}

module.exports = {
  analisarCirurgiaComIA,
  extrairModeloCirurgicoDeRelatorio,
  normalizarModeloExtraido
};
