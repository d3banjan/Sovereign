use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CostTier {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentManifest {
    pub name: String,
    pub description: String,
    pub triggers: Vec<String>,
    pub model: String,
    pub cost_tier: CostTier,
    pub always_warm: bool,
}

pub struct AgentRegistry {
    agents: HashMap<String, AgentManifest>,
}

impl AgentRegistry {
    pub fn new() -> Self {
        Self {
            agents: HashMap::new(),
        }
    }

    /// Register a new agent manifest. Returns Err if name already exists.
    pub fn register(&mut self, manifest: AgentManifest) -> Result<(), String> {
        if self.agents.contains_key(&manifest.name) {
            return Err(format!("Agent '{}' is already registered", manifest.name));
        }
        self.agents.insert(manifest.name.clone(), manifest);
        Ok(())
    }

    /// Remove an agent by name. Returns true if it existed.
    pub fn unregister(&mut self, name: &str) -> bool {
        self.agents.remove(name).is_some()
    }

    /// Get a manifest by name.
    pub fn get(&self, name: &str) -> Option<&AgentManifest> {
        self.agents.get(name)
    }

    /// List all registered agent manifests.
    pub fn list(&self) -> Vec<&AgentManifest> {
        self.agents.values().collect()
    }

    /// Find agents whose triggers match any of the given keywords.
    /// Returns agents ranked by match count (descending).
    pub fn find_by_triggers(&self, keywords: &[&str]) -> Vec<&AgentManifest> {
        let mut scored: Vec<(&AgentManifest, usize)> = self
            .agents
            .values()
            .filter_map(|manifest| {
                let count = manifest
                    .triggers
                    .iter()
                    .filter(|t| keywords.contains(&t.as_str()))
                    .count();
                if count > 0 {
                    Some((manifest, count))
                } else {
                    None
                }
            })
            .collect();
        scored.sort_by(|a, b| b.1.cmp(&a.1));
        scored.into_iter().map(|(m, _)| m).collect()
    }

    /// Filter agents by cost tier.
    pub fn filter_by_cost_tier(&self, tier: &CostTier) -> Vec<&AgentManifest> {
        self.agents
            .values()
            .filter(|m| &m.cost_tier == tier)
            .collect()
    }

    /// Return agents marked as always-warm.
    pub fn always_warm(&self) -> Vec<&AgentManifest> {
        self.agents
            .values()
            .filter(|m| m.always_warm)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_manifest(name: &str) -> AgentManifest {
        AgentManifest {
            name: name.to_string(),
            description: format!("{} agent", name),
            triggers: vec!["thought".to_string(), "brainstorm".to_string()],
            model: "claude-haiku".to_string(),
            cost_tier: CostTier::Low,
            always_warm: false,
        }
    }

    #[test]
    fn register_and_retrieve_agent_manifest() {
        let mut registry = AgentRegistry::new();
        let manifest = sample_manifest("synthesizer");
        registry.register(manifest.clone()).unwrap();

        let retrieved = registry.get("synthesizer").expect("manifest should exist");
        assert_eq!(retrieved.name, "synthesizer");
        assert_eq!(retrieved.description, "synthesizer agent");
        assert_eq!(retrieved.model, "claude-haiku");
    }

    #[test]
    fn list_all_registered_agents() {
        let mut registry = AgentRegistry::new();
        registry.register(sample_manifest("alpha")).unwrap();
        registry.register(sample_manifest("beta")).unwrap();
        registry.register(sample_manifest("gamma")).unwrap();

        let all = registry.list();
        assert_eq!(all.len(), 3);

        let names: Vec<&str> = all.iter().map(|m| m.name.as_str()).collect();
        assert!(names.contains(&"alpha"));
        assert!(names.contains(&"beta"));
        assert!(names.contains(&"gamma"));
    }

    #[test]
    fn reject_duplicate_names() {
        let mut registry = AgentRegistry::new();
        registry.register(sample_manifest("dup")).unwrap();

        let result = registry.register(sample_manifest("dup"));
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("dup"));
    }

    #[test]
    fn unregister_an_agent() {
        let mut registry = AgentRegistry::new();
        registry.register(sample_manifest("removable")).unwrap();
        assert!(registry.get("removable").is_some());

        let removed = registry.unregister("removable");
        assert!(removed);
        assert!(registry.get("removable").is_none());

        // Unregistering again returns false
        assert!(!registry.unregister("removable"));
    }

    #[test]
    fn find_agents_by_trigger_keywords_ranked_by_match_count() {
        let mut registry = AgentRegistry::new();

        let mut m1 = sample_manifest("broad");
        m1.triggers = vec![
            "emotion".to_string(),
            "mood".to_string(),
            "feeling".to_string(),
        ];

        let mut m2 = sample_manifest("narrow");
        m2.triggers = vec!["emotion".to_string()];

        let mut m3 = sample_manifest("unrelated");
        m3.triggers = vec!["code".to_string(), "debug".to_string()];

        registry.register(m1).unwrap();
        registry.register(m2).unwrap();
        registry.register(m3).unwrap();

        let results = registry.find_by_triggers(&["emotion", "mood"]);
        assert_eq!(results.len(), 2);
        // "broad" matches 2 triggers, "narrow" matches 1 => broad first
        assert_eq!(results[0].name, "broad");
        assert_eq!(results[1].name, "narrow");
    }

    #[test]
    fn return_empty_vec_when_no_triggers_match() {
        let mut registry = AgentRegistry::new();
        registry.register(sample_manifest("lonely")).unwrap();

        let results = registry.find_by_triggers(&["nonexistent", "keyword"]);
        assert!(results.is_empty());
    }

    #[test]
    fn filter_by_cost_tier() {
        let mut registry = AgentRegistry::new();

        let mut low = sample_manifest("cheap");
        low.cost_tier = CostTier::Low;

        let mut mid = sample_manifest("moderate");
        mid.cost_tier = CostTier::Medium;

        let mut high = sample_manifest("expensive");
        high.cost_tier = CostTier::High;

        registry.register(low).unwrap();
        registry.register(mid).unwrap();
        registry.register(high).unwrap();

        let lows = registry.filter_by_cost_tier(&CostTier::Low);
        assert_eq!(lows.len(), 1);
        assert_eq!(lows[0].name, "cheap");

        let highs = registry.filter_by_cost_tier(&CostTier::High);
        assert_eq!(highs.len(), 1);
        assert_eq!(highs[0].name, "expensive");
    }

    #[test]
    fn identify_always_warm_agents() {
        let mut registry = AgentRegistry::new();

        let mut warm = sample_manifest("hot");
        warm.always_warm = true;

        let cold = sample_manifest("cold");

        registry.register(warm).unwrap();
        registry.register(cold).unwrap();

        let warm_agents = registry.always_warm();
        assert_eq!(warm_agents.len(), 1);
        assert_eq!(warm_agents[0].name, "hot");
        assert!(warm_agents[0].always_warm);
    }

    #[test]
    fn get_manifest_by_name_returns_none_for_unknown() {
        let registry = AgentRegistry::new();
        assert!(registry.get("ghost").is_none());
    }
}
