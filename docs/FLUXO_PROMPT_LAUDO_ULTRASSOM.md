# Fluxo do Prompt de Geração de Laudos Ultrassonográficos

Este documento descreve a arquitetura atual do pipeline de IA em `src/ai/analisador_ia.js` para geração de laudos de ultrassonografia abdominal veterinária (cães e gatos), servindo de referência para manutenção, calibração clínica e futuras melhorias.

## 1. Motivação: por que o pipeline foi dividido em 2 etapas

No fluxo original (chamada única), o prompt enviava **todas as frases prontas de normalidade** do médico (`frasesNormalidade` / `textoPadraoNormal` do modo `clonado_pdf` ou as frases padrão Vetaro) no topo da mesma chamada que analisava 15–30 imagens de ultrassom. Isso criava dois efeitos colaterais:

1. **Viés de ancoragem em normalidade:** com `temperature: 0.15` e muitas imagens simultâneas, o caminho estatisticamente mais provável do modelo era copiar as frases prontas de normalidade, ignorando alterações sutis ou moderadas.
2. **Classificação binária conservadora:** tendo apenas `NORMAL` ou `ALTERADO`, o modelo tendia a marcar `NORMAL` sempre que havia dúvida em imagens 2D estáticas.

A solução separa completamente **inspeção visual** (sem ver frases de normalidade) de **redação no padrão do médico**, com camadas determinísticas no backend entre e após as chamadas de IA.

## 2. Visão geral do fluxo (`duas_etapas` — padrão)

```mermaid
flowchart TD
    A["Imagens do Ultrassom + Observações do Vet + Áudio Auxiliar Opcional"] --> B["Etapa 1: Auditoria Visual Pura<br>(construirPromptAuditoriaVisual + audio_utils.js)"]
    B --> C["JSON Etapa 1<br>paciente + classificacaoImagens<br>(calipers, semiologia objetiva, statusVisual)"]
    C --> C2["Validador Biométrico Determinístico — 0 tokens<br>(src/ai/referencias_biometricas.js)"]
    C2 --> D["Camada Determinística no Backend<br>(classificarOrgaosParaRedacao + Dicionário Padrão IA)"]

    D -->|"NORMAL estático ou<br>NAO_VISUALIZADO com frase própria"| E["Preenchimento Direto no Backend<br>(0 tokens extras, frase exata do médico)"]
    D -->|"ALTERADO / SUSPEITO,<br>NORMAL com medidas dinâmicas,<br>histórico de castração ou CONSIDERAÇÕES"| F["Etapa 2: Redação Somente Texto<br>(construirPromptRedacaoLaudo + Preferências Aprendidas)"]

    E --> G["Mesclagem + Guarda Anti-Regressão<br>(mesclarLaudoComNormalidadeBackend)"]
    F --> G
    G --> H["sanitizarDadosPaciente +<br>reconciliarLaudoComOrdemOrgaos +<br>auditarCoerenciaLaudo (0 tokens) +<br>ordenarImagensCanonicamente"]
    H --> I["JSON Final do Exame<br>(paciente, classificacaoImagens, laudo, caminhosOrdenados, auditoriaCoerencia, usoTokens)"]
```

## 3. Detalhamento de cada etapa

