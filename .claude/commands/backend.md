---
description: "Regras do backend Rust do FlowLedger (Tauri v2, commands async, Result sem panics, DbPool, SQL parametrizado, padrões rusqlite, models e naming). Use ao criar ou alterar código em src-tauri/src/."
---

# Backend Rules — Tauri v2 + Rust + SQLite

Diretrizes para o backend Rust do FlowLedger. Siga estes padrões ao adicionar
ou modificar funcionalidades. Schema e migrations: `/database`. Testes:
`/test-backend`.

## 1. Estrutura de Módulos

```text
src-tauri/src/
├── main.rs          # Apenas chama app_lib::run()
├── lib.rs           # Registra plugins (dialog, log, notification, global-shortcut), setup() (DB, bandeja, atalho) e generate_handler![]
├── tray.rs          # Bandeja do sistema + comando set_tray_tooltip (só emite eventos)
├── error.rs         # db_err() — sem uso hoje; os commands usam map_err com contexto
├── commands/        # Um arquivo por domínio (ex: projects.rs, sessions.rs)
├── database/        # init_db() + banco legado (mod.rs), DbPool (connection.rs), migrations.rs
└── models/          # DTOs puros (apenas structs com Serde, sem lógica de DB)
```

## 2. Regras Invioláveis

- **Zero panics:** Todo `#[tauri::command]` retorna `Result<T, String>`.
  Nunca use `.unwrap()` ou `.expect()` no código do app (em
  `#[cfg(test)]` é permitido). Use `.map_err(|e| format!("Contexto: {}", e))?`
  — `rusqlite::Error` não vira `String` sozinho, então `?` puro não compila.
- **Lógica fora do command:** a lógica vive em
  `fn <nome>_inner(conn: &Connection, ...) -> Result<T, String>`; o command só
  faz o lock e delega. Validações de negócio (ex.: WORK exige projeto) ficam
  no `_inner`, cobertas por testes (`/test-backend`). `stats.rs` ainda não
  segue: ao alterar um command dele, migre.
- **Logs:** use `log::info!` / `log::warn!` / `log::error!`
  (`tauri-plugin-log`). Nunca `println!`.
- **Fora da thread principal:** Commands que acessam o banco ou disco usam
  `#[tauri::command(async)]`. Sem isso o Tauri executa o command na thread
  principal da janela e cada query congela a UI (animações, cliques). Só
  `ping` e `import_data_vault` (raro, termina em restart) ficam síncronos.
- **Queries por linha (N+1):** Helpers chamados uma vez por linha usam
  `conn.prepare_cached(...)` em vez de `prepare(...)`.
- **Serde camelCase:** Toda struct IPC usa `#[serde(rename_all = "camelCase")]`.
  Campos reservados como `type` devem ser renomeados:
  `#[serde(rename = "type")] pub session_type: String`.
- **SQL Parametrizado:** Nunca interpole strings em queries. Sempre use
  `rusqlite::params![...]`.
- **DbPool:** Lock curto e liberação rápida. O lock (`Mutex`) é síncrono.
  Use escopo `{ let conn = db.0.lock().map_err(...)?; ... }` se necessário.
- **Capabilities:** Declare permissões de novos plugins em
  `src-tauri/capabilities/default.json` (ex: `dialog:default`).
- **Migrations:** sempre idempotentes. Como fazer cada tipo de mudança
  (tabela, coluna, constraint): `/database`.

## 3. Padrões de Código & SQLite

### Leitura (query_map)

```rust
let mut stmt = conn.prepare(SQL).map_err(|e| format!("Query error: {}", e))?;
let rows = stmt
    .query_map(params, |row| { ... })
    .map_err(|e| format!("Query error: {}", e))?;
let mut results = Vec::new();
for row in rows {
    results.push(row.map_err(|e| format!("Row error: {e}"))?);
}
Ok(results)
```

### Escrita (INSERT + Retorno)

Após `INSERT`, retorne a entidade usando `last_insert_rowid()`:

```rust
conn.execute(INSERT_SQL, params)
    .map_err(|e| format!("Insert error: {}", e))?;
let id = conn.last_insert_rowid();
stmt.query_row(rusqlite::params![id], row_to_entity)
    .map_err(|e| format!("Fetch after insert: {e}"))
```

- **Booleanos:** Guardados como `INTEGER` (`0` ou `1`). Converta na leitura:
  `archived: row.get::<_, i64>(idx)? != 0`.
- **PRAGMAs:** WAL mode (`PRAGMA journal_mode = WAL`) e Foreign Keys
  (`PRAGMA foreign_keys = ON`) ativos por padrão.
- **Helpers de Mapeamento:** Extraia colunas (`const COLUMNS`) e mapeamento
  (`fn row_to_entity`) para evitar duplicação.
- **Funções Internas:** Helpers internos não expostos no IPC não recebem
  `#[tauri::command]`.

## 4. Exportação, Importação e Wipe

Comportamento de `export_data_vault`, `import_data_vault` e `wipe_all_data`
(WAL, restart, ordem de FKs): `/database`, seção 5.

## 5. Naming Conventions para Models

| Tipo | Derive | Sufixo | Exemplo |
| :--- | :--- | :--- | :--- |
| Saída (to UI) | `Serialize` | Nenhum | `Project` |
| Entrada (from UI) | `Deserialize` | `Input` | `SaveSessionInput` |
| Referência Leve | `Serialize` | `Ref` | `SessionProjectRef` |

Use `#[serde(flatten)]` para compor structs sem aninhar o JSON:

```rust
pub struct SessionWithRelations {
    #[serde(flatten)]
    pub session: Session,
    pub project: Option<SessionProjectRef>,
}
```

## 6. Checklist para Novo Command

O checklist completo (model → `_inner` + command async → testes → `lib.rs` →
service com mock só no navegador → capability → migration) está no
`CLAUDE.md`, seção *Backend Rules*. Não duplique aqui.
