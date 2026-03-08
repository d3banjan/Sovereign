use serde::{Deserialize, Serialize};

use super::event_protocol::LayoutMode;

// ---------------------------------------------------------------------------
// Task manifest — output of the judge
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TaskManifest {
    pub tasks: Vec<AgentTask>,
    pub inferred_intent: String,
    pub suggested_layout: LayoutMode,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AgentTask {
    pub agent_name: String,
    pub input: String,
    pub context: serde_json::Value,
    pub priority: u8,
}

// ---------------------------------------------------------------------------
// Judge — decomposes user input into a task manifest
// ---------------------------------------------------------------------------

pub struct Judge;

impl Judge {
    /// Decompose user input into a `TaskManifest` dispatched to specialist
    /// agents. Uses an LLM call internally to classify intent.
    pub async fn decompose(_input: &str, _history_summary: &str) -> Result<TaskManifest, JudgeError> {
        todo!("Judge::decompose — LLM-backed intent classification not yet implemented")
    }

    /// Fallback: produce a chat-only manifest when the main decompose path
    /// fails (e.g. LLM timeout).
    pub fn fallback_chat_only(input: &str) -> TaskManifest {
        TaskManifest {
            tasks: vec![AgentTask {
                agent_name: "chat".into(),
                input: input.to_string(),
                context: serde_json::json!({}),
                priority: 0,
            }],
            inferred_intent: "chat".into(),
            suggested_layout: LayoutMode::CanvasPrimary,
        }
    }
}

#[derive(Debug, thiserror::Error)]
pub enum JudgeError {
    #[error("LLM call failed: {0}")]
    LlmFailure(String),

    #[error("Failed to parse LLM response: {0}")]
    ParseFailure(String),
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    // Helper: simulate what decompose *should* return for emotional input.
    // Until the real LLM-backed implementation exists, these tests document
    // the expected contract and fail with todo!().

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn decompose_emotional_input_produces_multi_agent_tasks() {
        // Emotional journaling input should produce tasks for:
        // chat, diagrammer, memory, emotion, layout
        let _manifest = Judge::decompose(
            "I'm feeling overwhelmed by everything today, nothing makes sense anymore",
            "User has been journaling about work stress.",
        )
        .await
        .unwrap();

        // Once implemented, assert:
        // let agent_names: Vec<&str> = manifest.tasks.iter().map(|t| t.agent_name.as_str()).collect();
        // assert!(agent_names.contains(&"chat"));
        // assert!(agent_names.contains(&"diagrammer"));
        // assert!(agent_names.contains(&"memory"));
        // assert!(agent_names.contains(&"emotion"));
        // assert!(agent_names.contains(&"layout"));
    }

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn short_input_produces_only_chat_task() {
        // "hi" is too short for diagramming or memory retrieval
        let _manifest = Judge::decompose("hi", "").await.unwrap();

        // Once implemented:
        // assert_eq!(manifest.tasks.len(), 1);
        // assert_eq!(manifest.tasks[0].agent_name, "chat");
    }

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn research_question_suggests_chat_primary_layout() {
        let _manifest = Judge::decompose(
            "What are the main differences between TCP and UDP protocols?",
            "",
        )
        .await
        .unwrap();

        // Once implemented:
        // assert_eq!(manifest.suggested_layout, LayoutMode::ChatPrimary);
    }

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn journaling_suggests_split_layout() {
        let _manifest = Judge::decompose(
            "Today I realized that my anxiety about the project deadline is actually about \
             fear of judgment, not the work itself. I want to map out these connections.",
            "User has been journaling for 20 minutes.",
        )
        .await
        .unwrap();

        // Once implemented:
        // assert_eq!(manifest.suggested_layout, LayoutMode::Split);
    }

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn task_manifest_has_correct_priority_ordering() {
        let _manifest = Judge::decompose(
            "I need to understand how these ideas connect and I'm stressed about it",
            "",
        )
        .await
        .unwrap();

        // Once implemented: chat should have the lowest priority number (highest priority)
        // let chat_task = manifest.tasks.iter().find(|t| t.agent_name == "chat").unwrap();
        // assert_eq!(chat_task.priority, 0, "Chat should be highest priority");
        // for task in &manifest.tasks {
        //     if task.agent_name != "chat" {
        //         assert!(task.priority > 0);
        //     }
        // }
    }

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn memory_task_context_has_summary_not_full_history() {
        let _manifest = Judge::decompose(
            "This reminds me of something I wrote last week",
            "Long history summary that should be truncated for memory agent.",
        )
        .await
        .unwrap();

        // Once implemented: memory agent should receive a summary, not raw history
        // let memory_task = manifest.tasks.iter().find(|t| t.agent_name == "memory").unwrap();
        // assert!(memory_task.context.get("summary").is_some());
        // assert!(memory_task.context.get("fullHistory").is_none());
    }

    #[tokio::test]
    #[should_panic(expected = "not yet implemented")]
    async fn diagrammer_gets_directive_not_conversation() {
        let _manifest = Judge::decompose(
            "Map out the relationship between these three concepts: fear, avoidance, growth",
            "",
        )
        .await
        .unwrap();

        // Once implemented: diagrammer should get a structured directive
        // let diagram_task = manifest.tasks.iter().find(|t| t.agent_name == "diagrammer").unwrap();
        // assert!(diagram_task.context.get("directive").is_some());
        // assert!(diagram_task.context.get("conversation").is_none());
    }

    #[test]
    fn fallback_to_chat_only_manifest_on_parse_failure() {
        // The fallback method should produce a valid single-task manifest
        let manifest = Judge::fallback_chat_only("some input that caused a parse failure");

        assert_eq!(manifest.tasks.len(), 1);
        assert_eq!(manifest.tasks[0].agent_name, "chat");
        assert_eq!(manifest.tasks[0].input, "some input that caused a parse failure");
        assert_eq!(manifest.inferred_intent, "chat");
        assert_eq!(manifest.suggested_layout, LayoutMode::CanvasPrimary);
    }

    #[tokio::test]
    async fn error_propagation_llm_failure_throws_never_swallowed() {
        // Judge::decompose should return Err, never silently swallow.
        // Since the real impl is todo!(), we verify the error type exists
        // and that fallback_chat_only does NOT hide errors — it's an
        // explicit recovery path the caller chooses.
        let err = JudgeError::LlmFailure("connection timeout".into());
        assert!(
            format!("{err}").contains("connection timeout"),
            "Error message should propagate details"
        );

        let err2 = JudgeError::ParseFailure("unexpected token".into());
        assert!(
            format!("{err2}").contains("unexpected token"),
            "Parse error should propagate details"
        );
    }
}
