# CLAUDE.md

Guidance for AI assistant in this repository.

**Produto:** FlowLedger — app desktop local-first de produtividade (WORK por
projetos, STUDY por tags). A pasta/repositório ainda se chama FlowState (nome
antigo); no código, na UI e nos docs use sempre **FlowLedger**.

## Regra Geral

**Nunca execute builds.** Não rode `npm run build`, `npm run build:pages`,
`npm run tauri build`, `npx tauri build` nem `cargo build --release`. Apenas
o desenvolvedor executa, manualmente.

## Commands

```bash
# Frontend dev (mock data, no Tauri)
npm run dev

# Desktop app dev (Tauri + Next.js hot-reload)
npm run tauri dev

# Verificação (pode rodar)
npx tsc --noEmit
npm run lint
cd src-tauri && cargo check
rtk cargo test --manifest-path src-tauri/Cargo.toml   # ou: npm test

# Build — NÃO execute (só o desenvolvedor, manualmente)
npm run build
npm run tauri build
```

## Architecture

Local-first desktop app: Tauri v2 (Rust backend) + Next.js (static export).
No server or cloud. Data resides in a single SQLite file (`flowledger.db`).

```text
UI → services/*.ts → invokeTauri() → #[tauri::command] (Rust) → SQLite
```

- **Invariant:** UI never calls `invoke()` directly. Calls go through
  `services/tauri.ts → invokeTauri<T>()`.
- **Mock só no navegador:** fora do Tauri (`npm run dev`, GitHub Pages) os
  services usam `mocks/`. No desktop o mock nunca é usado: se o command
  falhar, o erro chega à UI (toast / `FormError`) — falha nunca pode parecer
  sucesso. Padrão em `/frontend`.
- **Next.js:** Configured with `output: 'export'`. Never use server-side
  features or Next.js image optimization (breaks static build).

## Frontend Rules

- **Use `"use client"`** on all pages/components (no SSR, no `<Suspense>`
  for data).
- **Semantic colors:** No hex/Tailwind colors. Use CSS variable classes
  (e.g., `bg-background`, `text-muted-foreground`, `border-border`).
- **Use `cn()`** (clsx + tailwind-merge) for all className merging.
- **Animations:** library is `motion` — `import { motion } from "motion/react"`.
  Never `framer-motion` (not installed). Presets from `lib/motion.ts`.
  Clickable components use `<Button>` (`motion.button` wrapper with tap
  scale). Timers use `tabular-nums` and `<AnimatePresence>` per digit.
- **Mandatory states:** load data with `useAsync` + Skeleton; handle empty
  (`EmptyState`) and error (toast / `FormError`) explicitly.
- **Images:** Use native `<img />` or `<Image unoptimized />`.
- **New files:** kebab-case (`use-foo.ts`, `foo-bar.tsx`).

## Backend Rules (Rust)

Commands in `src-tauri/src/commands/` (one file per domain).
`lib.rs` registers plugins, initializes DB via `setup()`, defines commands in
`generate_handler![]`. `main.rs` only calls `app_lib::run()`.

**Inviolable rules:**

1. **No panics:** commands return `Result<T, String>`. Never use `.unwrap()`
   or `.expect()` in app code (allowed inside `#[cfg(test)]`).
2. **Async:** commands that touch DB or disk use `#[tauri::command(async)]`
   (otherwise they run on the UI thread and freeze the window).
3. **IPC Structs:** `#[serde(rename_all = "camelCase")]` on all shared structs.
4. **Database:** SQL must use parameterized inputs (`rusqlite::params![]`).
5. **DB access:** Use `DbPool` (`Mutex<Connection>`). Lock with `.lock()`,
   propagate errors, release ASAP.

**Naming:**

- Output (to UI): `Serialize` + `rename_all = "camelCase"`.
- Input (from UI): `Deserialize` + `Input` suffix (e.g., `SaveSessionInput`).
- Relations/Refs: `*Ref` suffix (e.g., `SessionProjectRef`).

**Command Checklist:**

1. Struct in `models/<domain>.rs`
2. Logic in `fn <name>_inner(conn: &Connection, ...) -> Result<T, String>`
   in `commands/<domain>.rs`; the `#[tauri::command(async)]` only locks and
   delegates
