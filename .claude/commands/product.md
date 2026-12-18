---
description: "Visão geral do FlowLedger (produto, stack, fluxo de dados, providers, shell, tipos TS, ciclo da sessão, hooks, services e arquivos críticos). Use como ponto de partida antes de uma tarefa que cruza frontend e backend ou quando não souber onde algo vive."
---

# FlowLedger Product Context

Visão geral do produto, arquitetura e tipos.

## 1. O que é & Stack

- **FlowLedger:** App desktop local-first de produtividade. Diferencia
  **TRABALHO** (projetos) de **ESTUDO** (tags). Sem cloud, dados em SQLite.
  O repositório ainda se chama FlowState (nome antigo do app).
- **Stack:** Tauri v2, Rust (rusqlite), Next.js 16 (static export), React 19,
  Tailwind v4, Motion (`motion/react`), Lucide React, i18next, Geist Sans/Mono.
- **Docs de produto:** `docs/REQUIREMENTS.md` (requisitos `RF-*`),
  `docs/ROADMAP.md`, `docs/TEST_PLAN_*.md` (casos `TC-*` por domínio).

## 2. Fluxo de Dados

```text
UI Component → Hook → services/*.ts → invokeTauri<T>() → Rust commands → SQLite
```

- A UI nunca chama `invoke()` diretamente.
- **Mock só no navegador** (`npm run dev`, GitHub Pages): services usam
  `mocks/` com 300ms de delay simulado. No desktop, erro do Rust chega à UI.
  Padrão em `/frontend`.

## 3. Providers & Shell

Árvore de providers (`app/layout.tsx`):

```text
MotionProvider → I18nProvider → SettingsProvider → ToastProvider
  → SessionProvider → CommandPaletteProvider → GlobalLoader + TrayBridge + AppShell
```

- `MotionProvider`: `<MotionConfig reducedMotion="user">`.
- `SessionProvider` (`useActiveSession`, `useSessionClock`): estado do timer
  global, persistência da sessão em andamento (checkpoints, recuperação após
  fechar), tempo de pausa, notificação de fase do Pomodoro. `TrayBridge`
  liga bandeja/atalho global (Ctrl+Alt+P) a ele.
- `SettingsProvider` (`useSettings`): aplica `.light`/`.dark` no `<html>` e
  muda o idioma.

Shell (`components/layout/app-shell.tsx`):

```text
AppShell (flex h-screen, não remonta entre rotas)
├── Sidebar (≥ md; recolhível com Ctrl/Cmd+B, estado em localStorage)
├── Gaveta (< md, só no preview web; Esc ou clique fora fecha)
└── coluna → Titlebar (decorations: false) + TopNav (< md) + outlet animado
             └── páginas: <AppLayout title subtitle actions>
```

Janela desktop: 1280×800, mínimo 960×600 (`src-tauri/tauri.conf.json`).

## 4. Tipos TypeScript (`types/index.ts`)

Mapeiam 1:1 com structs Rust.

```ts
type SessionType = "WORK" | "STUDY";
type TimerMode = "PROGRESSIVE" | "POMODORO";
type PomodoroPhase = "WORK" | "SHORT_BREAK" | "LONG_BREAK";
type SessionStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED";
type ThemeOption = "light" | "dark" | "system";
type LanguageOption = "en" | "pt";
type TimeFormatOption = "12h" | "24h";
type DateFormatOption = "US" | "BR";

// Entidades SQLite
Project    → { id, name, color, archived, createdAt }
Tag        → { id, name, color, createdAt }
Session    → { id, type, projectId, timerMode, status,
               plannedDurationSeconds, durationSeconds, startedAt,
               finishedAt, rating (1-5), notes, createdAt, pauseSeconds }
WeeklyGoal → { id, type, label, targetHours, projectId, tagId,
               currentHours (computed), weekStart, createdAt }
AppSettings → { theme, language, timeFormat, dateFormat, strictModeDefault,
               notificationsEnabled }

// View Types (Computados/Helpers)
ActivityEntry        → Session + projectName, projectColor, tags (+ timerMode)
PeriodStats          → tela /stats (weekly, hourly, duration buckets, rankings)
SessionWithRelations → Session + project? + tags
DashboardStats       → workHours, workTrend, studyHours, studyTrend, streaks...
HeatmapDay           → { date, totalSeconds, sessionCount, intensity }
```

