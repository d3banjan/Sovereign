use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// A single event in the append-only log.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct StoredEvent {
    pub id: String,
    pub event_type: String,
    pub source_agent: String,
    pub payload: String,
    pub timestamp: i64,
    pub session_id: String,
    pub superseded_by: Option<String>,
}

/// Errors that can occur in EventLog operations.
#[derive(Debug, Clone, PartialEq)]
pub enum EventLogError {
    NoActiveSession,
    EventNotFound(String),
}

impl std::fmt::Display for EventLogError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            EventLogError::NoActiveSession => write!(f, "no active session"),
            EventLogError::EventNotFound(id) => write!(f, "event not found: {}", id),
        }
    }
}

impl std::error::Error for EventLogError {}

/// Append-only event log for persistence, replay, and analytics.
///
/// Uses an in-memory `Vec<StoredEvent>` as the backing store.
/// A SQLite adapter can be swapped in later.
pub struct EventLog {
    events: Vec<StoredEvent>,
    current_session_id: Option<String>,
}

impl EventLog {
    /// Create a new, empty event log with no active session.
    pub fn new() -> Self {
        Self {
            events: Vec::new(),
            current_session_id: None,
        }
    }

    /// Start a new session, returning the generated session id.
    pub fn start_session(&mut self) -> String {
        let session_id = uuid::Uuid::new_v4().to_string();
        self.current_session_id = Some(session_id.clone());
        session_id
    }

    /// Return the current active session id, if any.
    pub fn get_current_session_id(&self) -> Option<&str> {
        self.current_session_id.as_deref()
    }

    /// Append an event. The current session id is auto-tagged.
    /// Returns an error if no session is active.
    pub fn append(
        &mut self,
        event_type: &str,
        source_agent: &str,
        payload: &str,
        timestamp: i64,
    ) -> Result<StoredEvent, EventLogError> {
        let session_id = self
            .current_session_id
            .clone()
            .ok_or(EventLogError::NoActiveSession)?;

        let event = StoredEvent {
            id: uuid::Uuid::new_v4().to_string(),
            event_type: event_type.to_string(),
            source_agent: source_agent.to_string(),
            payload: payload.to_string(),
            timestamp,
            session_id,
            superseded_by: None,
        };

        self.events.push(event.clone());
        Ok(event)
    }

    /// Get events for a session, ordered by timestamp.
    pub fn get_by_session(&self, session_id: &str) -> Vec<&StoredEvent> {
        let mut events: Vec<&StoredEvent> = self
            .events
            .iter()
            .filter(|e| e.session_id == session_id)
            .collect();
        events.sort_by_key(|e| e.timestamp);
        events
    }

    /// Get events within a timestamp range (inclusive).
    pub fn get_by_time_range(&self, start: i64, end: i64) -> Vec<&StoredEvent> {
        self.events
            .iter()
            .filter(|e| e.timestamp >= start && e.timestamp <= end)
            .collect()
    }

    /// Get events from a specific source agent.
    pub fn get_by_agent(&self, agent: &str) -> Vec<&StoredEvent> {
        self.events
            .iter()
            .filter(|e| e.source_agent == agent)
            .collect()
    }

    /// Get events of a specific type.
    pub fn get_by_type(&self, event_type: &str) -> Vec<&StoredEvent> {
        self.events
            .iter()
            .filter(|e| e.event_type == event_type)
            .collect()
    }

    /// Replay all events for a session in timestamp order.
    pub fn replay(&self, session_id: &str) -> Vec<&StoredEvent> {
        self.get_by_session(session_id)
    }

    /// Mark an event as superseded by another event.
    pub fn mark_superseded(
        &mut self,
        event_id: &str,
        superseded_by: &str,
    ) -> Result<(), EventLogError> {
        let event = self
            .events
            .iter_mut()
            .find(|e| e.id == event_id)
            .ok_or_else(|| EventLogError::EventNotFound(event_id.to_string()))?;
        event.superseded_by = Some(superseded_by.to_string());
        Ok(())
    }

