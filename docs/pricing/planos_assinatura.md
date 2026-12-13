# Vetaro — Planos, Cotas e Cobrança (Stripe)

Este documento reflete a implementação real de planos, cotas e cobrança recorrente definida em [`src/services/gerenciador_assinatura.js`](../../src/services/gerenciador_assinatura.js) (`TABELA_PLANOS`), [`src/services/servico_stripe.js`](../../src/services/servico_stripe.js) e [`prisma/schema.prisma`](../../prisma/schema.prisma).

---

## 1. Tabela Oficial de Planos (`TABELA_PLANOS`)

| Chave | Nome Comercial | Cota Mensal (Laudos US) | Valor Mensal | Valor Anual (Mensalizado) | Excedente |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **`GRATUITO`** *(alias `TRIAL`)* | Degustação Gratuita | **5 laudos** | R$ 0,00 | R$ 0,00 | Bloqueia ao atingir o limite |
| **`SOLO`** | Solo / Volante | **40 laudos/mês** | **R$ 119,00** | **R$ 99,00/mês** | Bloqueia ao atingir o limite |
| **`PRO`** | Especialista Pro | **150 laudos/mês** | **R$ 249,00** | **R$ 209,00/mês** | Bloqueia ao atingir o limite |
| **`CLINICA`** | Clínica & Hospital 24h | **350 laudos/mês** | **R$ 497,00** | **R$ 419,00/mês** | Bloqueia ao atingir o limite |
| **`ILIMITADO`** *(alias `ADMIN`)* | Licença Administrador | `999999` (ilimitado) | R$ 0,00 | R$ 0,00 | Permitido |

> Relatórios cirúrgicos são ilimitados na camada de cota de ultrassom; o controle de cota em `verificarLimiteCotaUltrassom` incide sobre laudos de ultrassonografia emitidos no ciclo ativo.

---

## 2. Regras de Cobrança e Controle de Cotas

1. **Integração Stripe (`servico_stripe.js`):**
   - Meio de pagamento suportado: **cartão de crédito** com recorrência automática via **Stripe Checkout** (`POST /api/stripe/checkout-session`) e autoatendimento pelo **Customer Portal** (`POST /api/stripe/portal-session`).
   - Os Price IDs (`price_...`) são mapeados via variáveis de ambiente (`STRIPE_PRICE_SOLO_MENSAL`, `STRIPE_PRICE_SOLO_ANUAL`, `STRIPE_PRICE_PRO_MENSAL`, `STRIPE_PRICE_PRO_ANUAL`, `STRIPE_PRICE_CLINICA_MENSAL`, `STRIPE_PRICE_CLINICA_ANUAL`), podendo ser criados com `npm run stripe:setup`.
2. **Sem Pay-per-Use Automático (`excedentePermitido: false`):**
   - Para planos pagos (`SOLO`, `PRO`, `CLINICA`) e `GRATUITO`, ao atingir 100% da cota do ciclo, novas gerações de ultrassom são bloqueadas até renovação do ciclo ou upgrade de plano.
3. **Proteção contra Concorrência (TOCTOU):**
   - `gerenciador_assinatura.js` mantém reserva em memória por usuário (`reservarSlotCotaUltrassom` / `liberarSlotCotaUltrassom`) durante gerações em andamento para evitar ultrapassagem simultânea de cota.
4. **Idempotência de Webhooks:**
   - Eventos recebidos em `POST /api/stripe/webhook` têm sua assinatura verificada com `STRIPE_WEBHOOK_SECRET` e são registrados na tabela `stripe_webhook_events` (`StripeWebhookEvent`) para evitar reprocessamento duplicado.
5. **Limites no Modo Volante (`servico_volante.js`):**
   - O limite de clínicas parceiras ativas e a liberação de recursos como extrato oficial em PDF seguem as regras de plano implementadas em `obterLimiteClinicasPorPlano` e `podeExportarExtratoPdfOficial`.

---

## 3. Modelos de Persistência no Prisma (`prisma/schema.prisma`)

- **`Assinatura` (`assinaturas`):** `usuarioId`, `plano`, `status` (`ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED`), `precoMensal`, `ciclo` (`mensal` \| `anual`), `cotaLimite`, `cicloInicio`, `cicloFim`, `cartaoFinal`, `cartaoBandeira`, `stripeCustomerId`, `stripeSubscriptionId`, `stripePriceId`, `cancelAtPeriodEnd`.
- **`Fatura` (`faturas`):** `assinaturaId`, `valor`, `status`, `dataFatura`, `descricao`, `pdfUrl`, `stripeInvoiceId`, `hostedInvoiceUrl`.
- **`StripeWebhookEvent` (`stripe_webhook_events`):** `id`, `tipo`, `processadoEm`.
