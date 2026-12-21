# Portfy

Frontend do Portfy, um gerenciador de carteira de investimentos. A interface é em pt-BR e consome a API do repositório `portfy-backend`.

## Funcionalidades

- Cadastro, login e autenticação com JWT.
- Carteiras com visão geral, dividendos, ativos e movimentações.
- Importação e exportação de movimentações em CSV, XLSX e XLS.
- Cotações de mercado, dividendos e busca de tickers da B3.
- Configurações da conta: dados, e-mail, senha e exclusão.
- Tema claro e escuro, componentes próprios e gráficos SVG.

## Pré-requisitos

- Node.js `^20.19.0 || ^22.13.0 || >=24`
- npm
- API do `portfy-backend` rodando, por padrão em `http://localhost:8080`

O repositório não declara `engines`. A faixa de Node acima vem dos requisitos das dependências principais, como Vite, plugin React e ESLint.

## Rodando localmente

1. Instale as dependências:

```bash
npm ci
```

2. Se a API não estiver em `http://localhost:8080`, crie `.env.local` na raiz:

```dotenv
VITE_API_URL=http://localhost:8080
```

Variáveis expostas ao navegador usam o prefixo `VITE_`. Não coloque segredos nesse arquivo.

3. Suba a API do `portfy-backend` e inicie o frontend:

```bash
npm run dev
```

Abra o endereço mostrado pelo Vite. Sem `VITE_API_URL`, o cliente usa `http://localhost:8080`.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento com HMR |
| `npm run build` | Roda `tsc -b` e gera o build em `dist/` |
| `npm run lint` | Roda ESLint em todo o projeto |
| `npm run preview` | Serve localmente o build gerado |

Não há script nem configuração de testes automatizados neste repositório.

## Rotas

O app usa rotas por hash. Caminhos sem `#` são reescritos para o formato de hash em `src/main.tsx`.

| Rota | Tela |
| --- | --- |
| `#/` | Landing |
| `#/login` | Login |
| `#/register` | Cadastro |
| `#/dashboard` | Visão geral |
| `#/dashboard/positions` | Posições (distribuição por ativo, setor, segmento e exposição) |
| `#/dashboard/performance` | Rentabilidade (carteira comparada a CDI, IPCA, Ibovespa, IFIX, IDIV, IVVB11 e IVV) |
| `#/dashboard/income` | Recebíveis (dividendos, JCP e rendimentos) |
| `#/dashboard/assets` | Ativos |
| `#/dashboard/transactions` | Movimentações |
| `#/dashboard/import` | Importar e exportar |
| `#/settings` ou `#/settings/account` | Configurações da conta |
| `#/settings/personalization` | Personalização |

Os endereços antigos em português (`#/dashboard/recebiveis`, `#/dashboard/dividendos`, `#/dashboard/ativos`, `#/dashboard/movimentacoes`, `#/dashboard/importar`, `#/configuracoes/...`) continuam abrindo a mesma tela.

Rotas desconhecidas voltam para a landing. A navegação é implementada em `src/lib/router.ts`.

## API e autenticação

O cliente em `src/lib/api.ts` usa `fetch` contra `VITE_API_URL`. O token JWT fica em `localStorage` na chave `portfy:token` e é enviado como `Authorization: Bearer <token>`. Respostas `401` limpam o token; Dashboard e Configurações redirecionam para o login. Não há fluxo de refresh token.

Endpoints usados:

- `POST /auth/register` e `POST /auth/login`
- `GET /me`, `PATCH /me/email`, `PATCH /me/password` e `DELETE /me`
- `GET /wallets` e `POST /wallets`
- `GET /transactions`, `POST /transactions` e `GET /existing-transactions`
- `GET /market/quotes` e `GET /market/dividends`

A conversão USD/BRL usa `api.frankfurter.dev`. A busca de tickers da B3 usa `brapi.dev`. Essas duas chamadas são diretas do navegador; as demais passam pela API.

## Importação e exportação

A tela de importação aceita CSV, XLSX e XLS com até 500 linhas. Ela mostra prévia, valida colunas e registra cada movimentação com `POST /transactions`.

Os cabeçalhos aceitos cobrem data, nome ou ticker, quantidade, valor ou preço, tipo da operação, classe do ativo e moeda. A classe pode usar rótulos em português ou valores como `BRAZILIAN_STOCK`, `BRAZILIAN_FII` e `CRYPTO`. Ativos em USD usam a cotação do dia para conversão para BRL.

