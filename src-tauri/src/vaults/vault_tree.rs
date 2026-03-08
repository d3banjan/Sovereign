use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// A single vault node in the tree.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Vault {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub path: String,
    pub sharing_consent: Option<bool>,
    pub created_at: i64,
}

/// A search result tagged with the depth at which it was found.
/// Depth 0 means found in the exact vault searched, 1 = parent, 2 = grandparent, etc.
#[derive(Debug, Clone, PartialEq)]
pub struct SearchResult {
    pub vault_id: String,
    pub depth: usize,
}

/// A cross-vault connection between two vaults.
#[derive(Debug, Clone, PartialEq)]
pub struct VaultConnection {
    pub from_vault_id: String,
    pub to_vault_id: String,
}

/// Errors that can occur in VaultTree operations.
#[derive(Debug, Clone, PartialEq)]
pub enum VaultTreeError {
    VaultNotFound(String),
    CircularReference { vault_id: String, target_id: String },
    DuplicatePath(String),
}

impl std::fmt::Display for VaultTreeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            VaultTreeError::VaultNotFound(id) => write!(f, "vault not found: {}", id),
            VaultTreeError::CircularReference {
                vault_id,
                target_id,
            } => write!(
                f,
                "circular reference: cannot move {} under {}",
                vault_id, target_id
            ),
            VaultTreeError::DuplicatePath(p) => write!(f, "duplicate path: {}", p),
        }
    }
}

impl std::error::Error for VaultTreeError {}

/// Nested vault tree for organizing user thoughts.
///
/// Vaults form a tree structure (like a filesystem). Uses an in-memory
/// `HashMap<String, Vault>` as the backing store.
pub struct VaultTree {
    vaults: HashMap<String, Vault>,
    connections: Vec<VaultConnection>,
}

impl VaultTree {
    /// Create an empty vault tree.
    pub fn new() -> Self {
        Self {
            vaults: HashMap::new(),
            connections: Vec::new(),
        }
    }

    /// Create a vault. If `parent_id` is `None`, it becomes a root vault.
    /// Returns the created vault.
    pub fn create_vault(
        &mut self,
        name: &str,
        parent_id: Option<&str>,
        created_at: i64,
    ) -> Result<Vault, VaultTreeError> {
        todo!()
    }

    /// Get a vault by its path (e.g., "/work/projects/alpha").
    pub fn get_by_path(&self, path: &str) -> Option<&Vault> {
        todo!()
    }

    /// List the direct children of a vault.
    pub fn list_children(&self, vault_id: &str) -> Vec<&Vault> {
        todo!()
    }

    /// Get the full path string for any vault.
    pub fn get_full_path(&self, vault_id: &str) -> Result<String, VaultTreeError> {
        todo!()
    }

    /// Search cascade: search the given vault, then its parent, then grandparent, etc.
    /// Returns results tagged with the depth at which they were found.
    pub fn search_cascade(
        &self,
        vault_id: &str,
        _query: &str,
    ) -> Result<Vec<SearchResult>, VaultTreeError> {
        todo!()
    }

    /// Set the sharing consent for a vault.
    pub fn set_consent(
        &mut self,
        vault_id: &str,
        consent: Option<bool>,
    ) -> Result<(), VaultTreeError> {
        todo!()
    }

    /// Get the effective consent for a vault, cascading up to the parent if `None`.
    pub fn effective_consent(&self, vault_id: &str) -> Result<Option<bool>, VaultTreeError> {
        todo!()
    }

    /// Move a vault under a new parent. Updates the vault's path and all descendant paths.
    /// Rejects circular references (cannot move a vault under itself or its descendants).
    pub fn move_vault(
        &mut self,
        vault_id: &str,
        new_parent_id: Option<&str>,
    ) -> Result<(), VaultTreeError> {
        todo!()
    }

    /// Delete a vault. Its children are reparented to the deleted vault's parent
    /// (or become root vaults if the deleted vault was a root).
    pub fn delete_vault(&mut self, vault_id: &str) -> Result<(), VaultTreeError> {
        todo!()
    }

    /// Add a cross-vault connection. Always allowed regardless of consent.
    pub fn add_connection(&mut self, from_vault_id: &str, to_vault_id: &str) -> VaultConnection {
        todo!()
    }

