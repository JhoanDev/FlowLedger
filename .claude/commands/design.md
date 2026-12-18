---
description: "Design system do FlowLedger (estilo Linear/Raycast, tokens de cor, tipografia, radius, densidade, primitivos de components/ui, motion, acessibilidade e checklist de PR). Use ao criar, estilizar ou revisar qualquer tela ou componente."
---

# FlowLedger Design System

Fonte de verdade **visual** da interface do FlowLedger. Arquitetura, dados,
estados e datas ficam em `/frontend`.

## 1. Princípios & Stack

- **Estilo:** Minimal refinado (linha Linear/Raycast). Profundidade via
  contraste de surfaces (`bg-card` vs `bg-background`) e a utility
  `emissive-border` (o `Card` já aplica). Elevação só em camadas flutuantes:
  `shadow-soft` (botões), `shadow-elevated`, `shadow-overlay` (popovers,
  dialogs, toasts). Backdrop de modal: `bg-background/70 backdrop-blur-sm`.
- **Stack:** Next.js (`output: 'export'`), Tailwind v4, Tauri v2, **Motion**
  (`import { motion } from "motion/react"` — o pacote `framer-motion` não está
  instalado), Lucide-react, i18next + react-i18next.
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

*Evite branco/preto puros* para reduzir fadiga visual. Cor nova = variável
nova em `globals.css` (temas `.dark` e `.light`), nunca valor solto.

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
  Toasts via `useToast()` (`providers/toast-provider`), com `action`
  opcional (ex.: "Desfazer").
- **Sessões:** `SessionItem` (`compact` | `detailed`) é a única forma de
  listar sessões (Dashboard, Diário, Projetos).
- **Timer / Modo foco:** `components/activity/focus-stage.tsx` (glow ambiente
  em `--primary`, anel de progresso, dígitos com `AnimatePresence
  mode="popLayout"`, Espaço pausa/retoma).
- **Ações destrutivas:** Sempre `ConfirmDialog tone="destructive"` explicando
  a consequência. Resultado comunicado por toast.
- **Command Palette:** Ctrl+K / Cmd+K, padrão combobox/listbox. Ações que
  abrem uma tela já focada usam `lib/navigation-intent.ts`
  (`useAppNavigate`); busca projetos, tags e datas. Outros atalhos:
  Ctrl+1…7, Ctrl+N, Ctrl+L, `?` (`components/layout/keyboard-shortcuts.tsx`).
- **Mini-Player PiP — planejado, ainda não implementado.** Não existe no
  código nem no `tauri.conf.json`. Especificação para quando for feito:
  janela separada (`alwaysOnTop: true, decorations: false, transparent:
  true`), `~280×80px`, drag region em todo o body (exceto botões). A janela
  nova precisa entrar em `windows` de `capabilities/default.json` (hoje só
  `main`).
- **i18n:** Zero strings hardcoded. Use `t('chave')`. Plurais com os sufixos
  `_one`/`_other` do i18next + `count` (nunca ternários manuais).

## 5. Layout de Tela & Rolagem (desktop)

**Regra:** em desktop, **nenhuma aba/página rola**. O conteúdo ocupa toda a
área disponível (janela menos titlebar, sidebar e header da página), sem sobra
vazia e sem barra de rolagem na página. Se uma região tem mais conteúdo do que
cabe, **só ela rola por dentro** (lista, tabela, feed, painel), nunca a página.

- **Aproveite todo o espaço:** a página nunca termina antes da base da janela.
  Reparta a altura com `flex-1`/`fr` entre os blocos (gráficos, heatmap,
  listas e calendário crescem até preencher), em vez de altura fixa que deixa
  vão embaixo. Gráficos SVG medem o próprio container com
  `hooks/use-element-size.ts` e desenham em 1:1.
- **Root da página preenche o `AppLayout`:** use `h-full` no root a partir do
  container variant em que o layout vira multi-coluna (ex.: `@4xl:h-full`;
  veja `app/logbook/page.tsx`). Container variants, não `md:`/`lg:`, porque
  medem a largura realmente disponível (janela menos sidebar).
- **A cadeia de altura não pode quebrar:** todo ancestral flex/grid entre o
  root e a região rolável leva `min-h-0` (e `min-w-0` na horizontal). Sem
  isso o filho cresce além da tela e a página rola.
- **Padrão da região rolável:** o card é `flex flex-col min-h-0`; cabeçalho e
  rodapé do card `shrink-0`; a lista é `min-h-0 flex-1 overflow-y-auto`.
  Nunca `overflow-y-auto` no root da página nem em wrappers de layout.