A exportação gera arquivos CSV ou XLSX da carteira selecionada. Templates de importação também são gerados pela interface.

## Estrutura do projeto

```text
src/
├── components/        # navegação, carteiras, gráficos e componentes de UI
├── lib/               # API, auth, router, tema, carteira, planilhas e erros
├── pages/             # Landing, Login, Register, Dashboard e Settings
├── styles/            # tokens.css, base.css e app.css
├── types.ts           # tipos de domínio
├── App.tsx            # seleção da tela pela rota
└── main.tsx           # bootstrap do React e reescrita de rotas
```

O estado usa apenas hooks locais do React. Não há Redux, Zustand, Context ou biblioteca de consultas. O tema fica em `localStorage` na chave `portfy:theme`, com fallback para a preferência do sistema.

## Stack

- React 19 e TypeScript
- Vite 8 com React Compiler via Babel
- ESLint 10 com regras de React Hooks e React Refresh
- CSS puro com variáveis e tema claro/escuro
- Lucide para ícones e AnimeJS para animações
- SheetJS para importação e exportação de planilhas

## Validação

```bash
npm run lint
npm run build
```

Execute os dois comandos antes de abrir um pull request. Não há testes automatizados configurados.

## Ranking de ações (decisões, 2026-05)

Feature: aba `Ranking` (`#/dashboard/ranking`) para ranquear ativos BR por preço-teto e margem de segurança.

### Escopo decidido
- Apenas Brasil (B3) por enquanto. Sem EUA/outros.
- Universo padrão: `Top ações BR (market cap)` via brapi (`quote/list`), não só carteira. Opções: top ações, top FIIs, buscar ativo BR, minha carteira. `Qtd.` limita top N (10–100) para evitar rate-limit.
- Filtros pré-aplicados e editáveis na hora: método, classe, yield mínimo, crescimento `g`, retorno exigido `k`, margem mínima, só com cotação.

### Métodos de preço-teto (implementados em `src/lib/valuation.ts`)
- **Bazin**: `DPS 12m / (yield mínimo / 100)`. Uso: pagadoras estáveis (FIIs/blue chips). Conservador.
- **Parisotto / média 5 anos**: `média(DPS anuais últimos 5 anos) / (yield mínimo / 100)`. Uso: suaviza ano fora da curva; exige histórico.
- **Projetivo (Bazin + crescimento)**: `DPS 12m * (1+g) / (yield mínimo / 100)`. Uso: quando crescimento de proventos é previsível; sensível a `g`.
- **Gordon (DDM)**: `DPS 12m * (1+g) / (k-g)`, válido só se `k>g`. Uso: dividendos crescentes; muito sensível a `k` e `g`.
- **Graham**: `sqrt(22.5 * LPA * VPA)`. Uso: ações com lucro/patrimônio positivos; não faz sentido para FII.
- `Todos`: escolhe, por ativo, o método com maior margem (entre os válidos). Comparar e preferir o mais conservador por tipo.

### Cálculo de insumos
- `DPS 12m`: soma dividendos por ação pagos nos últimos 12 meses (fonte: `/market/dividends`).
- `Média 5a`: média simples dos anos com pagamento nos últimos 5 anos (pode ficar indisponível se histórico curto).
- `LPA/VPA`: `/market/fundamentals` (backend, brapi B3).
- `Margem`: `(preço-teto - preço) / preço-teto` (positivo = desconto). Exibida em % com cor.

### Limitações conhecidas / pontos a revisar
- Fundamentos apenas B3 (brapi `defaultKeyStatistics,financialData`). Sem provedor para US/outros.
- Universo “todas as empresas BR” completo não carregado por padrão (rate-limit). Alternativa futura: paginação/lotes ou catálogo B3 local.
- Parisotto usa anos calendário com pagamento (não exatamente 5 anos corridos cheios); DPS 12m usa janela de 365 dias.
- Não há persistência de filtros por usuário.
- “Diferentes formas” hoje = preço-teto R$ + margem %. Pode adicionar toggle desconto R$, upside %, múltiplos.
- Dividendos/FIIs: Graham costuma indisponível; Bazin/Parisotto dependem de DPS.
- Sem testes automatizados da feature; validação feita por `tsc -b`.

### Arquivos-chave
- `src/pages/Ranking.tsx` (UI + fetch universo), `src/lib/valuation.ts` (fórmulas), `src/pages/Dashboard.tsx` (wiring), `src/lib/api.ts` (`listMarketFundamentals`), `src/types.ts`.
