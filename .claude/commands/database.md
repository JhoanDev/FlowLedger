---
description: "Schema SQLite do FlowLedger, regras de migração (coluna nova, recriação de tabela, banco legado), mapeamento TS↔SQLite e export/import/wipe. Use ao alterar o schema, escrever migrations ou queries que dependem de constraints."
---

# FlowLedger Database Schema

SQLite local-first, gerenciado via `rusqlite` (bundled). Arquivo único
`flowledger.db` no app data dir.

**Fonte de verdade do schema:** `src-tauri/src/database/migrations.rs`
(`CREATE_TABLES`). Leia o arquivo antes de alterar o schema; não copie o SQL
para este guia (ele desatualiza).

## 1. Relacionamentos

```text
projects ──────< sessions >────── session_tags >────── tags
                                       │
weekly_goals                      settings (chave-valor)
```

- `sessions.project_id` → `projects.id` (ON DELETE SET NULL)
- `session_tags.session_id` → `sessions.id` (ON DELETE CASCADE)
- `session_tags.tag_id` → `tags.id` (ON DELETE CASCADE)
- `weekly_goals.project_id` → `projects.id` (ON DELETE SET NULL)
- `weekly_goals.tag_id` → `tags.id` (ON DELETE SET NULL)

## 2. Regras que o código assume

**No schema (CHECK / UNIQUE / DEFAULT):**

- `projects.name` e `tags.name` são `UNIQUE`. Cor padrão `#8b5cf6` (projeto)
  e `#a78bfa` (tag). `projects.archived` é `INTEGER` 0/1.
- `sessions.type` ∈ `WORK`/`STUDY`; `timer_mode` ∈ `PROGRESSIVE`/`POMODORO`;
  `status` ∈ `ACTIVE`/`PAUSED`/`COMPLETED`/`CANCELLED`; `rating` 1–5 ou NULL;
  `notes` default `''`; `pause_seconds` (tempo em pausa) default `0` — coluna
  adicionada por `migrate_add_pause_seconds` em bancos antigos.
- `weekly_goals.type` ∈ `WORK`/`STUDY`; `week_start` é `DATE`.
- `settings` (chave-valor) com padrões inseridos via `INSERT OR IGNORE`:
  `theme=system`, `language=en`, `timeFormat=24h`, `dateFormat=BR`,
  `strictModeDefault=false`. `notificationsEnabled` não é semeada: o código
  lê com padrão `true`.

**No Rust (validação no `_inner`, não no schema):**

- Sessão WORK exige projeto. Sessão STUDY exige ao menos uma tag.

**Computados (não salvos):** `currentHours`, `heatmap.intensity`, `streaks` e
`distribution` são derivados por query em runtime.

**Status da sessão:** `ACTIVE → PAUSED → ACTIVE → COMPLETED` ou
`ACTIVE → CANCELLED`.

## 3. Mapeamento TypeScript ↔ SQLite

| TS | SQLite | Notas |
| :--- | :--- | :--- |
| `number` | `INTEGER` | IDs, durações, ratings |
| `string` | `TEXT` / `DATETIME` | Nomes, cores hex, ISO timestamps |
| `boolean` | `INTEGER` | `0` = false, `1` = true |
| `null` | `NULL` | Campos opcionais |

**Leitura no Rust (conversão booleana):**

```rust
archived: row.get::<_, i64>(3)? != 0,
```

## 4. Migrations

**Onde rodam:** `DbPool::open` (`database/connection.rs`) aplica os PRAGMAs e
`CREATE_TABLES`; `init_db` (`database/mod.rs`) roda as migrações de dados
depois disso. Não há tabela de versão: toda migração precisa ser
**idempotente** (segura para rodar em toda inicialização).

| Mudança | Como fazer |
| :--- | :--- |
| Tabela ou índice novo | `CREATE ... IF NOT EXISTS` dentro de `CREATE_TABLES` |
| Coluna nova | Função própria com `ALTER TABLE ... ADD COLUMN`, checando antes com `PRAGMA table_info(<tabela>)` (ou tratando `duplicate column name`). Atualize também `CREATE_TABLES` |
| Mudar CHECK, constraint ou tipo | SQLite não altera constraint: **recrie a tabela** (ver abaixo) |
| Valor padrão em `settings` | `INSERT OR IGNORE` em `CREATE_TABLES` |

**Recriação de tabela** — modelo: `migrate_regressive_to_pomodoro`
(`migrations.rs`):

1. Detecte se precisa migrar lendo `sqlite_master.sql` da tabela; se não
   precisar, retorne `Ok(())`.
2. `PRAGMA foreign_keys = OFF;` **antes** do `BEGIN` (dentro de transação é
   ignorado).
3. `BEGIN;` → `CREATE TABLE <tabela>_migrated (...)` com o schema novo →
   `INSERT INTO ... SELECT` convertendo os valores → `DROP TABLE <tabela>` →
   `ALTER TABLE <tabela>_migrated RENAME TO <tabela>` → recrie os índices →
   `COMMIT;` → `PRAGMA foreign_keys = ON;`.
4. Atualize `CREATE_TABLES` para que bancos novos já nasçam no schema novo.
5. Chame a função em `init_db`, depois de `CREATE_TABLES`.

**Toda migração nova:** idempotente, chamada em `init_db`, com teste (rodar
duas vezes num banco in-memory). Quebra de compatibilidade no schema = versão
`MAJOR`.

**Banco legado:** `migrate_legacy_db` (`database/mod.rs`) copia o
`flowstate.db` do identifier antigo `com.flowstate.desktop` para o
`flowledger.db` na primeira execução, mantendo o original como backup. Não
remova.

**PRAGMAs** (ativos em cada conexão):

```sql
PRAGMA journal_mode = WAL;    -- Leituras não bloqueiam escritas
PRAGMA foreign_keys = ON;     -- Enforça integridade referencial
```

## 5. Exportação, Importação e Wipe

- **Export (`export_data_vault`):** Executa `PRAGMA wal_checkpoint(TRUNCATE)`
  para flush do WAL e copia o arquivo `.db`.
- **Import (`import_data_vault`):** Remove arquivos WAL/SHM residuais,
  substitui o `.db` e reinicia o app em release via `app.restart()`.
- **Wipe (`wipe_all_data`):** Limpa os dados das tabelas respeitando a ordem de
  FKs e reinsere as configurações padrão.
