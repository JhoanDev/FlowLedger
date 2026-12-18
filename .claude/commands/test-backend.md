---
description: "Padrão de testes unitários Rust do FlowLedger (funções _inner, SQLite in-memory com migrations reais, nomes tc_* ligados a docs/TEST_PLAN_*.md). Use ao criar ou alterar um command Tauri, ao escrever testes ou ao rodar cargo test."
---

# Backend Testing — Rust + SQLite (in-memory)

Diretrizes para escrever e rodar testes unitários no backend Rust do FlowLedger.
Testes apenas no Rust. Sem testes frontend.

## Como rodar

```bash
# Da raiz do projeto
rtk cargo test --manifest-path src-tauri/Cargo.toml
npm test                      # atalho (saída resumida)

# Filtrar por módulo/função
rtk cargo test --manifest-path src-tauri/Cargo.toml sessions::tests
```

## Padrão obrigatório: Inner Function

`#[tauri::command]` recebe `State<'_, DbPool>` — não é instanciável em testes.
**A regra:** extraia a lógica em `fn <nome>_inner(conn: &Connection, ...)`.
O command é só um wrapper fino que faz lock e delega. Regras de negócio
(validações) ficam no `_inner`, para serem testadas.

```rust
// Lógica — testável diretamente
fn insert_session_inner(
    conn: &rusqlite::Connection,
    session: &SaveSessionInput,
) -> Result<Session, String> {
    if session.session_type == "WORK" && session.project_id.is_none() {
        return Err("Project is required for WORK sessions".to_string());
    }
    conn.execute(INSERT_SQL, rusqlite::params![/* ... */])
        .map_err(|e| format!("Insert error: {}", e))?;
    let id = conn.last_insert_rowid();
    // ...busca e retorna a Session
}

// Command — wrapper fino, não testado diretamente
#[tauri::command(async)]
pub fn save_session(db: State<'_, DbPool>, session: SaveSessionInput) -> Result<Session, String> {
    let conn = db.0.lock().map_err(|e| format!("Lock error: {}", e))?;
    insert_session_inner(&conn, &session)
}
```

**Dívida conhecida:** `stats.rs` ainda tem a lógica dentro dos commands e
não tem testes. Ao alterar um command desse arquivo, extraia o `_inner` e
adicione os testes.

## Convenções

- **Nomes:** `tc_<id>_<descrição>`, onde `<id>` é o caso do plano de testes
  (`TC-S01-A01` em `docs/TEST_PLAN_SESSIONS.md` → `tc_s01_a01_...`). Ao criar
  um caso novo, siga o plano do domínio em `docs/TEST_PLAN_*.md`.
- **Agrupamento:** comentário por requisito, ex.:
  `// ── RF-S01 Grupo A: Regras de negócio WORK ──`.
- **`.unwrap()` é permitido nos testes** (a proibição vale só para código do
  app). Alternativa: teste retornando `Result<(), String>` e usando `?`.
- Banco sempre `Connection::open_in_memory()` + `migrations::CREATE_TABLES`
  real. Sem mocks.

## O que testar

| Prioridade | O que | Exemplo |
| :--- | :--- | :--- |
| Alta | Regras de negócio | WORK sem projeto → `Err`; STUDY sem tag → `Err` |
| Alta | CRUD básico | insert retorna entidade com ID correto |
| Alta | FK / integridade | deletar projeto não quebra sessão (SET NULL) |
| Alta | Constraints do schema | `status` inválido retorna `Err` |
| Média | Valores de borda | `duration_seconds = 0`, `rating = NULL` |
| Baixa | Migrations | `CREATE_TABLES` é idempotente (roda 2x sem erro) |

## O que NÃO testar

- `#[tauri::command]` diretamente (precisa de Tauri runtime)
- Lógica de UI / frontend
- Funções que só fazem `lock()` e delegam

## Exemplo completo (baseado em `commands/sessions.rs`)

```rust
#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations;
    use crate::models::session::SaveSessionInput;
    use rusqlite::Connection;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch("PRAGMA foreign_keys=ON;").unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn
    }

    fn insert_project(conn: &Connection, name: &str) -> i64 {
        conn.execute(
            "INSERT INTO projects (name, color) VALUES (?1, '#8b5cf6')",
            rusqlite::params![name],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn work_input(project_id: Option<i64>) -> SaveSessionInput {
        SaveSessionInput {
            session_type: "WORK".into(),
            project_id,
            timer_mode: "PROGRESSIVE".into(),
            status: "ACTIVE".into(),
            planned_duration_seconds: None,
            duration_seconds: 0,
            started_at: "2024-06-01T10:00:00".into(),
            finished_at: None,
            rating: None,
            notes: "".into(),
            pause_seconds: 0,
        }
    }

    // ── RF-S01 Grupo A: Regras de negócio WORK ──────────────────────────────

    #[test]
    fn tc_s01_a01_work_com_projeto_sem_tags_ok() {
        let conn = setup();
        let pid = insert_project(&conn, "Alpha");
        let session = insert_session_inner(&conn, &work_input(Some(pid))).unwrap();
        assert!(session.id > 0);
        assert_eq!(session.session_type, "WORK");
        assert_eq!(session.project_id, Some(pid));
    }

    #[test]
    fn tc_s01_a03_work_sem_projeto_sem_tags_err() {
        let conn = setup();
        assert!(insert_session_inner(&conn, &work_input(None)).is_err());
    }

    // ── RF-S07: Constraints ─────────────────────────────────────────────────

    #[test]
    fn tc_s07_02_status_invalido_rejeitado() {
        let conn = setup();
        let pid = insert_project(&conn, "Alpha");
        let mut input = work_input(Some(pid));
        input.status = "INVALID".into();
        assert!(insert_session_inner(&conn, &input).is_err());
    }

    #[test]
    fn tc_s07_03_migrations_sao_idempotentes() {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
        conn.execute_batch(migrations::CREATE_TABLES).unwrap();
    }
}
```

## Checklist ao adicionar ou alterar um command

1. Lógica em `fn <nome>_inner(conn: &Connection, ...) -> Result<T, String>`
2. Command `#[tauri::command(async)]` chama `<nome>_inner` após o lock
3. `#[cfg(test)] mod tests { ... }` no mesmo arquivo
4. Cubra: caminho feliz, regra de negócio, constraint inválida, FK se relevante
5. Rode `rtk cargo test --manifest-path src-tauri/Cargo.toml` antes de commitar
