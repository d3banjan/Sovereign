use serde::{Deserialize, Serialize};
use uuid::Uuid;

// ---------------------------------------------------------------------------
// Shared enums
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum NodeType {
    Thought,
    Diagram,
    Memory,
    ChatAnchor,
    Cluster,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum EdgeType {
    UserCreated,
    AgentInferred,
    Causal,
    Associative,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum LayoutMode {
    CanvasPrimary,
    Split,
    ChatPrimary,
    ImmersiveCanvas,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum EmotionState {
    Neutral,
    Exhausted,
    Anxious,
    Hyperfocused,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
pub enum PresentationMode {
    Focused,
    Overview,
    Minimal,
}

// ---------------------------------------------------------------------------
// Embedded edge struct (used in ReplaceConnection)
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct EdgeData {
    pub edge_id: String,
    pub from_node_id: String,
    pub to_node_id: String,
    pub strength: f64,
    pub edge_type: EdgeType,
    pub label: Option<String>,
}

// ---------------------------------------------------------------------------
// CanvasEvent — the main event enum sent to the frontend
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum CanvasEvent {
    #[serde(rename_all = "camelCase")]
    AddNode {
        id: String,
        timestamp: i64,
        node_id: String,
        text: String,
        x: f64,
        y: f64,
        node_type: NodeType,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    RemoveNode {
        id: String,
        timestamp: i64,
        node_id: String,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    AddEdge {
        id: String,
        timestamp: i64,
        edge_id: String,
        from_node_id: String,
        to_node_id: String,
        strength: f64,
        edge_type: EdgeType,
        label: Option<String>,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    UpdateTheme {
        id: String,
        timestamp: i64,
        emotion_state: EmotionState,
        confidence: f64,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    SurfaceMemory {
        id: String,
        timestamp: i64,
        node_id: String,
        text: String,
        relevance: f64,
        fade_in_ms: u32,
        source_timestamp: i64,
        vault_path: String,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    MorphLayout {
        id: String,
        timestamp: i64,
        from_layout: LayoutMode,
        to_layout: LayoutMode,
        duration_ms: u32,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    ConnectionStrengthened {
        id: String,
        timestamp: i64,
        edge_id: String,
        from_node_id: String,
        to_node_id: String,
        old_strength: f64,
        new_strength: f64,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    ReplaceConnection {
        id: String,
        timestamp: i64,
        replaces_event_id: String,
        old_edge_id: String,
        new_edge: EdgeData,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    ReviseNode {
        id: String,
        timestamp: i64,
        node_id: String,
        replaces_event_id: String,
        new_text: String,
        new_node_type: NodeType,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    ChatMessage {
        id: String,
        timestamp: i64,
        text: String,
        tone: String,
        anchor_node_id: Option<String>,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    FollowUpQuestion {
        id: String,
        timestamp: i64,
        text: String,
        related_node_ids: Vec<String>,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    AgentThinking {
        id: String,
        timestamp: i64,
        agent_name: String,
        description: String,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    AgentDone {
        id: String,
        timestamp: i64,
        agent_name: String,
        event_count: u32,
        source_agent: String,
    },

    #[serde(rename_all = "camelCase")]
    SetPresentation {
        id: String,
        timestamp: i64,
        mode: PresentationMode,
        source_agent: String,
    },
}

// ---------------------------------------------------------------------------
// Helper to generate a new event ID
// ---------------------------------------------------------------------------

pub fn new_event_id() -> String {
    Uuid::new_v4().to_string()
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn ts() -> i64 {
        1_700_000_000
    }

    // -- AddNode serialization ------------------------------------------------

    #[test]
    fn serialize_add_node_has_all_fields() {
        let event = CanvasEvent::AddNode {
            id: "evt-1".into(),
            timestamp: ts(),
            node_id: "n-1".into(),
            text: "hello world".into(),
            x: 100.0,
            y: 200.0,
            node_type: NodeType::Thought,
            source_agent: "user".into(),
        };

        let json = serde_json::to_value(&event).unwrap();
        assert_eq!(json["type"], "AddNode");
        assert_eq!(json["id"], "evt-1");
        assert_eq!(json["timestamp"], 1_700_000_000_i64);
        assert_eq!(json["nodeId"], "n-1");
        assert_eq!(json["text"], "hello world");
        assert_eq!(json["x"], 100.0);
        assert_eq!(json["y"], 200.0);
        assert_eq!(json["nodeType"], "thought");
        assert_eq!(json["sourceAgent"], "user");
    }

    // -- Roundtrip for every variant -----------------------------------------

    fn roundtrip(event: &CanvasEvent) {
        let json = serde_json::to_string(event).unwrap();
        let back: CanvasEvent = serde_json::from_str(&json).unwrap();
        assert_eq!(*event, back);
    }

    #[test]
    fn roundtrip_add_node() {
        roundtrip(&CanvasEvent::AddNode {
            id: new_event_id(),
            timestamp: ts(),
            node_id: "n-1".into(),
            text: "thought".into(),
            x: 0.0,
            y: 0.0,
            node_type: NodeType::Thought,
            source_agent: "user".into(),
        });
    }

    #[test]
    fn roundtrip_remove_node() {
        roundtrip(&CanvasEvent::RemoveNode {
            id: new_event_id(),
            timestamp: ts(),
            node_id: "n-1".into(),
            source_agent: "user".into(),
        });
    }

    #[test]
    fn roundtrip_add_edge() {
        roundtrip(&CanvasEvent::AddEdge {
            id: new_event_id(),
            timestamp: ts(),
            edge_id: "e-1".into(),
            from_node_id: "n-1".into(),
            to_node_id: "n-2".into(),
            strength: 0.8,
            edge_type: EdgeType::UserCreated,
            label: Some("related".into()),
            source_agent: "diagrammer".into(),
        });
    }

    #[test]
    fn roundtrip_update_theme() {
        roundtrip(&CanvasEvent::UpdateTheme {
            id: new_event_id(),
            timestamp: ts(),
            emotion_state: EmotionState::Anxious,
            confidence: 0.75,
            source_agent: "emotion".into(),
        });
    }

    #[test]
    fn roundtrip_surface_memory() {
        roundtrip(&CanvasEvent::SurfaceMemory {
            id: new_event_id(),
            timestamp: ts(),
            node_id: "n-mem".into(),
            text: "remember this".into(),
            relevance: 0.9,
            fade_in_ms: 300,
            source_timestamp: 1_600_000_000,
            vault_path: "/notes/journal.md".into(),
            source_agent: "memory".into(),
        });
    }

    #[test]
    fn roundtrip_morph_layout() {
        roundtrip(&CanvasEvent::MorphLayout {
            id: new_event_id(),
            timestamp: ts(),
            from_layout: LayoutMode::CanvasPrimary,
            to_layout: LayoutMode::Split,
            duration_ms: 500,
            source_agent: "layout".into(),
        });
    }

    #[test]
    fn roundtrip_connection_strengthened() {
        roundtrip(&CanvasEvent::ConnectionStrengthened {
            id: new_event_id(),
            timestamp: ts(),
            edge_id: "e-1".into(),
            from_node_id: "n-1".into(),
            to_node_id: "n-2".into(),
            old_strength: 0.3,
            new_strength: 0.7,
            source_agent: "diagrammer".into(),
        });
    }

    #[test]
    fn roundtrip_replace_connection() {
        roundtrip(&CanvasEvent::ReplaceConnection {
            id: new_event_id(),
            timestamp: ts(),
            replaces_event_id: "evt-old".into(),
            old_edge_id: "e-old".into(),
            new_edge: EdgeData {
                edge_id: "e-new".into(),
                from_node_id: "n-1".into(),
                to_node_id: "n-3".into(),
                strength: 0.9,
                edge_type: EdgeType::Causal,
                label: None,
            },
            source_agent: "diagrammer".into(),
        });
    }

    #[test]
    fn roundtrip_revise_node() {
        roundtrip(&CanvasEvent::ReviseNode {
            id: new_event_id(),
            timestamp: ts(),
            node_id: "n-1".into(),
            replaces_event_id: "evt-prev".into(),
            new_text: "revised text".into(),
            new_node_type: NodeType::Diagram,
            source_agent: "chat".into(),
        });
    }

    #[test]
    fn roundtrip_chat_message() {
        roundtrip(&CanvasEvent::ChatMessage {
            id: new_event_id(),
            timestamp: ts(),
            text: "How are you?".into(),
            tone: "warm".into(),
            anchor_node_id: Some("n-1".into()),
            source_agent: "chat".into(),
        });
    }

    #[test]
    fn roundtrip_follow_up_question() {
        roundtrip(&CanvasEvent::FollowUpQuestion {
            id: new_event_id(),
            timestamp: ts(),
            text: "Tell me more?".into(),
            related_node_ids: vec!["n-1".into(), "n-2".into()],
            source_agent: "chat".into(),
        });
    }

    #[test]
    fn roundtrip_agent_thinking() {
        roundtrip(&CanvasEvent::AgentThinking {
            id: new_event_id(),
            timestamp: ts(),
            agent_name: "diagrammer".into(),
            description: "Analyzing connections...".into(),
            source_agent: "diagrammer".into(),
        });
    }

    #[test]
    fn roundtrip_agent_done() {
        roundtrip(&CanvasEvent::AgentDone {
            id: new_event_id(),
            timestamp: ts(),
            agent_name: "diagrammer".into(),
            event_count: 5,
            source_agent: "diagrammer".into(),
        });
    }

    #[test]
    fn roundtrip_set_presentation() {
        roundtrip(&CanvasEvent::SetPresentation {
            id: new_event_id(),
            timestamp: ts(),
            mode: PresentationMode::Focused,
            source_agent: "layout".into(),
        });
    }

    // -- Serde tag produces correct "type" field ------------------------------

    #[test]
    fn serde_tag_is_variant_name() {
        let variants: Vec<(&str, CanvasEvent)> = vec![
            ("AddNode", CanvasEvent::AddNode {
                id: "a".into(), timestamp: 0, node_id: "n".into(),
                text: "t".into(), x: 0.0, y: 0.0,
                node_type: NodeType::Thought, source_agent: "u".into(),
            }),
            ("RemoveNode", CanvasEvent::RemoveNode {
                id: "a".into(), timestamp: 0, node_id: "n".into(),
                source_agent: "u".into(),
            }),
            ("AddEdge", CanvasEvent::AddEdge {
                id: "a".into(), timestamp: 0, edge_id: "e".into(),
                from_node_id: "n1".into(), to_node_id: "n2".into(),
                strength: 1.0, edge_type: EdgeType::Associative,
                label: None, source_agent: "u".into(),
            }),
            ("UpdateTheme", CanvasEvent::UpdateTheme {
                id: "a".into(), timestamp: 0,
                emotion_state: EmotionState::Neutral,
                confidence: 0.5, source_agent: "u".into(),
            }),
            ("ChatMessage", CanvasEvent::ChatMessage {
                id: "a".into(), timestamp: 0, text: "hi".into(),
                tone: "neutral".into(), anchor_node_id: None,
                source_agent: "u".into(),
            }),
            ("AgentThinking", CanvasEvent::AgentThinking {
                id: "a".into(), timestamp: 0,
                agent_name: "x".into(), description: "d".into(),
                source_agent: "u".into(),
            }),
            ("AgentDone", CanvasEvent::AgentDone {
                id: "a".into(), timestamp: 0,
                agent_name: "x".into(), event_count: 0,
                source_agent: "u".into(),
            }),
            ("SetPresentation", CanvasEvent::SetPresentation {
                id: "a".into(), timestamp: 0,
                mode: PresentationMode::Overview,
                source_agent: "u".into(),
            }),
        ];

        for (expected_tag, event) in variants {
            let json = serde_json::to_value(&event).unwrap();
            assert_eq!(
                json["type"].as_str().unwrap(),
                expected_tag,
                "Wrong tag for variant {expected_tag}"
            );
        }
    }

    // -- NodeType serializes to lowercase -------------------------------------

    #[test]
    fn node_type_serializes_lowercase() {
        assert_eq!(serde_json::to_string(&NodeType::Thought).unwrap(), r#""thought""#);
        assert_eq!(serde_json::to_string(&NodeType::Diagram).unwrap(), r#""diagram""#);
        assert_eq!(serde_json::to_string(&NodeType::Memory).unwrap(), r#""memory""#);
        assert_eq!(serde_json::to_string(&NodeType::ChatAnchor).unwrap(), r#""chatanchor""#);
        assert_eq!(serde_json::to_string(&NodeType::Cluster).unwrap(), r#""cluster""#);
    }

    // -- EdgeType serializes to kebab-case ------------------------------------

    #[test]
    fn edge_type_serializes_kebab_case() {
        assert_eq!(serde_json::to_string(&EdgeType::UserCreated).unwrap(), r#""user-created""#);
        assert_eq!(serde_json::to_string(&EdgeType::AgentInferred).unwrap(), r#""agent-inferred""#);
        assert_eq!(serde_json::to_string(&EdgeType::Causal).unwrap(), r#""causal""#);
        assert_eq!(serde_json::to_string(&EdgeType::Associative).unwrap(), r#""associative""#);
    }

    // -- LayoutMode serializes to kebab-case ----------------------------------

    #[test]
    fn layout_mode_serializes_kebab_case() {
        assert_eq!(serde_json::to_string(&LayoutMode::CanvasPrimary).unwrap(), r#""canvas-primary""#);
        assert_eq!(serde_json::to_string(&LayoutMode::Split).unwrap(), r#""split""#);
        assert_eq!(serde_json::to_string(&LayoutMode::ChatPrimary).unwrap(), r#""chat-primary""#);
        assert_eq!(serde_json::to_string(&LayoutMode::ImmersiveCanvas).unwrap(), r#""immersive-canvas""#);
    }

    // -- Optional fields omitted when None ------------------------------------

    #[test]
    fn optional_anchor_node_id_omitted_when_none() {
        let event = CanvasEvent::ChatMessage {
            id: "evt-1".into(),
            timestamp: ts(),
            text: "hello".into(),
            tone: "calm".into(),
            anchor_node_id: None,
            source_agent: "chat".into(),
        };

        let json = serde_json::to_value(&event).unwrap();
        // With serde's default, None serializes as null in JSON.
        // When using skip_serializing_if, it would be absent entirely.
        // The default tagged enum behavior includes the field as null.
        assert!(
            json.get("anchorNodeId").is_none()
                || json["anchorNodeId"].is_null(),
            "anchorNodeId should be null or absent when None"
        );
    }

    #[test]
    fn optional_anchor_node_id_present_when_some() {
        let event = CanvasEvent::ChatMessage {
            id: "evt-1".into(),
            timestamp: ts(),
            text: "hello".into(),
            tone: "calm".into(),
            anchor_node_id: Some("n-42".into()),
            source_agent: "chat".into(),
        };

        let json = serde_json::to_value(&event).unwrap();
        assert_eq!(json["anchorNodeId"], "n-42");
    }

    #[test]
    fn optional_label_omitted_when_none() {
        let event = CanvasEvent::AddEdge {
            id: "evt-1".into(),
            timestamp: ts(),
            edge_id: "e-1".into(),
            from_node_id: "n-1".into(),
            to_node_id: "n-2".into(),
            strength: 0.5,
            edge_type: EdgeType::Associative,
            label: None,
            source_agent: "diagrammer".into(),
        };

        let json = serde_json::to_value(&event).unwrap();
        assert!(
            json.get("label").is_none() || json["label"].is_null(),
            "label should be null or absent when None"
        );
    }

    // -- new_event_id produces valid UUIDs ------------------------------------

    #[test]
    fn new_event_id_produces_uuid() {
        let id = new_event_id();
        assert!(uuid::Uuid::parse_str(&id).is_ok(), "new_event_id should produce a valid UUID");
    }
}
