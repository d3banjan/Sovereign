use serde_json::Value;
use std::collections::HashMap;
use std::future::Future;
use std::pin::Pin;
use std::time::{Duration, Instant};

#[derive(Debug, Clone)]
pub struct AgentModule {
    pub name: String,
    pub system_prompt: String,
    pub model: String,
    pub temperature: f32,
    pub max_tokens: u32,
}

#[derive(Debug, Clone)]
pub struct AgentTask {
    pub agent_name: String,
    pub input: String,
    pub context: Value,
    pub api_key: String,
}

#[derive(Debug, Clone)]
pub struct AgentEvent {
    pub agent_name: String,
    pub output: String,
    pub tokens_used: u32,
}

/// Errors surfaced by the runner. Never silently swallowed.
#[derive(Debug, Clone)]
pub enum RunnerError {
    AgentNotLoaded(String),
    LlmError(String),
    ParseError(String),
}

impl std::fmt::Display for RunnerError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            RunnerError::AgentNotLoaded(name) => write!(f, "agent not loaded: {}", name),
            RunnerError::LlmError(msg) => write!(f, "LLM error: {}", msg),
            RunnerError::ParseError(msg) => write!(f, "parse error: {}", msg),
        }
    }
}

impl std::error::Error for RunnerError {}

/// Parameters passed to the LLM call function.
#[derive(Debug, Clone)]
pub struct LlmRequest {
    pub model: String,
    pub system_prompt: String,
    pub input: String,
    pub context: Value,
    pub api_key: String,
    pub temperature: f32,
    pub max_tokens: u32,
}

/// Type alias for the async LLM call function.
pub type LlmCallFn = Box<
    dyn Fn(LlmRequest) -> Pin<Box<dyn Future<Output = Result<String, RunnerError>> + Send>>
        + Send
        + Sync,
>;

struct LoadedAgent {
    module: AgentModule,
    #[allow(dead_code)]
    loaded_at: Instant,
    last_used: Instant,
}

pub struct AgentRunner {
    agents: HashMap<String, LoadedAgent>,
    ttl: Duration,
    call_llm: LlmCallFn,
}

impl AgentRunner {
    pub fn new(ttl: Duration, call_llm: LlmCallFn) -> Self {
        Self {
            agents: HashMap::new(),
            ttl,
            call_llm,
        }
    }

    /// Load an agent module into the runner.
    pub fn load(&mut self, module: AgentModule) {
        let name = module.name.clone();
        let now = Instant::now();
        self.agents.insert(name, LoadedAgent {
            module,
            loaded_at: now,
            last_used: now,
        });
    }

    /// Number of currently loaded agents.
    pub fn loaded_count(&self) -> usize {
        self.agents.len()
    }

    /// Dispatch a task to a loaded agent. Returns an event or an error.
    pub async fn dispatch(&mut self, task: AgentTask) -> Result<AgentEvent, RunnerError> {
        let agent = self.agents.get_mut(&task.agent_name)
            .ok_or_else(|| RunnerError::AgentNotLoaded(task.agent_name.clone()))?;

        // Reset TTL timer
        agent.last_used = Instant::now();

        let request = LlmRequest {
            model: agent.module.model.clone(),
            system_prompt: agent.module.system_prompt.clone(),
            input: task.input,
            context: task.context,
            api_key: task.api_key,
            temperature: agent.module.temperature,
            max_tokens: agent.module.max_tokens,
        };

        let output = (self.call_llm)(request).await?;

        Ok(AgentEvent {
            agent_name: task.agent_name,
            output,
            tokens_used: 0,
        })
    }

    /// Evict agents whose TTL has expired. Returns names of evicted agents.
    pub fn evict_expired(&mut self) -> Vec<String> {
        let ttl = self.ttl;
        let now = Instant::now();
        let expired: Vec<String> = self.agents.iter()
            .filter(|(_, agent)| now.duration_since(agent.last_used) > ttl)
            .map(|(name, _)| name.clone())
            .collect();
        for name in &expired {
            self.agents.remove(name);
        }
        expired
    }