## 5. Ciclo da Sessão & Hooks

Ciclo da tela de sessão (`app/session/page.tsx`):

```text
IDLE → ACTIVE → REVIEW → (navega para /)
```

*Strict mode:* entra em fullscreen em ACTIVE, sai em REVIEW/IDLE.

### Hooks

- `useSessionTimer` (`use-session-timer.ts`): timer progressivo
  (`{ seconds, formattedTime, isActive, start, pause, resume, stop }`).
  `formattedTime` omite horas se `< 1h`.
- `usePomodoroTimer` (`use-pomodoro-timer.ts`): ciclos WORK / SHORT_BREAK /
  LONG_BREAK (`workSeconds`, `shortBreakSeconds`, `longBreakSeconds`,
  `cyclesBeforeLongBreak`); chama `onFinish(totalWorkSeconds)`.
- `useAsync` (`use-async.ts`): `{ data, isLoading, isRefreshing, error,
  refetch }` (stale-while-revalidate).
- `useNow` (`use-now.ts`): relógio compartilhado — use no lugar de
  `Date.now()` no render.
- `useFormatters` (`use-formatters.ts`): formatadores com locale do i18n e
  12h/24h.
- `useGoals` (`useGoals.ts`): `{ goals, history, summary, isLoading, error,
  addGoal, editGoal, removeGoal, copyPreviousWeek, refreshGoals }`.
- `useStats` (`useStats.ts`): `{ streakInfo, consistencyDays, isLoading,
  error, refreshStats }`.
- `useLogbook` (`useLogbook.ts`): dados do calendário e sessões por dia.
- `useSettings` (`settings-provider.tsx`): `{ settings, updateSetting }`.
- `useCommandPalette` (`use-command-palette.ts`): `{ isOpen, toggle }`.
- `useToast` (`toast-provider.tsx`): `toast.success(...)` / `toast.error(...)` /
  `toast({ ..., action })`.

## 6. Padrões de Services

Siga o padrão do arquivo que está editando:

- **Funções exportadas:** `sessions.ts`, `projects.ts`, `tags.ts`,
  `dashboard.ts`, `settingsService.ts`, `logbookService.ts`.
- **Namespace:** `goalsService = { ... }` e `statsService = { ... }`.
- **Arquivo novo:** funções exportadas, nome em kebab-case (`services/foo.ts`).

## 7. Locais Críticos

- `app/globals.css` — CSS vars de cor, `@theme` do Tailwind, utilities.
- `types/index.ts` — Todos os tipos TS.
- `services/tauri.ts` — Helper central `invokeTauri<T>()` e `isTauri()`.
- `components/layout/app-shell.tsx` — Shell, sidebar; `keyboard-shortcuts.tsx` — atalhos.
- `lib/navigation-intent.ts` — abrir uma tela já focada (projeto, dia, sessão).
- `src-tauri/src/tray.rs` — bandeja e atalho global.
- `lib/motion.ts` — Presets de animação.
- `providers/settings-provider.tsx` — Tema, idioma e `useSettings()`.
- `src-tauri/src/lib.rs` — Plugins e registro dos comandos Tauri.
- `src-tauri/src/database/migrations.rs` — Schema SQL (fonte de verdade).
- `src-tauri/src/database/mod.rs` — `init_db`, migrações de dados, banco legado.
- `locales/en.ts` / `locales/pt-BR.ts` — Traduções.