### Etapa 1 — Auditoria Visual Pura (`construirPromptAuditoriaVisual`)
- **Entrada:** prompt de auditoria visual + imagens do exame + bloco opcional `construirBlocoObservacoesVeterinario(observacoesVeterinario)` + áudio clínico auxiliar opcional processado via `audioParaGenerativePart` (`src/ai/audio_utils.js`).
- **O que entra no prompt:**
  1. **Regra de Ouro (Precisão Visual e Alta Sensibilidade):** inspeciona cada imagem do zero sem assumir normalidade, mas exige evidência visual concreta para `ALTERADO` (evitando falsos positivos por calipers normais ou desvios mínimos com estratificação preservada) e reserva `SUSPEITO` para achados sutis reais.
  2. **Thinking dedicado na visão:** ativa `thinkingConfig: { thinkingLevel: 'MEDIUM' }` na Etapa 1 (configurável via `GEMINI_VISION_THINKING_LEVEL`, com fallback automático caso o endpoint rejeite `thinkingConfig`), melhorando a detecção de alterações parenquimatosas sutis mantendo a Etapa 2 rápida sem thinking.
  3. **Dados do paciente, espécie e porte:** prioriza o cabeçalho/raça da tela do aparelho, usando comprimento renal apenas como apoio secundário; `sanitizarDadosPaciente` converte nomes em CAIXA ALTA do Mindray (`TOM TOM` → `Tom Tom`) para Title Case.
  4. **Guia clínico calibrado (`obterGuiaSemiologiaUltrassom`):** gatilhos objetivos por órgão, incluindo inspeção visual da parede vesical mesmo sem caliper, diferenciação córticomedular e assimetria renal, cortes felinos calibrados para TGI (`estômago > 0,40 cm`, `duodeno > 0,30 cm`, `jejuno > 0,28 cm`) com proteção anti-falso-positivo, referências normais de pâncreas felino/canino, baço, fígado + colédoco, adrenais, cavidade/linfonodos, reprodutivo e imagens extras com caliper.
  5. **Observações e áudio clínico do veterinário examinador** (quando enviados na triagem/upload), com prioridade máxima.
- **O que NÃO entra na Etapa 1:** nenhuma frase pronta de normalidade (`frasesNormalidade`, `textoPadraoNormal` ou textos padrão Vetaro).
- **Saída JSON obrigatória:**
  - `paciente` (incluindo `historicoCastracao` quando presente no cabeçalho).
  - `classificacaoImagens[]`: 1 item obrigatório para cada imagem (`0` a `N-1`), preenchendo `ecogenicidadeEcotextura`, `contornosParedes`, `conteudoLesoes`, `achadosVisuais` e `suspeitasDiagnosticas` **antes** de atribuir `statusVisual` (`"NORMAL" | "SUSPEITO" | "ALTERADO" | "NAO_VISUALIZADO"`).

### Validador Biométrico Determinístico pós-Etapa 1 (`src/ai/referencias_biometricas.js`)
- Executa `validarBiometriaExame` com **0 tokens** logo após a Etapa 1.
- Extrai medidas lineares em `cm`/`mm` dos `medidasLidas` (ignorando áreas/volumes) e compara contra referências semiológicas conservadoras por espécie (`canina` / `felina`) e órgão/sigla.
- Promove automaticamente órgãos limítrofes/alterados de `NORMAL` para `SUSPEITO` antes da classificação para a Etapa 2.

### Camada Determinística no Backend (`classificarOrgaosParaRedacao`)
Cruza a ordem efetiva de órgãos (`ordemOrgaos` → `writing_style_json.sequenciaOrgaos` → `ORDEM_ORGAOS_PADRAO_VETARO`) com `classificacaoImagens`, `observacoesVeterinario` e as frases de normalidade efetivas (obtidas via `mesclarFrasesNormalidadeComAprendizado`, combinando o **Dicionário de Frases `Padrão IA`** em `TemplateFraseOrgao` com o perfil clonado/aprendizado):
- Filtra órgãos do sexo oposto e **inclui automaticamente órgãos reprodutivos** (`OVÁRIOS`/`ÚTERO` ou `TESTICULO ESQUERDO`/`TESTICULO DIREITO`/`PROSTATA`) antes de `CONSIDERAÇÕES` sempre que houver imagens, observações do veterinário ou `historicoCastracao`.
- Protege a separação entre `VESÍCULA URINÁRIA` (bexiga) e `VESÍCULA BILIAR` (incluindo colédoco/vias biliares), isola órgãos pareados quando separados no perfil (`RE`/`RD`, `AE`/`AD`, `TE`/`TD`, `OE`/`OD`, segmentos intestinais) e mapeia linfonodos (`LN`) para tópico próprio ou `CAVIDADE ABDOMINAL`.
- Captura imagens **órfãs** relevantes (`ALTERADO`, `SUSPEITO`, com calipers ou observação do veterinário) antes de `CONSIDERAÇÕES` para que nenhum achado seja descartado.

