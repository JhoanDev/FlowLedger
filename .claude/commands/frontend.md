# Frontend Rules (Next.js SSG + React + Tailwind v4)

Diretrizes arquiteturais e visuais para a interface do FlowLedger.

## 1. Regras Arquiteturais & Service Layer

- **`"use client"`:** Obrigatório em todas as páginas/componentes (no SSR/SSG
  desktop). Next.js com `output: 'export'`.
- **Imagens:** Use `<img />` nativo ou `<Image unoptimized />`.
- **Composição:** Siga padrão shadcn (composição > props monolíticas).
- **Isolamento de API:** A UI nunca chama `invoke()` direto. Use a camada
  `services/*.ts` que encapsula `invokeTauri()`.
- **Dev Mode Fallback:** Em dev (browser), `invokeTauri` retorna `null` e os
  serviços usam mocks de `mocks/`.

Exemplo de Service:

```ts
export async function getProjects(): Promise<Project[]> {
  const result = await invokeTauri<Project[]>('get_projects');
  return result ?? mockProjects;
}
```

## 2. Design Visual & Cores (Zero Hardcode)

- **Profundidade:** Evite sombras pesadas. Use bordas emissivas inset
  (`box-shadow: inset 0 1px 0 0 rgba(255,255,255,0.05)`) e `backdrop-blur-md`
  para modais.
- **Geometria:** Use estritamente a escala de `--radius` do `globals.css`.
- **Cores Semânticas:** Use apenas classes atreladas a variáveis CSS
  (`bg-background`, `text-muted-foreground`, `border-border`).
- **Contraste:** Sem `#ffffff` puro para textos longos (evitar fadiga visual).

### Uso de Tokens

- **base** (`--work`, `--study`): bordas, ícones, dots indicadores.
- **solid** (`--success-solid`): botões com texto branco (garantia AA).
- **muted** (`--work-muted` + `--work-muted-foreground`): chips/badges
  passivos (parear ambos).

## 3. Animações (Framer Motion)

- **Feedback Tátil:** Elementos clicáveis usam `<Button>` (wrapper de
  `motion.button` com `whileTap={{ scale: 0.97 }}`, sem scale no hover).
- **Presets:** importe de `lib/motion.ts` (`spring`, `duration`, `fadeUp`,
  `stagger`, `popover`).
- **Timer Sem Oscilação:** Use `tabular-nums`. Isole dígitos em contêineres com
  `<AnimatePresence mode="popLayout">` para evitar layout shifts.
- **Transições:** Use `layoutId` para alternar estados visuais suavemente.
- **Cascata:** Stagger transitions para listas com delay e stagger.
- **Acessibilidade:** Desabilite stagger e scale hover se
  `prefers-reduced-motion` estiver ativo.

```tsx
<AnimatePresence mode="popLayout">
  <motion.span key={digit} className="font-mono tabular-nums">
    {digit}
  </motion.span>
</AnimatePresence>
```

## 4. Responsividade & Responsabilidade da UI

- **Grid/Flex Fluido:** Nunca use `min-w` fixo nos cards. Use `min-w-0 flex-1`.
- **Tiling (Layout Adaptativo):** Listas viram carrosséis com
  `flex overflow-x-auto snap-x` em telas muito estreitas.
- **Shell:** `AppShell` vive no layout raiz (não remonta). Sidebar visível
  em `>= md`, recolhível (Ctrl+B); abaixo disso vira gaveta (`TopNav`).
  Páginas renderizam `<AppLayout title subtitle actions>`; para ocupar a
  altura toda em desktop use `lg:h-full` no root da página.
- **Estados Obrigatórios:** Trate `isLoading` (Skeletons com `shimmer`),
  vazio (`EmptyState`) e erro (toast / `FormError`). Nunca deixe a tela vazia.
- **`useAsync`:** stale-while-revalidate — `isLoading` só no primeiro load,
  `refetch` não pisca skeleton (`isRefreshing` separado). Mutações não devem
  ligar o loading global da lista.
- **Containers com scroll + itens recolhíveis:** wrappers `overflow-hidden`
  animados precisam de `shrink-0` (senão o flexbox os encolhe a zero).

## 5. Tipografia & Acessibilidade

- **Fontes:** Geist Sans (UI) + Geist Mono (números, caminhos, IDs).
- **Escala & Tracking:** `tracking-tight` em H1/H2. `text-sm` como padrão.
- **Foco:** `focus-visible:ring-2 focus-visible:ring-ring` em interativos.
- **Hit Targets:** Mínimo 40x40px. Use `aria-label` em botões apenas com
  ícones.
- **Status:** Transmitidos por cor + ícone + texto (nunca apenas cor).
- **Teclado:** `Tab` em ordem visual; `Esc` fecha modais e palettes.

## 6. Formatação, datas & feedback

- **Formatação:** `useFormatters()` (locale do i18n + 12h/24h) e
  `lib/format.ts` (`formatDuration`, `formatHours`, `formatRelativeDate`...).
  Não duplique `formatDuration` em componentes.
- **Datas locais:** `parseLocalDate("YYYY-MM-DD")` e `toLocalISODate(date)`.
  Horários digitados pelo usuário viram `new Date("YYYY-MM-DDTHH:mm:00")`
  (local) → `toISOString()`. Nunca concatene `Z` em hora local.
- **"Agora":** `useNow()` (relógio compartilhado), nunca `Date.now()` no render.
- **Feedback:** `useToast()` para sucesso/erro de ações; `ConfirmDialog` para
  qualquer exclusão. Proibido `alert()`.
- **Plurais:** sufixos `_one`/`_other` do i18next com `count`. Proibido
  montar texto com `.replace()` sobre traduções.
