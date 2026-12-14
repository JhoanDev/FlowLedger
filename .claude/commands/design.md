# FlowLedger Design System

Fonte de verdade visual e arquitetural da interface do FlowLedger.

## 1. Princípios & Stack

- **Estilo:** Minimal refinado (linha Linear/Raycast). Profundidade via
  contraste de surfaces (`bg-card` vs `bg-background`) e bordas emissivas
  inset. Elevação só em camadas flutuantes: `shadow-soft` (botões),
  `shadow-elevated`, `shadow-overlay` (popovers, dialogs, toasts).
- **Stack:** Next.js App Router (`output: 'export'`), Tailwind v4, Tauri v2,
  Framer Motion, Lucide-react, i18next + react-i18next.
- **RSC & Client:** `"use client"` em interativos. Buscas async priorizam
  `<Suspense fallback={<Skeleton />}>`.
- **Assets:** Tag `<img />` ou `<Image unoptimized />` (compatibilidade Tauri).

## 2. Cores & Tokens (`globals.css`)

**Zero cor hardcoded** no JSX. Use apenas utilities Tailwind vinculadas às vars:

```tsx
// ✅ correto
<button className="bg-primary text-primary-foreground" />
<Badge className="bg-work-muted text-work-muted-foreground" />

// ❌ proibido
<button className="bg-violet-600 text-white" />
<p className="text-gray-500" />
```

### Classes & Tons

- **base** (`--work`, `--study`): bordas, ícones, dot indicators. Sem fill.
- **solid** (`--success-solid`): fill de botão com texto branco (WCAG AA).
- **muted** (`--work-muted` + `--work-muted-foreground`): chips/badges
  passivos. Sempre parear ambos.

*Evite branco/preto puros* para reduzir fadiga visual. Foco visível sempre
via `focus-visible:ring-2`.

## 3. Tipografia, Spacing & Radius

- **Fontes:** Geist Sans (UI geral) + Geist Mono (tabular-nums, IDs, paths).
- **Tabular-nums:** Obrigatório em timer, contadores, durations e metas.
- **Escala tipográfica (tokens em `@theme`):** `text-display` (36px),
  `text-title` (22px, H1 de página), `text-heading` (14px, títulos de card),
  `text-caption` (11px). Corpo `text-sm`; secundário `text-[13px]`/`text-xs`.
  Nunca abaixo de 10px.
- **Headings:** `tracking-tight` em H1/H2 e `font-semibold` (não bold puro).
- **Radius (`--radius: 0.5rem`):** `rounded-sm` (4px, badges), `rounded-md`
  (8px, botões/inputs), `rounded-lg` (12px, cards), `rounded-xl` (16px,
  modais/palette).
- **Densidade:** Botão/input padrão `h-10`; cards `p-4` (`xl:p-5`).
  Espaço entre blocos: `gap-3`/`gap-4` (`xl:gap-4`/`xl:gap-6`).
- **`cn()` conhece os tokens custom** (`lib/utils.ts`). Ao criar um token
  novo de tamanho/sombra/easing, registre-o no `extendTailwindMerge`.

## 4. Componentes Especiais & Estrutura

- **Shell persistente:** `AppShell` (layout raiz) monta titlebar própria
  (Tauri `decorations: false`), sidebar recolhível (Ctrl+B, persistida) e o
  outlet animado. Páginas usam `<AppLayout title subtitle actions>`.
- **Primitivos (`components/ui/`):** `Button` (variants incl. `subtle`,
  `loading`), `Card` (`interactive`), `Dialog`/`ConfirmDialog` (portal, foco
  preso, Esc), `SegmentedControl` (radiogroup com setas), `Switch`,
  `Tooltip`, `Field`/`FormError`, `EmptyState`, `Kbd`, `BrandMark`.
  Toasts via `useToast()` (`providers/toast-provider`).
- **Sessões:** `SessionItem` (`compact` | `detailed`) é a única forma de
  listar sessões (Dashboard, Diário, Projetos).
- **Timer / Modo foco:** `components/activity/focus-stage.tsx` (glow ambiente
  em `--primary`, anel de progresso, dígitos com `AnimatePresence
  mode="popLayout"`, Espaço pausa/retoma).
- **Ações destrutivas:** Sempre `ConfirmDialog tone="destructive"` explicando
  a consequência. Resultado comunicado por toast.
- **Command Palette:** Ctrl+K / Cmd+K, padrão combobox/listbox. Ações que
  abrem a Sessão usam `lib/session-intent.ts`.
- **Mini-Player PiP:** Janela separada (`alwaysOnTop: true, decorations: false,
  transparent: true`), `~280×80px`, drag region em todo o body (exceto botões).
- **i18n:** Zero strings hardcoded. Use `t('chave')`. Plurais via
  `Intl.PluralRules` ou ICU MessageFormat (nunca ternários manuais).

## 5. Motion, Microinterações & Acessibilidade

- **Presets (`lib/motion.ts`):** use `spring.snappy`/`spring.gentle`,
  `duration.fast|base|slow` (150–250ms), `fadeUp`, `stagger()`,
  `popover`. Não invente durações ad hoc.
- **Transições:** `transition-colors duration-150` em hover; sem `scale` no
  hover de botões (apenas `whileTap`); `layoutId` para indicadores.
- **Reduced motion:** global via `<MotionConfig reducedMotion="user">` +
  media query em `globals.css`. Loops (glow) checam `useReducedMotion()`.
- **Timer inativo:** Desaturar via opacity (não mudar a cor original).
- **Acessibilidade:**
  - Desabilite stagger e scale hover se `prefers-reduced-motion` ativo.
  - Hit targets mínimos de 40x40px desktop.
  - Status via cor + ícone + texto (nunca apenas cor).
  - Keyboard: `Tab` em ordem visual; `Esc` fecha modais/palette.

## 6. Estrutura de Pastas

```text
/app/                  # globals.css, layout, rotas i18n
/components/           # ui/ (primitivos), dashboard/, logbook/, activity/
/hooks/                # use-async (SWR), use-now, use-formatters, timers
/lib/                  # utils (cn), motion, format (Intl), session-intent
/services/             # Chamadas invokeTauri + mock fallbacks
/types/                # db.ts, dto.ts
```

## 7. Checklist de PR

- [ ] Zero cor hardcoded.
- [ ] Zero string hardcoded em UI (traduzidas via `t()`).
- [ ] `tabular-nums` em timers e contadores.
- [ ] `focus-visible:ring-*` em todo elemento interativo.
- [ ] Datas `YYYY-MM-DD` via `parseLocalDate`/`toLocalISODate` (nunca
      `new Date("YYYY-MM-DD")` nem `toISOString()` para o dia local).
- [ ] Sem `Date.now()` no render: use `useNow()`.
- [ ] Testado em 320px de largura (tiling-friendly).
- [ ] Versão sincronizada nos 3 arquivos (`package.json`, Cargo, tauri.conf)
      se for release.