| Condição do Órgão | Destino | Motivo |
| :--- | :--- | :--- |
| Todas as imagens `NORMAL`, sem observação do vet e frase de normalidade estática **ou** exatamente 1 slot de medida com 1 caliper real (ex.: `RIM ESQUERDO` normal com 1 medida) | **Resolvido direto no Backend** | Aplica literalmente a frase do médico (substituindo apenas o valor numérico quando único), sem paráfrase e com 0 tokens na Etapa 2. |
| Sem imagem e existe `textoQuandoNaoVisualizada` configurado, **ou** órgão de exclusão sem foto (`ADRENAL`, `PANCREAS`, `CAVIDADE ABDOMINAL`) cuja frase é de exclusão/não visualização (se `ADRENAL` tiver frase de órgão visualizado, cai em `"Não visualizadas."` para evitar alucinação) | **Resolvido direto no Backend** | Evita fabricar morfologia normal em adrenais/órgãos parenquimatosos sem foto. |
| Qualquer imagem `ALTERADO` ou `SUSPEITO`, ou observação do veterinário descrevendo alteração | **Etapa 2 (`alterado_ou_suspeito`)** | Redação clínica fiel às alterações no vocabulário do médico (sem enviar `textoReferenciaNormalMedico`, exceto quando `usarSubitensComTraco` está ativo). |
| Observação do veterinário confirmando normalidade/artefato em órgão `NORMAL` | **Etapa 2 (`observacao_veterinario`)** | Integra a nota do examinador sem forçar `ALTERADO` nem `diagDif`. |
| Órgão `NORMAL`, mas a frase do médico contém medidas/placeholders, o exame atual tem calipers (`medidasLidas`) ou a bexiga apresenta repleção não-padrão | **Etapa 2 (`normal_com_medidas`)** | Mantém a frase exata do médico substituindo apenas medidas antigas/placeholders pelas medidas reais do exame. |
| Órgão reprodutivo com `historicoCastracao` detectado no cabeçalho | **Etapa 2 (`historico_castracao`)** | Redige o histórico de OSH/orquiectomia corretamente. |
| Imagem explicitamente `NAO_VISUALIZADO` ou órgão principal sem foto (sem `textoQuandoNaoVisualizada`) | **Etapa 2 (`nao_visualizado`)** | Informa objetivamente a não visualização sem fabricar normalidade. |
| `CONSIDERAÇÕES` / `CONCLUSÃO` / `IMPRESSÃO` | **Etapa 2 (`consideracoes`)** | Sintetiza conduta coerente com `resumoAlteracoesExame`. |

### Etapa 2 — Redação Somente Texto (`construirPromptRedacaoLaudo`)
- **Entrada:** apenas texto (JSON compacto dos órgãos que precisaram de redação + regras de estilo do médico + bloco opcional `construirBlocoPreferenciasAprendidas` oriundo de `src/services/aprendizado_continuo.js`). **Nenhuma imagem é reenviada.**
- **Roteamento otimizado:** na chave paga, a Etapa 2 prioriza `gemini-3.8-flash` (rápido e sem thinking pesado), e pula retries na chave free caso ela já tenha falhado na Etapa 1 da mesma requisição.
- **Regras principais:**
  - Proibição explícita de copiar `textoReferenciaNormalMedico` para órgãos `alterado_ou_suspeito`.
  - Para `SUSPEITO`, usar linguagem cautelosa (*"discreta alteração..."*, *"a correlacionar clinicamente"*).
  - Para `normal_com_medidas`, copiar palavra por palavra o texto do médico trocando apenas medidas/placeholders pelas `medidasLidas` reais.
  - Proibição de citar valores de referência/limites fisiológicos entre parênteses, iniciar frases com minúscula ou repetir o título do órgão — reforçada por pós-processamento determinístico (`sanitizarTextoRedacaoLaudo`).

