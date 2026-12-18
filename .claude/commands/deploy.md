---
description: "Versionamento (3 arquivos em sync), release automática pelo release.yml, preview no GitHub Pages e checklist pré-release do FlowLedger. Use ao bumpar versão, preparar merge na main ou mexer nos workflows de CI."
---

# Deploy & Release Rules

Diretrizes para versionamento, release e deploy do FlowLedger.

## 1. Regra Geral

**Nunca execute builds.** Apenas o desenvolvedor roda manualmente. Não execute
`npm run build`, `npm run build:pages`, `npm run tauri build`,
`npx tauri build` ou `cargo build --release`.

## 2. Versionamento (3 Arquivos em Sync)

Toda alteração de versão deve atualizar os 3 arquivos simultaneamente:

- `package.json` → `version`
- `src-tauri/Cargo.toml` → `version`
- `src-tauri/tauri.conf.json` → `version`

**SemVer:**

- `PATCH`: bugfixes e pequenos ajustes visuais.
- `MINOR`: novas features e melhorias.
- `MAJOR`: quebras de compatibilidade no DB/schema ou estrutura.

## 3. Release Automática (`.github/workflows/release.yml`)

- **Gatilho:** todo push na `main`.
- Lê a versão de `src-tauri/tauri.conf.json` e roda `tauri-action`, que
  compila Linux (`ubuntu-22.04`), macOS (arm64 e x64) e Windows, e publica a
  release **`v{version}`** (não é rascunho) criando a tag sozinha.
- **Consequências:**
  - Não crie tags à mão (`git tag`): a action cria.
  - Nunca leve código para a `main` sem bumpar a versão: o push tentaria
    publicar de novo numa `v{version}` que já existe.
  - Linux roda obrigatoriamente em `ubuntu-22.04` (compatibilidade de
    glibc/webkit). Não troque por `ubuntu-latest`.

## 4. GitHub Pages (Web Preview, `.github/workflows/pages.yml`)

- Roda no push da `main` com `GITHUB_PAGES=true` (equivale ao script
  `npm run build:pages`) e publica `out/`.
- Roda no navegador, sem Tauri: `invokeTauri` retorna `null` e o frontend usa
  **obrigatoriamente os mocks** (`mocks/`). Este é, com o `npm run dev`, o
  único lugar onde mocks aparecem — no desktop o mock nunca é usado.

## 5. Dependências do Sistema & Build (Referência — não execute)

Ubuntu 22.04 / Pop!_OS:

```bash
sudo apt-get update && sudo apt-get install -y \
  libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev \
  patchelf libgtk-3-dev libsoup-3.0-dev libjavascriptcoregtk-4.1-dev
```

Comandos de build (só o desenvolvedor):

```bash
npm ci                                    # Dependências JS
npm run build                             # Static export (Next.js -> /out)
cd src-tauri && cargo build --release     # Compila Rust
npx tauri build                           # Empacota desktop (.deb, .AppImage)
```

| Plataforma | Formato | Path Relativo |
| :--- | :--- | :--- |
| Linux | `.deb`, `.AppImage` | `src-tauri/target/release/bundle/` |
| macOS | `.dmg`, `.app` | `src-tauri/target/release/bundle/macos/` |
| Windows | `.msi`, `.exe` | `src-tauri/target/release/bundle/nsis/` |

## 6. Checklist Pré-Merge na `main`

1. Versão nova (ainda sem release `v{version}`) nos 3 arquivos
2. `cargo check`, `npx tsc --noEmit` e `npm run lint` sem erros
3. `rtk cargo test --manifest-path src-tauri/Cargo.toml` passando
4. Testar migração e import/export do banco (se o schema mudou)

## 7. Ícones

- **Geração de Ícones:** `tauri icon public/flowledger-mark-light.svg`