    /// Get the paths for both vaults in a connection.
    pub fn get_connection_vault_paths(
        &self,
        connection: &VaultConnection,
    ) -> Result<(String, String), VaultTreeError> {
        todo!()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn setup() -> VaultTree {
        VaultTree::new()
    }

    #[test]
    fn create_root_vault() {
        let mut tree = setup();
        let vault = tree.create_vault("work", None, 1000).unwrap();

        assert!(!vault.id.is_empty());
        assert_eq!(vault.name, "work");
        assert!(vault.parent_id.is_none());
        assert_eq!(vault.path, "/work");
        assert_eq!(vault.created_at, 1000);
    }

    #[test]
    fn create_nested_vault_with_correct_path() {
        let mut tree = setup();
        let parent = tree.create_vault("work", None, 1000).unwrap();
        let child = tree
            .create_vault("projects", Some(&parent.id), 2000)
            .unwrap();

        assert_eq!(child.parent_id.as_deref(), Some(parent.id.as_str()));
        assert_eq!(child.path, "/work/projects");
    }

    #[test]
    fn get_vault_by_path() {
        let mut tree = setup();
        let vault = tree.create_vault("notes", None, 1000).unwrap();

        let found = tree.get_by_path("/notes").unwrap();
        assert_eq!(found.id, vault.id);
    }

    #[test]
    fn list_children_of_a_vault() {
        let mut tree = setup();
        let parent = tree.create_vault("work", None, 1000).unwrap();
        let c1 = tree
            .create_vault("alpha", Some(&parent.id), 2000)
            .unwrap();
        let c2 = tree
            .create_vault("beta", Some(&parent.id), 3000)
            .unwrap();

        let children = tree.list_children(&parent.id);
        let child_ids: Vec<&str> = children.iter().map(|v| v.id.as_str()).collect();
        assert!(child_ids.contains(&c1.id.as_str()));
        assert!(child_ids.contains(&c2.id.as_str()));
        assert_eq!(children.len(), 2);
    }

    #[test]
    fn get_full_path_string_for_any_vault() {
        let mut tree = setup();
        let root = tree.create_vault("work", None, 1000).unwrap();
        let mid = tree
            .create_vault("projects", Some(&root.id), 2000)
            .unwrap();
        let leaf = tree
            .create_vault("alpha", Some(&mid.id), 3000)
            .unwrap();

        let path = tree.get_full_path(&leaf.id).unwrap();
        assert_eq!(path, "/work/projects/alpha");
    }

    #[test]
    fn search_cascade_searches_vault_then_parent_then_grandparent() {
        let mut tree = setup();
        let root = tree.create_vault("root", None, 1000).unwrap();
        let child = tree
            .create_vault("child", Some(&root.id), 2000)
            .unwrap();
        let grandchild = tree
            .create_vault("grandchild", Some(&child.id), 3000)
            .unwrap();

        // search_cascade starting at grandchild should visit grandchild (depth 0),
        // child (depth 1), and root (depth 2).
        let results = tree.search_cascade(&grandchild.id, "query").unwrap();
        let depths: Vec<usize> = results.iter().map(|r| r.depth).collect();
        assert!(depths.contains(&0));
        assert!(depths.contains(&1));
        assert!(depths.contains(&2));
    }

    #[test]
    fn search_results_tagged_with_depth() {
        let mut tree = setup();
        let root = tree.create_vault("root", None, 1000).unwrap();
        let child = tree
            .create_vault("child", Some(&root.id), 2000)
            .unwrap();

        let results = tree.search_cascade(&child.id, "query").unwrap();
        let child_result = results.iter().find(|r| r.vault_id == child.id).unwrap();
        assert_eq!(child_result.depth, 0);

        let root_result = results.iter().find(|r| r.vault_id == root.id).unwrap();
        assert_eq!(root_result.depth, 1);
    }

    #[test]
    fn consent_defaults_to_none() {
        let mut tree = setup();
        let vault = tree.create_vault("v", None, 1000).unwrap();
        assert!(vault.sharing_consent.is_none());
    }

    #[test]
    fn set_consent_on_vault() {
        let mut tree = setup();
        let vault = tree.create_vault("v", None, 1000).unwrap();

        tree.set_consent(&vault.id, Some(true)).unwrap();

        let found = tree.get_by_path("/v").unwrap();
        assert_eq!(found.sharing_consent, Some(true));
    }

    #[test]
    fn effective_consent_cascades_up_to_parent_if_none() {
        let mut tree = setup();
        let parent = tree.create_vault("parent", None, 1000).unwrap();
        let child = tree
            .create_vault("child", Some(&parent.id), 2000)
            .unwrap();

        tree.set_consent(&parent.id, Some(true)).unwrap();
        // child consent is None, so it should inherit from parent
        let effective = tree.effective_consent(&child.id).unwrap();
        assert_eq!(effective, Some(true));
    }

    #[test]
    fn child_consent_overrides_parent() {
        let mut tree = setup();
        let parent = tree.create_vault("parent", None, 1000).unwrap();
        let child = tree
            .create_vault("child", Some(&parent.id), 2000)
            .unwrap();

        tree.set_consent(&parent.id, Some(true)).unwrap();
        tree.set_consent(&child.id, Some(false)).unwrap();

        let effective = tree.effective_consent(&child.id).unwrap();
        assert_eq!(effective, Some(false));
    }

    #[test]
    fn move_vault_reparents_and_updates_paths() {
        let mut tree = setup();
        let a = tree.create_vault("a", None, 1000).unwrap();
        let b = tree.create_vault("b", None, 2000).unwrap();
        let c = tree.create_vault("c", Some(&a.id), 3000).unwrap();

        // Move c from under a to under b
        tree.move_vault(&c.id, Some(&b.id)).unwrap();

        let moved = tree.get_by_path("/b/c").unwrap();
        assert_eq!(moved.id, c.id);
        assert_eq!(moved.parent_id.as_deref(), Some(b.id.as_str()));
    }

    #[test]
    fn move_vault_rejects_circular_reference() {
        let mut tree = setup();
        let parent = tree.create_vault("parent", None, 1000).unwrap();
        let child = tree
            .create_vault("child", Some(&parent.id), 2000)
            .unwrap();

        // Trying to move parent under child should fail
        let result = tree.move_vault(&parent.id, Some(&child.id));
        assert!(matches!(
            result,
            Err(VaultTreeError::CircularReference { .. })
        ));
    }

    #[test]
    fn delete_vault_reparents_children_to_parent() {
        let mut tree = setup();
        let root = tree.create_vault("root", None, 1000).unwrap();
        let mid = tree
            .create_vault("mid", Some(&root.id), 2000)
            .unwrap();
        let leaf = tree
            .create_vault("leaf", Some(&mid.id), 3000)
            .unwrap();

        // Delete mid; leaf should become a child of root
        tree.delete_vault(&mid.id).unwrap();

        let children = tree.list_children(&root.id);
        let child_ids: Vec<&str> = children.iter().map(|v| v.id.as_str()).collect();
        assert!(child_ids.contains(&leaf.id.as_str()));
        assert!(!child_ids.contains(&mid.id.as_str()));
    }

    #[test]
    fn delete_root_vault_reparents_children_to_root_level() {
        let mut tree = setup();
        let root = tree.create_vault("root", None, 1000).unwrap();
        let child = tree
            .create_vault("child", Some(&root.id), 2000)
            .unwrap();

        tree.delete_vault(&root.id).unwrap();

        // child should now be a root vault
        let found = tree.get_by_path("/child").unwrap();
        assert_eq!(found.id, child.id);
        assert!(found.parent_id.is_none());
    }

    #[test]
    fn cross_vault_connections_always_allowed() {
        let mut tree = setup();
        let a = tree.create_vault("a", None, 1000).unwrap();
        let b = tree.create_vault("b", None, 2000).unwrap();

        let conn = tree.add_connection(&a.id, &b.id);
        assert_eq!(conn.from_vault_id, a.id);
        assert_eq!(conn.to_vault_id, b.id);
    }

    #[test]
    fn get_connection_vault_paths_returns_both_paths() {
        let mut tree = setup();
        let a = tree.create_vault("alpha", None, 1000).unwrap();
        let b = tree.create_vault("beta", None, 2000).unwrap();

        let conn = tree.add_connection(&a.id, &b.id);
        let (path_a, path_b) = tree.get_connection_vault_paths(&conn).unwrap();
        assert_eq!(path_a, "/alpha");
        assert_eq!(path_b, "/beta");
    }
}
