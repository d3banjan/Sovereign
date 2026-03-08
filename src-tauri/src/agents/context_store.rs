use serde_json::Value;
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub struct AgentContext {
    pub agent_name: String,
    pub last_output_summary: String,
    pub user_preferences: Value,
    pub tool_state: Value,
    pub accumulated_knowledge: Value,
    pub version: u32,
    pub updated_at: i64,
}

impl AgentContext {
    pub fn new(agent_name: &str) -> Self {
        todo!()
    }
}

/// In-memory context store for agents. SQLite adapter will come later.
pub struct AgentContextStore {
    contexts: HashMap<String, Vec<AgentContext>>,
}

impl AgentContextStore {
    pub fn new() -> Self {
        todo!()
    }

    /// Save context for an agent. Appends to version history.
    pub fn save(&mut self, context: AgentContext) {
        todo!()
    }

    /// Load the latest context for an agent.
    pub fn load(&self, agent_name: &str) -> Option<&AgentContext> {
        todo!()
    }

    /// Get full version history for an agent.
    pub fn version_history(&self, agent_name: &str) -> Vec<&AgentContext> {
        todo!()
    }

    /// Rollback to a specific version. Returns Err if version not found.
    pub fn rollback(&mut self, agent_name: &str, version: u32) -> Result<(), String> {
        todo!()
    }

    /// Estimate token count for the current context (~4 chars per token).
    pub fn estimate_tokens(&self, agent_name: &str) -> usize {
        todo!()
    }

    /// Check if context exceeds the given token budget.
    pub fn exceeds_budget(&self, agent_name: &str, budget: usize) -> bool {
        todo!()
    }

    /// Clear context for a specific agent.
    pub fn clear(&mut self, agent_name: &str) {
        todo!()
    }

    /// Clear all agent contexts.
    pub fn clear_all(&mut self) {
        todo!()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn sample_context(agent_name: &str, version: u32) -> AgentContext {
        AgentContext {
            agent_name: agent_name.to_string(),
            last_output_summary: format!("summary v{}", version),
            user_preferences: json!({"theme": "dark"}),
            tool_state: json!({"cursor": 42}),
            accumulated_knowledge: json!({"facts": ["the sky is blue"]}),
            version,
            updated_at: 1700000000000 + (version as i64 * 1000),
        }
    }

    #[test]
    fn save_and_load_agent_context() {
        let mut store = AgentContextStore::new();
        let ctx = sample_context("classifier", 1);
        store.save(ctx);

        let loaded = store.load("classifier").expect("context should exist");
        assert_eq!(loaded.agent_name, "classifier");
        assert_eq!(loaded.version, 1);
        assert_eq!(loaded.last_output_summary, "summary v1");
    }

    #[test]
    fn return_none_for_agents_with_no_saved_context() {
        let store = AgentContextStore::new();
        assert!(store.load("nonexistent").is_none());
    }

    #[test]
    fn overwrite_previous_context_on_save() {
        let mut store = AgentContextStore::new();
        store.save(sample_context("writer", 1));
        store.save(sample_context("writer", 2));

        let loaded = store.load("writer").unwrap();
        assert_eq!(loaded.version, 2);
        assert_eq!(loaded.last_output_summary, "summary v2");
    }

    #[test]
    fn version_history_tracking() {
        let mut store = AgentContextStore::new();
        store.save(sample_context("historian", 1));
        store.save(sample_context("historian", 2));
        store.save(sample_context("historian", 3));

        let history = store.version_history("historian");
        assert_eq!(history.len(), 3);
        assert_eq!(history[0].version, 1);
        assert_eq!(history[1].version, 2);
        assert_eq!(history[2].version, 3);
    }

    #[test]
    fn rollback_to_previous_version() {
        let mut store = AgentContextStore::new();
        store.save(sample_context("rollbacker", 1));
        store.save(sample_context("rollbacker", 2));
        store.save(sample_context("rollbacker", 3));

        store.rollback("rollbacker", 2).unwrap();

        let loaded = store.load("rollbacker").unwrap();
        assert_eq!(loaded.version, 2);
        assert_eq!(loaded.last_output_summary, "summary v2");

        // Versions after rollback target should be discarded
        let history = store.version_history("rollbacker");
        assert_eq!(history.len(), 2);
    }

    #[test]
    fn rollback_to_nonexistent_version_fails() {
        let mut store = AgentContextStore::new();
        store.save(sample_context("oops", 1));

        let result = store.rollback("oops", 99);
        assert!(result.is_err());
    }

    #[test]
    fn estimate_token_count_approximately_4_chars_per_token() {
        let mut store = AgentContextStore::new();
        let mut ctx = sample_context("counter", 1);
        // Set a known-length summary to make assertion predictable
        ctx.last_output_summary = "a".repeat(400); // 400 chars => ~100 tokens
        store.save(ctx);

        let tokens = store.estimate_tokens("counter");
        // The total will include all serialized fields; just verify it's in a
        // reasonable ballpark and non-zero.
        assert!(tokens > 0);
        // The summary alone should contribute ~100 tokens
        assert!(tokens >= 100);
    }

    #[test]
    fn flag_when_context_exceeds_budget() {
        let mut store = AgentContextStore::new();
        let mut ctx = sample_context("big", 1);
        ctx.accumulated_knowledge = json!({"data": "x".repeat(10000)});
        store.save(ctx);

        // With 10000+ chars of data, tokens should exceed a small budget
        assert!(store.exceeds_budget("big", 100));
        // But not a very large budget
        assert!(!store.exceeds_budget("big", 1_000_000));
    }

    #[test]
    fn clear_context_for_specific_agent() {
        let mut store = AgentContextStore::new();
        store.save(sample_context("target", 1));
        store.save(sample_context("bystander", 1));

        store.clear("target");

        assert!(store.load("target").is_none());
        assert!(store.load("bystander").is_some());
    }

    #[test]
    fn clear_all_agent_contexts() {
        let mut store = AgentContextStore::new();
        store.save(sample_context("agent_a", 1));
        store.save(sample_context("agent_b", 1));

        store.clear_all();

        assert!(store.load("agent_a").is_none());
        assert!(store.load("agent_b").is_none());
    }
}
