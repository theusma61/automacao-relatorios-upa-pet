# Vetaro — Regras de Design System & Direção Visual

Este arquivo define o DNA visual oficial da **Vetaro** e as restrições anti-"AI slop" para todo o frontend (`frontend/`). Toda nova tela, componente ou refatoração deve seguir rigorosamente estas regras.

## 1. Direção Estética: Clínico / Editorial Limpo
A Vetaro é um software médico-veterinário sério, construído para ultrassonografistas e cirurgiões. A interface deve transmitir precisão diagnóstica, calma editorial e clareza operacional — **nunca** visual genérico de template de IA.

## 2. Identidade e Marca
- **Logo:** manter sempre o travamento separado `[V] vetaro` (símbolo + palavra completa). Nunca substituir a letra `v` pelo símbolo (`[V]etaro`).
- **Tema padrão:** **Modo Claro (Papel Clínico)** como padrão. O **Modo Escuro (Sala de Exame)** existe como alternativa sóbria e técnica para leitura em ambiente escuro, nunca com estética neon.

## 3. Tokens Semânticos (CSS Variables / Tailwind)
Usar tokens semânticos definidos em `frontend/src/index.css` e `frontend/tailwind.config.js` em vez de hex soltos espalhados pelo JSX:

### Modo Claro — Papel Clínico (Padrão)
- `--vetaro-bg`: `#F6F7F4` (fundo principal off-white quente)
- `--vetaro-surface`: `#FFFFFF` (superfícies elevadas, painéis, documento A4)
- `--vetaro-surface-subtle`: `#FAFBF9` (superfícies secundárias/inset)
- `--vetaro-border`: `#DCE2DE` (divisórias e bordas 1px)
- `--vetaro-border-subtle`: `#E7ECE9` (separadores internos)
- `--vetaro-ink`: `#0F1B1D` (texto principal)
- `--vetaro-muted`: `#4D5E61` (texto secundário e legendas)
- `--vetaro-accent`: `#0D5C56` (Deep Teal institucional — CTAs e destaques primários)
- `--vetaro-accent-hover`: `#094742`
- `--vetaro-accent-soft`: `#E6F2EF` (fundos sutis de seleção/estado ativo)
- `--vetaro-signal`: `#00B884` (indicadores pontuais de status/foco; nunca como glow)

### Modo Escuro — Sala de Exame (Opcional)
- `--vetaro-bg`: `#0D1317` (grafite técnico profundo)
- `--vetaro-surface`: `#131C22`
- `--vetaro-surface-subtle`: `#0F171C`
- `--vetaro-border`: `#23313B`
- `--vetaro-border-subtle`: `#1B262E`
- `--vetaro-ink`: `#EEF3F2`
- `--vetaro-muted`: `#94A6B0`
- `--vetaro-accent`: `#18C496`
- `--vetaro-accent-hover`: `#24D6A6`
- `--vetaro-accent-soft`: `rgba(24, 196, 150, 0.14)`
- `--vetaro-signal`: `#18C496`

## 4. Tipografia — Editorial Médico
- **Display / Títulos (`font-serif`):** `Newsreader` (pesos 400/500/600, tracking `-0.02em`, line-height ~1.12). Títulos principais usam peso normal/médio com elegância editorial, não `font-extrabold`.
- **UI & Corpo (`font-sans`):** `Inter` (400 corpo, 500 rótulos/nav, 600 subtítulos/botões). Evitar abuso de `font-extrabold` em texto pequeno.
- **Dados Técnicos (`font-mono`):** `JetBrains Mono` com `tabular-nums` obrigatório em medidas ultrassonográficas (`0,15 cm`), preços (`R$ 249`), datas, contadores, CRMV e passos numerados (`01`, `02`).

## 5. Geometria & Acabamento — Precisão Clínica
- **Raios concêntricos:** containers principais em `rounded-xl` (12px); botões, inputs, abas e badges internos em `rounded-lg` (8px) ou `rounded-md` (6px). Evitar `rounded-3xl` e `rounded-full` generalizados em botões/cards.
- **Separação visual:** priorizar linhas finas `1px` (`border`) e espaço negativo bem calibrado em vez de sombras pesadas (`shadow-2xl`).
- **Alinhamento óptico:** manter hierarquia clara entre seções e ritmos variados (listas editoriais com divisórias finas, blocos assimétricos, tabelas limpas) em vez de repetir o mesmo grid de cards.

## 6. Proibições Absolutas (Anti-"AI Slop")
- **ZERO** auras, glows ou manchas desfocadas (`blur-3xl`, `blur-xl`) atrás de heróis ou cards.
- **ZERO** gradientes roxos/neon ou texto com brilho.
- **ZERO** ícone `Sparkles` ou glifo `✦` decorativo.
- **ZERO** bolinhas vermelho/amarelo/verde de janela macOS em mockups ou previews.
- **ZERO** mockups falsos desenhados com círculos/blobs CSS tentando fingir um ultrassom — usar previews realistas e interativos de documentos clínicos, medidas reais ou capturas reais.
- **ZERO** grade genérica 3x2 de cards idênticos com caixinha quadrada de ícone no topo.
- **ZERO** eyebrow repetitivo (tracinho colorido + frase minúscula) acima de todo título `<h2>`.
- **ZERO** spam de badges `"Novo"` repetidas em sequência ou selos flutuantes `-top-3.5` com `scale-105` em tabelas de preço.
- **ZERO** spam de emojis em interface clínica ou nomes fictícios batidos (usar contexto veterinário brasileiro autêntico).

## 7. Qualidade, Acessibilidade & Revisão
- Contraste mínimo WCAG AA em claro e escuro; foco visível (`focus-visible:outline`) e navegação por teclado completa em botões, abas, accordions e modais.
- Respeitar `prefers-reduced-motion` em animações e transições.
- Toda tela redesenhada deve ser verificada em navegador real (desktop e mobile) antes de ser considerada concluída.
