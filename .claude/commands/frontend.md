---
description: "Arquitetura do frontend do FlowLedger (Next.js static export, services e invokeTauri, mocks só no navegador, useAsync, estados obrigatórios, shell, datas, formatação e feedback). Use ao criar ou alterar código em app/, components/, hooks/, services/, providers/ ou lib/."
---

# Frontend Rules (Next.js SSG + React + Tailwind v4)

Arquitetura, dados e comportamento da interface do FlowLedger. Regras visuais
(cores, tokens, tipografia, motion, acessibilidade, checklist de PR) ficam em
`/design` — não repita aqui.

## 1. Regras Arquiteturais

- **`"use client"`** em todas as páginas e componentes. Next.js com
  `output: 'export'`: nada de SSR, Server Components, route handlers, nem
  `<Suspense>` para buscar dados.
- **Imagens:** `<img />` nativo ou `<Image unoptimized />`.
- **Composição:** padrão shadcn (composição > props monolíticas). Reuse os
  primitivos de `components/ui/` antes de criar novos.
- **Arquivos novos em kebab-case** (`use-foo.ts`, `foo-bar.tsx`,
  `services/foo.ts`) e services exportando funções. `useGoals.ts`,
  `goalsService.ts`, `statsService.ts` etc. são legado: siga o padrão do
  arquivo ao editá-lo, mas não renomeie sem pedir.

## 2. Service Layer & Mocks

Fluxo: componente → hook → `services/*.ts` → `invokeTauri<T>()` → command
Rust. A UI nunca chama `invoke()` direto.

**Mock só no navegador.** Fora do Tauri (`npm run dev`, GitHub Pages) o
service usa `mocks/` com delay simulado. No desktop o mock nunca é usado: se o
command devolver `Err`, a Promise rejeita e o erro chega à UI. Falha no
desktop jamais pode parecer sucesso.

Padrão para services (decida pelo ambiente **antes** de chamar, para que
commands sem retorno não fiquem ambíguos):

```ts
import { invokeTauri, isTauri } from "@/services/tauri";

export async function getProjects(): Promise<Project[]> {
  if (!isTauri()) {
    // Navegador: mock com delay simulado
    await new Promise((r) => setTimeout(r, SIMULATED_DELAY));
    return mockProjects.filter((p) => !p.archived);
  }
  // Desktop: um Err do Rust rejeita a Promise
  return invokeTauri<Project[]>("get_projects");
}
```

Na UI:

- **Leitura:** `useAsync` captura a rejeição em `error`; renderize o estado de
  erro (nunca uma lista vazia como se não houvesse dados).
- **Mutação:** `try/catch` → `toast.error(t("..."))` com título traduzido; a
  mensagem do Rust (em inglês) pode ir como descrição. Sucesso →
  `toast.success(t("..."))`.

> `invokeTauri` rejeita com `BackendError` quando o command devolve `Err`
> (ou fora do Tauri); por isso cada service decide com `isTauri()` antes.

## 3. Estados Obrigatórios & `useAsync`

- Trate sempre: **loading** (Skeleton com `shimmer`), **vazio**
  (`EmptyState`) e **erro** (toast / `FormError`). Nunca deixe a tela vazia.
- **`useAsync`** é stale-while-revalidate: `isLoading` só no primeiro load;
  `refetch` não pisca skeleton (`isRefreshing` separado). Mutações não devem
  ligar o loading global da lista.

## 4. Shell & Layout

- **`AppShell`** vive no layout raiz (não remonta entre rotas): titlebar
  própria (`decorations: false`), sidebar em `>= md` recolhível com
  Ctrl/Cmd+B (estado em `localStorage`) e outlet animado. Abaixo de `md` a
  sidebar vira gaveta (`TopNav`) — na prática só no preview web, porque a
  janela desktop tem mínimo de 960×600.
- **Páginas** renderizam `<AppLayout title subtitle actions>`.
- **Sem rolagem de página no desktop:** use `<AppLayout fit>`. A variante
  `desktop:` (`globals.css`: ≥ 58rem × 32rem, a janela mínima do app é
  960×600) trava a área na altura visível; o root da página reparte essa
  altura (`desktop:min-h-0`, linhas `minmax(0,1fr)`, cards `h-full min-h-0`) e
  o que não couber rola **dentro do card** (`overflow-y-auto`), nunca a
  página. Em desktop as colunas lado a lado dependem de `desktop:`, não só de
  `@4xl:` (na janela mínima o container tem ~848px, abaixo de `@4xl`). Abaixo
  de desktop (preview web estreito/baixo) a página empilha e rola normal.
  Botão de ação de formulário que rola fica em rodapé fixo fora da área rolável.
- **Grid/flex fluido:** nunca `min-w` fixo em cards; use `min-w-0 flex-1`.
- **Containers com scroll + itens recolhíveis:** wrappers `overflow-hidden`
  animados precisam de `shrink-0` (senão o flexbox os encolhe a zero).

## 5. Formatação, Datas & Feedback

- **Formatação:** `useFormatters()` (locale do i18n + 12h/24h) e
  `lib/format.ts` (`formatDuration`, `formatHours`, `formatRelativeDate`...).
  Não duplique `formatDuration` em componentes.
- **Datas locais:** `parseLocalDate("YYYY-MM-DD")` e `toLocalISODate(date)`.
  Horários digitados pelo usuário viram `new Date("YYYY-MM-DDTHH:mm:00")`
  (local) → `toISOString()`. Nunca concatene `Z` em hora local.
- **"Agora":** `useNow()` (relógio compartilhado), nunca `Date.now()` no render.
- **Feedback:** `useToast()` para sucesso/erro de ações; `ConfirmDialog` para
  qualquer exclusão. Proibido `alert()`.
- **i18n:** zero string fixa; `t("chave")` com textos em `locales/en.ts` e
  `locales/pt-BR.ts`. Plurais com sufixos `_one`/`_other` do i18next e
  `count`. Proibido montar texto com `.replace()` sobre traduções.
