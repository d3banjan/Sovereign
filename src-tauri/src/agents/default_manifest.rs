use super::registry::{AgentManifest, CostTier};

/// Returns the default set of core agent manifests that ship with Sovereign Sanctuary.
pub fn default_agents() -> Vec<AgentManifest> {
    vec![
        AgentManifest {
            name: "chat".to_string(),
            description: "General-purpose conversational agent for questions and help".to_string(),
            triggers: vec![
                "chat".to_string(),
                "talk".to_string(),
                "help".to_string(),
                "question".to_string(),
                "ask".to_string(),
            ],
            model: "claude-haiku-4-5-20251001".to_string(),
            cost_tier: CostTier::Low,
            always_warm: true,
        },
        AgentManifest {
            name: "diagrammer".to_string(),
            description: "Discovers and visualizes structural relationships between thoughts"
                .to_string(),
            triggers: vec![
                "diagram".to_string(),
                "structure".to_string(),
                "map".to_string(),
                "connect".to_string(),
                "relationship".to_string(),
            ],
            model: "claude-haiku-4-5-20251001".to_string(),
            cost_tier: CostTier::Low,
            always_warm: false,
        },
        AgentManifest {
            name: "memory".to_string(),
            description: "Retrieves and surfaces relevant past thoughts and context".to_string(),
            triggers: vec![
                "remember".to_string(),
                "recall".to_string(),
                "past".to_string(),
                "history".to_string(),
                "before".to_string(),
            ],
            model: "claude-haiku-4-5-20251001".to_string(),
            cost_tier: CostTier::Low,
            always_warm: false,
        },
        AgentManifest {
            name: "emotion".to_string(),
            description: "Monitors and responds to emotional state cues in user input".to_string(),
            triggers: vec![
                "feel".to_string(),
                "mood".to_string(),
                "emotion".to_string(),
                "stressed".to_string(),
                "anxious".to_string(),
                "tired".to_string(),
                "focused".to_string(),
            ],
            model: "claude-haiku-4-5-20251001".to_string(),
            cost_tier: CostTier::Low,
            always_warm: true,
        },
        AgentManifest {
            name: "layout".to_string(),
            description: "Arranges and organizes spatial canvas layout for clarity".to_string(),
            triggers: vec![
                "layout".to_string(),
                "arrange".to_string(),
                "organize".to_string(),
                "view".to_string(),
                "focus".to_string(),
            ],
            model: "claude-haiku-4-5-20251001".to_string(),
            cost_tier: CostTier::Low,
            always_warm: false,
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_agents_returns_five_manifests() {
        let agents = default_agents();
        assert_eq!(agents.len(), 5);
    }

    #[test]
    fn default_agent_names_are_unique() {
        let agents = default_agents();
        let mut names: Vec<&str> = agents.iter().map(|a| a.name.as_str()).collect();
        names.sort();
        names.dedup();
        assert_eq!(names.len(), 5);
    }

    #[test]
    fn always_warm_agents_are_chat_and_emotion() {
        let agents = default_agents();
        let warm: Vec<&str> = agents
            .iter()
            .filter(|a| a.always_warm)
            .map(|a| a.name.as_str())
            .collect();
        assert_eq!(warm.len(), 2);
        assert!(warm.contains(&"chat"));
        assert!(warm.contains(&"emotion"));
    }

    #[test]
    fn all_default_agents_are_low_cost() {
        let agents = default_agents();
        assert!(agents.iter().all(|a| a.cost_tier == CostTier::Low));
    }

    #[test]
    fn default_agents_register_without_conflict() {
        use crate::agents::registry::AgentRegistry;
        let mut registry = AgentRegistry::new();
        for manifest in default_agents() {
            registry
                .register(manifest)
                .expect("default agents should register without conflict");
        }
        assert_eq!(registry.list().len(), 5);
    }
}