    /// Return all events that have been marked as superseded.
    pub fn get_superseded_events(&self) -> Vec<&StoredEvent> {
        self.events
            .iter()
            .filter(|e| e.superseded_by.is_some())
            .collect()
    }

    /// Count events grouped by event_type.
    pub fn count_by_type(&self) -> HashMap<String, usize> {
        let mut counts = HashMap::new();
        for event in &self.events {
            *counts.entry(event.event_type.clone()).or_insert(0) += 1;
        }
        counts
    }

    /// Count events grouped by source_agent.
    pub fn count_by_agent(&self) -> HashMap<String, usize> {
        let mut counts = HashMap::new();
        for event in &self.events {
            *counts.entry(event.source_agent.clone()).or_insert(0) += 1;
        }
        counts
    }

    /// Remove events older than the given timestamp. Returns the number removed.
    pub fn prune_older_than(&mut self, before: i64) -> usize {
        let original_len = self.events.len();
        self.events.retain(|e| e.timestamp >= before);
        original_len - self.events.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Helper: create an EventLog with an active session and return (log, session_id).
    fn setup() -> (EventLog, String) {
        let mut log = EventLog::new();
        let sid = log.start_session();
        (log, sid)
    }

    #[test]
    fn append_stores_event_with_all_fields() {
        let (mut log, sid) = setup();
        let event = log
            .append("node.created", "canvas", r#"{"text":"hello"}"#, 1000)
            .unwrap();

        assert!(!event.id.is_empty());
        assert_eq!(event.event_type, "node.created");
        assert_eq!(event.source_agent, "canvas");
        assert_eq!(event.payload, r#"{"text":"hello"}"#);
        assert_eq!(event.timestamp, 1000);
        assert_eq!(event.session_id, sid);
        assert!(event.superseded_by.is_none());
    }

    #[test]
    fn get_by_session_returns_events_in_timestamp_order() {
        let (mut log, sid) = setup();
        log.append("a", "agent1", "{}", 300).unwrap();
        log.append("b", "agent1", "{}", 100).unwrap();
        log.append("c", "agent1", "{}", 200).unwrap();

        let events = log.get_by_session(&sid);
        let timestamps: Vec<i64> = events.iter().map(|e| e.timestamp).collect();
        assert_eq!(timestamps, vec![100, 200, 300]);
    }

    #[test]
    fn get_by_session_returns_empty_for_unknown_session() {
        let (log, _sid) = setup();
        let events = log.get_by_session("nonexistent-session");
        assert!(events.is_empty());
    }

    #[test]
    fn get_by_time_range_filters_by_timestamp() {
        let (mut log, _sid) = setup();
        log.append("a", "agent", "{}", 100).unwrap();
        log.append("b", "agent", "{}", 200).unwrap();
        log.append("c", "agent", "{}", 300).unwrap();
        log.append("d", "agent", "{}", 400).unwrap();

        let events = log.get_by_time_range(200, 300);
        assert_eq!(events.len(), 2);
        assert!(events.iter().all(|e| e.timestamp >= 200 && e.timestamp <= 300));
    }

    #[test]
    fn get_by_agent_filters_by_source_agent() {
        let (mut log, _sid) = setup();
        log.append("a", "canvas", "{}", 100).unwrap();
        log.append("b", "emotion", "{}", 200).unwrap();
        log.append("c", "canvas", "{}", 300).unwrap();

        let events = log.get_by_agent("canvas");
        assert_eq!(events.len(), 2);
        assert!(events.iter().all(|e| e.source_agent == "canvas"));
    }

    #[test]
    fn get_by_type_filters_by_event_type() {
        let (mut log, _sid) = setup();
        log.append("node.created", "agent", "{}", 100).unwrap();
        log.append("node.deleted", "agent", "{}", 200).unwrap();
        log.append("node.created", "agent", "{}", 300).unwrap();

        let events = log.get_by_type("node.created");
        assert_eq!(events.len(), 2);
        assert!(events.iter().all(|e| e.event_type == "node.created"));
    }

    #[test]
    fn replay_returns_events_for_session_in_order() {
        let (mut log, sid) = setup();
        log.append("a", "agent", "{}", 300).unwrap();
        log.append("b", "agent", "{}", 100).unwrap();
        log.append("c", "agent", "{}", 200).unwrap();

        let replayed = log.replay(&sid);
        let timestamps: Vec<i64> = replayed.iter().map(|e| e.timestamp).collect();
        assert_eq!(timestamps, vec![100, 200, 300]);
    }

    #[test]
    fn mark_superseded_updates_original_event() {
        let (mut log, _sid) = setup();
        let original = log.append("a", "agent", "{}", 100).unwrap();
        let replacement = log.append("a", "agent", r#"{"v":2}"#, 200).unwrap();

        log.mark_superseded(&original.id, &replacement.id).unwrap();

        let events = log.get_by_type("a");
        let orig = events.iter().find(|e| e.id == original.id).unwrap();
        assert_eq!(orig.superseded_by.as_deref(), Some(replacement.id.as_str()));
    }

    #[test]
    fn get_superseded_events_returns_marked_events() {
        let (mut log, _sid) = setup();
        let e1 = log.append("a", "agent", "{}", 100).unwrap();
        let e2 = log.append("a", "agent", "{}", 200).unwrap();
        log.append("b", "agent", "{}", 300).unwrap();

        log.mark_superseded(&e1.id, &e2.id).unwrap();

        let superseded = log.get_superseded_events();
        assert_eq!(superseded.len(), 1);
        assert_eq!(superseded[0].id, e1.id);
    }

    #[test]
    fn count_by_type_returns_correct_counts() {
        let (mut log, _sid) = setup();
        log.append("node.created", "a", "{}", 100).unwrap();
        log.append("node.created", "a", "{}", 200).unwrap();
        log.append("node.deleted", "a", "{}", 300).unwrap();

        let counts = log.count_by_type();
        assert_eq!(counts.get("node.created"), Some(&2));
        assert_eq!(counts.get("node.deleted"), Some(&1));
    }

    #[test]
    fn count_by_agent_returns_correct_counts() {
        let (mut log, _sid) = setup();
        log.append("a", "canvas", "{}", 100).unwrap();
        log.append("b", "canvas", "{}", 200).unwrap();
        log.append("c", "emotion", "{}", 300).unwrap();

        let counts = log.count_by_agent();
        assert_eq!(counts.get("canvas"), Some(&2));
        assert_eq!(counts.get("emotion"), Some(&1));
    }

    #[test]
    fn prune_older_than_removes_old_events_returns_count() {
        let (mut log, _sid) = setup();
        log.append("a", "agent", "{}", 100).unwrap();
        log.append("b", "agent", "{}", 200).unwrap();
        log.append("c", "agent", "{}", 300).unwrap();

        let removed = log.prune_older_than(200);
        assert_eq!(removed, 1);
        // Only events with timestamp >= 200 remain
        assert_eq!(log.events.len(), 2);
    }

    #[test]
    fn start_session_creates_new_session_id() {
        let mut log = EventLog::new();
        let s1 = log.start_session();
        let s2 = log.start_session();
        assert!(!s1.is_empty());
        assert!(!s2.is_empty());
        assert_ne!(s1, s2);
    }

    #[test]
    fn get_current_session_id_returns_active_session() {
        let mut log = EventLog::new();
        assert!(log.get_current_session_id().is_none());

        let sid = log.start_session();
        assert_eq!(log.get_current_session_id(), Some(sid.as_str()));
    }

    #[test]
    fn append_auto_tags_with_current_session() {
        let (mut log, sid) = setup();
        let event = log.append("x", "agent", "{}", 100).unwrap();
        assert_eq!(event.session_id, sid);
    }

    #[test]
    fn append_without_active_session_returns_error() {
        let mut log = EventLog::new();
        let result = log.append("x", "agent", "{}", 100);
        assert_eq!(result.unwrap_err(), EventLogError::NoActiveSession);
    }
}