3. Tests in the same file (`#[cfg(test)] mod tests`) — see `/test-backend`
4. Register in `lib.rs`
5. Add method in `services/<domain>.ts` (Tauri → `invokeTauri`; browser → mock)
6. If new plugin: add cap in `src-tauri/capabilities/default.json`
7. Schema change: migration in `migrations.rs` — see `/database`

## Database Schema

Managed via idempotent migrations. Source of truth:
`src-tauri/src/database/migrations.rs`.

```text
projects ──────< sessions >────── session_tags >────── tags
                                       │
weekly_goals                      settings (key-value)
```

- `sessions.status`: `ACTIVE → PAUSED → ACTIVE → COMPLETED / CANCELLED`
- `sessions.type`: `WORK` or `STUDY`
- Booleans: stored as `INTEGER` `0`/`1`. Convert on read.
- PRAGMAs: WAL mode and foreign keys enabled on open.

## Testing (Backend only)

Testes unitários existem apenas no Rust. Sem testes frontend.

**Regra:** ao adicionar ou modificar um `#[tauri::command]`, adicione testes
para a lógica interna no mesmo arquivo (`#[cfg(test)] mod tests`).

- Lógica vai em funções privadas
  `fn <nome>_inner(conn: &Connection, ...) -> Result<T, String>`
- Commands são wrappers finos que fazem lock e delegam
- Testes usam `Connection::open_in_memory()` + migrations reais (sem mocks)
- Nomes seguem os planos em `docs/TEST_PLAN_*.md`
  (`TC-S01-A01` → `tc_s01_a01_<descrição>`)
- `stats.rs` ainda não segue o padrão: ao alterar um command dele, extraia o
  `_inner` e adicione testes

```bash
# Rodar todos os testes Rust
rtk cargo test --manifest-path src-tauri/Cargo.toml
```

Use `/test-backend` para ver o padrão completo com exemplos.

## Slash Commands

Use estes comandos para carregar contexto detalhado antes de trabalhar:

| Comando | Quando usar |
| :--- | :--- |
| `/product` | Ponto de partida: produto, fluxo de dados, shell, hooks e locais críticos. |
| `/frontend` | Arquitetura e dados em `app/`, `components/`, `hooks/`, `services/`. |
| `/design` | Visual: tokens de cor, tipografia, motion, acessibilidade, checklist de PR. |
| `/backend` | Trabalhar em `src-tauri/src/` — commands Rust, models, DbPool. |
| `/database` | Alterar schema, migrations e entender mapeamento TS↔SQLite. |
| `/deploy` | Bumpar versão, release automática e preview no GitHub Pages. |
| `/test-backend` | Escrever ou rodar testes unitários Rust (padrão + exemplos). |

Cada assunto tem **um** guia dono: não copie regras entre guias, referencie.
Após mudanças significativas, atualize o guia correspondente somente se o
conteúdo ficou desatualizado (ex: novo command IPC, coluna no schema, novas
regras visuais ou padrão Rust). Não atualize por mudanças pontuais de código.

## Versioning, Release & i18n

**A cada mudança de funcionalidade ou correção de bug, bump a versão**
**nos 3 arquivos:**

- `package.json` → campo `version`
- `src-tauri/Cargo.toml` → campo `version`
- `src-tauri/tauri.conf.json` → campo `version`

SemVer: `PATCH` para bugfixes/ajustes visuais, `MINOR` para novas
features, `MAJOR` para breaking changes no schema do banco.

- **Release automática:** todo push na `main` roda `release.yml`, que publica
  a release e cria a tag `v{version}` lendo o `tauri.conf.json`. Não crie
  tags à mão e nunca leve código à `main` sem bump. Detalhes em `/deploy`.
- **i18n:** Locales in `locales/en.ts`, `locales/pt-BR.ts`. Setup in
  `lib/i18n.ts` and `providers/i18n-provider.tsx`. Do not hardcode strings.
  Plurals via i18next `_one`/`_other` + `count`.

## Commits

- Conventional Commits: `tipo(escopo): resumo` (ex.: `feat(ui): ...`,
  `fix(sessions): ...`, `chore: ...`).
- Nunca adicione `Co-Authored-By` nos commits.