### Mesclagem, Guarda Anti-Regressão e Auditoria pós-Etapa 2
- **Guarda anti-regressão (`mesclarLaudoComNormalidadeBackend`):** detecta tanto texto vazio/idêntico quanto regressão parcial para órgãos `ALTERADO`/`SUSPEITO`, preservando achados e `suspeitasDiagnosticas` da Etapa 1.
- **Auditoria de Coerência Interna (`auditarCoerenciaLaudo` em `src/ai/auditor_coerencia.js` — 0 tokens):** valida consistência sexo × órgãos reprodutivos, histórico de castração, lateralidade renal (`RE` × `RD`) e cobertura das `CONSIDERAÇÕES` para órgãos alterados.
- **Fallback seguro se a Etapa 2 falhar:** cada motivo possui fallback determinístico próprio — `normal_com_medidas` nunca vaza `X,XX cm` nem medidas antigas clonadas, `historico_castracao` informa castração e `nao_visualizado` informa não visualização.
- **Contabilização de tokens (`somarResumosTokens`):** consolida `promptTokens`, `outputTokens`, `totalTokens` e `custoEstimadoUsd` das duas etapas em `jsonFinal.usoTokens`.

## 4. Integração com o Frontend (`UltrasoundImageAnalyzer.jsx`)

No Modo Análise do Vetaro (`frontend/src/components/UltrasoundImageAnalyzer.jsx`):
- `statusVisual === "ALTERADO"` → badge **"Achado alterado"** + indicador `rose-500` na miniatura.
- `statusVisual === "SUSPEITO"` → badge **"Achado suspeito"** + indicador `amber-300` na miniatura (`"Achado suspeito — revisar"`).
- Quando presente em `meta_exame.json`, `achadosVisuais` é exibido na barra inferior da imagem para que o veterinário veja imediatamente o motivo da sinalização da IA.

## 5. Rollback seguro (`US_PIPELINE_MODO`)

O novo fluxo em 2 etapas é o **padrão** (`duas_etapas`). Para reverter ao fluxo legado de chamada única sem alterar código, defina:

```bash
US_PIPELINE_MODO=legado
```

Valores aceitos em `obterModoPipelineUltrassom(opcoes)`:
- **Padrão (ou omitido):** `duas_etapas` (novo pipeline).
- **Rollback legado:** `legado`, `single_pass` ou `1_etapa` (executa `construirPromptClonado` / `construirPromptPadraoVetaro` em chamada única).

## 6. Guia para futuras melhorias

- **Ajustar critérios clínicos ou valores de corte:** editar `obterGuiaSemiologiaUltrassom()` em `src/ai/analisador_ia.js` e/ou `REFERENCIAS_BIOMETRICAS` em `src/ai/referencias_biometricas.js`.
- **Receber espécie e peso/porte do cadastro:** se o formulário passar `especie` e `porte`/`peso` em `opcoes.dadosPacienteInformados`, esse contexto ajuda a desambiguar cortes entre cão pequeno e gato.
- **Validação automatizada:** rodar após alterações no pipeline:
  ```bash
  npx jest tests/pipeline_auditoria_visual.test.js tests/reconciliacao_orgaos.test.js tests/triagem_imagens_ultrassom.test.js tests/perfil_laudo_personalizado.test.js tests/auditoria_biometria.test.js tests/audio_ultrassom.test.js tests/aprendizado_continuo.test.js tests/dicionario_templates_padrao_ia.test.js
  ```