    /// Check if an agent is currently loaded.
    pub fn is_loaded(&self, name: &str) -> bool {
        self.agents.contains_key(name)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::{Arc, Mutex};
    use std::time::Duration;

    /// Create a mock LLM function that returns a canned success response
    /// and records (model, system_prompt) for each call.
    fn mock_success(
        output: &str,
    ) -> (LlmCallFn, Arc<Mutex<Vec<(String, String)>>>) {
        let calls: Arc<Mutex<Vec<(String, String)>>> = Arc::new(Mutex::new(Vec::new()));
        let calls_clone = calls.clone();
        let output = output.to_string();
        let func: LlmCallFn = Box::new(move |req: LlmRequest| {
            let calls = calls_clone.clone();
            let output = output.clone();
            Box::pin(async move {
                calls.lock().unwrap().push((req.model, req.system_prompt));
                Ok(output)
            })
        });
        (func, calls)
    }

    /// Create a mock LLM function that always returns an error.
    fn mock_failing(err: RunnerError) -> LlmCallFn {
        Box::new(move |_req: LlmRequest| {
            let err = err.clone();
            Box::pin(async move { Err(err) })
        })
    }

    /// Create a no-op LLM function (always errors).
    fn noop_llm() -> LlmCallFn {
        mock_failing(RunnerError::LlmError("no LLM configured".to_string()))
    }

    fn sample_module(name: &str) -> AgentModule {
        AgentModule {
            name: name.to_string(),
            system_prompt: "You are a helpful agent.".to_string(),
            model: "claude-haiku".to_string(),
            temperature: 0.7,
            max_tokens: 1024,
        }
    }

    fn sample_task(agent_name: &str) -> AgentTask {
        AgentTask {
            agent_name: agent_name.to_string(),
            input: "analyze this thought".to_string(),
            context: json!({}),
            api_key: "sk-test-key".to_string(),
        }
    }

    #[test]
    fn load_an_agent_module() {
        let mut runner = AgentRunner::new(Duration::from_secs(300), noop_llm());
        runner.load(sample_module("classifier"));
        assert!(runner.is_loaded("classifier"));
    }

    #[test]
    fn track_loaded_agent_count() {
        let mut runner = AgentRunner::new(Duration::from_secs(300), noop_llm());
        assert_eq!(runner.loaded_count(), 0);

        runner.load(sample_module("agent_a"));
        assert_eq!(runner.loaded_count(), 1);

        runner.load(sample_module("agent_b"));
        assert_eq!(runner.loaded_count(), 2);
    }

    #[tokio::test]
    async fn dispatch_a_task_returns_events() {
        let (mock, calls) = mock_success("synthesis complete");
        let mut runner = AgentRunner::new(Duration::from_secs(300), mock);
        runner.load(sample_module("synth"));

        let event = runner.dispatch(sample_task("synth")).await.unwrap();
        assert_eq!(event.agent_name, "synth");
        assert_eq!(event.output, "synthesis complete");

        let recorded = calls.lock().unwrap();
        assert!(!recorded.is_empty());
    }

    #[tokio::test]
    async fn dispatch_to_unloaded_agent_fails() {
        let mut runner = AgentRunner::new(Duration::from_secs(300), noop_llm());

        let result = runner.dispatch(sample_task("ghost")).await;
        assert!(result.is_err());
        match result.unwrap_err() {
            RunnerError::AgentNotLoaded(name) => assert_eq!(name, "ghost"),
            other => panic!("expected AgentNotLoaded, got: {:?}", other),
        }
    }

    #[tokio::test]
    async fn agent_system_prompt_and_model_passed_correctly() {
        let (mock, calls) = mock_success("ok");
        let mut runner = AgentRunner::new(Duration::from_secs(300), mock);

        let mut module = sample_module("precise");
        module.system_prompt = "Be precise.".to_string();
        module.model = "claude-opus".to_string();
        runner.load(module);

        runner.dispatch(sample_task("precise")).await.unwrap();

        let recorded = calls.lock().unwrap();
        assert_eq!(recorded[0].0, "claude-opus");
        assert_eq!(recorded[0].1, "Be precise.");
    }

    #[test]
    fn evict_agent_after_ttl() {
        let mut runner = AgentRunner::new(
            Duration::from_secs(0), // immediate TTL expiry
            noop_llm(),
        );
        runner.load(sample_module("ephemeral"));

        // With TTL=0, agent should be evicted immediately
        std::thread::sleep(Duration::from_millis(10));
        let evicted = runner.evict_expired();
        assert!(evicted.contains(&"ephemeral".to_string()));
        assert!(!runner.is_loaded("ephemeral"));
    }

    #[tokio::test]
    async fn dispatch_resets_ttl_timer() {
        let (mock, _) = mock_success("ok");
        let mut runner = AgentRunner::new(Duration::from_secs(60), mock);
        runner.load(sample_module("active"));

        // Dispatch should reset the TTL
        runner.dispatch(sample_task("active")).await.unwrap();

        // Agent should not be evicted since TTL was just reset
        let evicted = runner.evict_expired();
        assert!(!evicted.contains(&"active".to_string()));
        assert!(runner.is_loaded("active"));
    }

    #[tokio::test]
    async fn surface_llm_errors_never_swallow() {
        let mock = mock_failing(RunnerError::LlmError(
            "rate limit exceeded".to_string(),
        ));
        let mut runner = AgentRunner::new(Duration::from_secs(300), mock);
        runner.load(sample_module("fragile"));

        let result = runner.dispatch(sample_task("fragile")).await;
        assert!(result.is_err());
        match result.unwrap_err() {
            RunnerError::LlmError(msg) => assert!(msg.contains("rate limit")),
            other => panic!("expected LlmError, got: {:?}", other),
        }
    }

    #[tokio::test]
    async fn surface_parse_errors_for_invalid_output() {
        let mock = mock_failing(RunnerError::ParseError(
            "expected JSON, got garbage".to_string(),
        ));
        let mut runner = AgentRunner::new(Duration::from_secs(300), mock);
        runner.load(sample_module("parser"));

        let result = runner.dispatch(sample_task("parser")).await;
        assert!(result.is_err());
        match result.unwrap_err() {
            RunnerError::ParseError(msg) => assert!(msg.contains("JSON")),
            other => panic!("expected ParseError, got: {:?}", other),
        }
    }

    #[tokio::test]
    async fn concurrent_dispatch_to_multiple_agents() {
        let (mock, _) = mock_success("done");
        let mut runner = AgentRunner::new(Duration::from_secs(300), mock);
        runner.load(sample_module("agent_x"));
        runner.load(sample_module("agent_y"));

        // Sequential dispatch (true concurrency requires Arc<Mutex<Runner>>
        // or a channel-based design, which will come with implementation)
        let event_x = runner.dispatch(sample_task("agent_x")).await.unwrap();
        let event_y = runner.dispatch(sample_task("agent_y")).await.unwrap();

        assert_eq!(event_x.agent_name, "agent_x");
        assert_eq!(event_y.agent_name, "agent_y");
    }
}