- **Sem alturas rígidas:** não use `h-[NNNpx]` nem `min-h-[NNrem]` grande para
  "encher" a tela. Um piso (`min-h-*`) só é aceitável se couber na janela
  mínima (960×600) com titlebar e header já descontados.
- **Exceção — janela estreita:** abaixo do container variant de desktop (preview
  web, janela muito estreita) o layout empilha e a rolagem do `AppLayout`
  vira rede de segurança. Não projete nenhuma tela dependendo dela em desktop.

```tsx
// ✅ página que enche a tela; só a lista rola
<AppLayout title={t("x.title")}>
  <div className="grid grid-cols-1 gap-4 @4xl:h-full @4xl:grid-cols-2">
    <Card className="flex min-h-0 flex-col">
      <header className="shrink-0">...</header>
      <ul className="min-h-0 flex-1 overflow-y-auto">...</ul>
    </Card>
  </div>
</AppLayout>

// ❌ a página inteira rola / sobra vão no fim
<div className="h-[640px] overflow-y-auto">...</div>
```

## 6. Motion, Microinterações & Acessibilidade

- **Presets (`lib/motion.ts`):** use `spring.snappy`/`spring.gentle`,
  `duration.fast|base|slow` (150–250ms), `ease`, `fadeIn`, `fadeUp`,
  `stagger()`, `pageTransition`, `popover`. Não invente durações ad hoc.
- **Feedback tátil:** tudo que é clicável usa `<Button>` (`motion.button` com
  `whileTap={{ scale: 0.97 }}`). Sem `scale` no hover; hover com
  `transition-colors duration-150`. `layoutId` para indicadores.
- **Timer sem oscilação:** `tabular-nums` e cada dígito isolado:

```tsx
<AnimatePresence mode="popLayout">
  <motion.span key={digit} className="font-mono tabular-nums">
    {digit}
  </motion.span>
</AnimatePresence>
```

- **Reduced motion:** global via `<MotionConfig reducedMotion="user">`
  (`providers/motion-provider.tsx`) + media query em `globals.css`. Loops
  (glow) checam `useReducedMotion()`. Sem stagger nem scale com reduced motion.
- **Timer inativo:** Desaturar via opacity (não mudar a cor original).
- **Acessibilidade:**
  - Foco visível sempre: `focus-visible:ring-2 focus-visible:ring-ring`.
  - Hit targets mínimos de 40×40px. Exceção: `Button size="icon-sm"` (32px)
    só para ações secundárias inline (navegar mês, salvar/cancelar edição
    inline).
  - Botão só com ícone sempre tem `aria-label` traduzido.
  - Status via cor + ícone + texto (nunca apenas cor).
  - Keyboard: `Tab` em ordem visual; `Esc` fecha modais/palette.

## 7. Estrutura de Pastas

```text
app/            # uma pasta por rota (page.tsx), layout.tsx, globals.css
components/     # ui/ (primitivos), layout/ (AppShell, AppLayout, titlebar),
                # activity/, dashboard/, goals/, logbook/, projects/,
                # sessions/, command-palette/, stats/
hooks/          # use-async, use-now, use-formatters, timers, useGoals/useStats/useLogbook
lib/            # utils (cn), motion, format (Intl, ordem de data pela config), i18n, navigation-intent
providers/      # motion, i18n, settings, toast, session, command-palette
services/       # invokeTauri + mocks (mock só no navegador)
mocks/          # dados fake do navegador
locales/        # en.ts, pt-BR.ts
types/          # index.ts (espelha as structs Rust)
```

## 8. Checklist de PR

- [ ] Zero cor hardcoded.
- [ ] Zero string hardcoded em UI (traduzidas via `t()`).
- [ ] `tabular-nums` em timers e contadores.
- [ ] `focus-visible:ring-*` em todo elemento interativo.
- [ ] Loading, vazio e erro tratados (ver `/frontend`).
- [ ] Datas `YYYY-MM-DD` via `parseLocalDate`/`toLocalISODate` (nunca
      `new Date("YYYY-MM-DD")` nem `toISOString()` para o dia local).
- [ ] Sem `Date.now()` no render: use `useNow()`.
- [ ] Testado na janela mínima do app (960×600) e em tela larga.
- [ ] Desktop sem rolagem na página: a tela enche a janela e só regiões
      internas (listas, painéis) rolam (seção 5).
- [ ] Versão sincronizada nos 3 arquivos (`package.json`, Cargo, tauri.conf)
      se for release.
