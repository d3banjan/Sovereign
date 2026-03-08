use std::sync::Mutex;

use serde::Deserialize;
use tauri::State;

use crate::agents::context_store::AgentContextStore;
use crate::agents::registry::{AgentManifest, AgentRegistry};
use crate::db::event_log::{EventLog, StoredEvent};
use crate::orchestrator::judge::{Judge, TaskManifest};
use crate::vaults::vault_tree::{SearchResult, Vault, VaultTree};

// ---------------------------------------------------------------------------
// Managed state wrappers
// ---------------------------------------------------------------------------

pub struct AppState {
    pub registry: Mutex<AgentRegistry>,
    pub context_store: Mutex<AgentContextStore>,
    pub vault_tree: Mutex<VaultTree>,
    pub event_log: Mutex<EventLog>,
}

impl AppState {
    pub fn new() -> Self {
        Self {
            registry: Mutex::new(AgentRegistry::new()),
            context_store: Mutex::new(AgentContextStore::new()),
            vault_tree: Mutex::new(VaultTree::new()),
            event_log: Mutex::new(EventLog::new()),
        }
    }
}

// ---------------------------------------------------------------------------
// Judge / Orchestration commands
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecomposeInput {
    pub input: String,
    pub emotion_state: String,
    pub canvas_context: serde_json::Value,
}

#[tauri::command]
pub async fn decompose_input(
    payload: DecomposeInput,
) -> Result<TaskManifest, String> {
    match Judge::decompose(&payload.input, "").await {
        Ok(manifest) => Ok(manifest),
        Err(_) => Ok(Judge::fallback_chat_only(&payload.input)),
    }
}

// ---------------------------------------------------------------------------
// Event Log commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn start_session(state: State<'_, AppState>) -> Result<String, String> {
    let mut log = state.event_log.lock().map_err(|e| e.to_string())?;
    Ok(log.start_session())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppendEventInput {
    pub event_type: String,
    pub source_agent: String,
    pub payload: String,
    pub timestamp: i64,
}

#[tauri::command]
pub fn append_event(
    state: State<'_, AppState>,
    event: AppendEventInput,
) -> Result<StoredEvent, String> {
    let mut log = state.event_log.lock().map_err(|e| e.to_string())?;
    log.append(&event.event_type, &event.source_agent, &event.payload, event.timestamp)
        .map_err(|e| format!("{:?}", e))
}

#[tauri::command]
pub fn replay_session(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<Vec<StoredEvent>, String> {
    let log = state.event_log.lock().map_err(|e| e.to_string())?;
    Ok(log.replay(&session_id).into_iter().cloned().collect())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryEventsInput {
    pub event_type: Option<String>,
    pub source_agent: Option<String>,
    pub session_id: Option<String>,
}

#[tauri::command]
pub fn query_events(
    state: State<'_, AppState>,
    query: QueryEventsInput,
) -> Result<Vec<StoredEvent>, String> {
    let log = state.event_log.lock().map_err(|e| e.to_string())?;
    let events = if let Some(ref session_id) = query.session_id {
        log.get_by_session(session_id).into_iter().cloned().collect()
    } else if let Some(ref event_type) = query.event_type {
        log.get_by_type(event_type).into_iter().cloned().collect()
    } else if let Some(ref agent) = query.source_agent {
        log.get_by_agent(agent).into_iter().cloned().collect()
    } else {
        vec![]
    };
    Ok(events)
}

#[tauri::command]
pub fn prune_events(
    state: State<'_, AppState>,
    before_timestamp: i64,
) -> Result<usize, String> {
    let mut log = state.event_log.lock().map_err(|e| e.to_string())?;
    Ok(log.prune_older_than(before_timestamp))
}

// ---------------------------------------------------------------------------
// Vault commands
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateVaultInput {
    pub name: String,
    pub parent_id: Option<String>,
}

#[tauri::command]
pub fn create_vault(
    state: State<'_, AppState>,
    input: CreateVaultInput,
) -> Result<Vault, String> {
    let mut tree = state.vault_tree.lock().map_err(|e| e.to_string())?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;
    tree.create_vault(&input.name, input.parent_id.as_deref(), now)
        .map_err(|e| format!("{:?}", e))
}

#[tauri::command]
pub fn get_vault_by_path(
    state: State<'_, AppState>,
    path: String,
) -> Result<Option<Vault>, String> {
    let tree = state.vault_tree.lock().map_err(|e| e.to_string())?;
    Ok(tree.get_by_path(&path).cloned())
}

#[tauri::command]
pub fn search_vault(
    state: State<'_, AppState>,
    vault_id: String,
    query: String,
) -> Result<Vec<SearchResult>, String> {
    let tree = state.vault_tree.lock().map_err(|e| e.to_string())?;
    tree.search_cascade(&vault_id, &query)
        .map_err(|e| format!("{:?}", e))
}

#[tauri::command]
pub fn move_vault(
    state: State<'_, AppState>,
    vault_id: String,
    new_parent_id: Option<String>,
) -> Result<(), String> {
    let mut tree = state.vault_tree.lock().map_err(|e| e.to_string())?;
    tree.move_vault(&vault_id, new_parent_id.as_deref())
        .map_err(|e| format!("{:?}", e))
}

#[tauri::command]
pub fn delete_vault(
    state: State<'_, AppState>,
    vault_id: String,
) -> Result<(), String> {
    let mut tree = state.vault_tree.lock().map_err(|e| e.to_string())?;
    tree.delete_vault(&vault_id)
        .map_err(|e| format!("{:?}", e))
}

#[tauri::command]
pub fn set_vault_consent(
    state: State<'_, AppState>,
    vault_id: String,
    consent: Option<bool>,
) -> Result<(), String> {
    let mut tree = state.vault_tree.lock().map_err(|e| e.to_string())?;
    tree.set_consent(&vault_id, consent)
        .map_err(|e| format!("{:?}", e))
}

// ---------------------------------------------------------------------------
// Registry commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn register_agent(
    state: State<'_, AppState>,
    manifest: AgentManifest,
) -> Result<(), String> {
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.register(manifest)
}

#[tauri::command]
pub fn list_agents(
    state: State<'_, AppState>,
) -> Result<Vec<AgentManifest>, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.list().into_iter().cloned().collect())
}

// ---------------------------------------------------------------------------
// All command handlers for registration with Tauri
// ---------------------------------------------------------------------------

pub fn all_handlers() -> impl Fn(tauri::ipc::Invoke) -> bool + Send + Sync + 'static {
    tauri::generate_handler![
        decompose_input,
        start_session,
        append_event,
        replay_session,
        query_events,
        prune_events,
        create_vault,
        get_vault_by_path,
        search_vault,
        move_vault,
        delete_vault,
        set_vault_consent,
        register_agent,
        list_agents,
    ]
}
