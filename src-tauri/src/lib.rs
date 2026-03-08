pub mod agents;
pub mod commands;
pub mod db;
pub mod orchestrator;
pub mod vaults;

use tauri_plugin_sql::{Builder as SqlBuilder, Migration, MigrationKind};

use crate::commands::AppState;

pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "create initial tables",
            sql: include_str!("../migrations/001_initial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "add embeddings table",
            sql: include_str!("../migrations/002_embeddings.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "add v2 tables: vaults, agent_contexts, event_log, user_preferences",
            sql: include_str!("../migrations/003_v2_schema.sql"),
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(
            SqlBuilder::default()
                .add_migrations("sqlite:sanctuary.db", migrations)
                .build(),
        )
        .plugin(tauri_plugin_store::Builder::default().build())
        .manage({
            let app_state = AppState::new();
            {
                let mut registry = app_state.registry.lock().unwrap();
                for manifest in crate::agents::default_manifest::default_agents() {
                    registry.register(manifest).expect("Failed to register default agent");
                }
            }
            app_state
        })
        .invoke_handler(commands::all_handlers())
        .run(tauri::generate_context!())
        .expect("error while running Sanctuary");
}
