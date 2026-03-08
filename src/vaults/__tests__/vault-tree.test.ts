import { describe, it, expect, beforeEach } from 'vitest';
import { createVaultTree, VaultTree, Vault } from '~/vaults/vault-tree';

describe('VaultTree', () => {
  let tree: VaultTree;

  beforeEach(() => {
    tree = createVaultTree();
  });

  // ─── Tree Operations ───────────────────────────────────────────────

  describe('tree operations', () => {
    it('creates root vaults with null parentId', () => {
      const work = tree.createVault('work', null);
      const personal = tree.createVault('personal', null);
      const learning = tree.createVault('learning', null);

      expect(work.name).toBe('work');
      expect(work.parentId).toBeNull();
      expect(work.path).toBe('work');
      expect(work.id).toBeDefined();
      expect(work.createdAt).toBeGreaterThan(0);

      expect(personal.path).toBe('personal');
      expect(learning.path).toBe('learning');
    });

    it('creates nested vaults with correct paths', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      expect(migration.parentId).toBe(work.id);
      expect(migration.path).toBe('work/migration-project');

      expect(backend.parentId).toBe(migration.id);
      expect(backend.path).toBe('work/migration-project/backend');
    });

    it('gets a vault by path', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      tree.createVault('backend', migration.id);

      const found = tree.getVaultByPath('work/migration-project/backend');
      expect(found).toBeDefined();
      expect(found!.name).toBe('backend');
      expect(found!.path).toBe('work/migration-project/backend');
    });

    it('returns undefined for a non-existent path', () => {
      tree.createVault('work', null);
      expect(tree.getVaultByPath('work/nonexistent')).toBeUndefined();
    });

    it('lists children of a vault', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const reports = tree.createVault('reports', work.id);

      const children = tree.getChildren(work.id);
      expect(children).toHaveLength(2);
      const names = children.map((c) => c.name);
      expect(names).toContain('migration-project');
      expect(names).toContain('reports');
    });

    it('returns empty array for children of a leaf vault', () => {
      const work = tree.createVault('work', null);
      expect(tree.getChildren(work.id)).toEqual([]);
    });

    it('lists root vaults as children of null', () => {
      tree.createVault('work', null);
      tree.createVault('personal', null);
      tree.createVault('learning', null);

      const roots = tree.getChildren(null);
      expect(roots).toHaveLength(3);
    });

    it('gets the full path string for any vault', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      expect(tree.getFullPath(work.id)).toBe('work');
      expect(tree.getFullPath(migration.id)).toBe('work/migration-project');
      expect(tree.getFullPath(backend.id)).toBe('work/migration-project/backend');
    });
  });

  // ─── Search Cascading ─────────────────────────────────────────────

  describe('search cascading', () => {
    it('searches the exact vault first (depth 0)', () => {
      const work = tree.createVault('work', null);
      tree.addContent(work.id, 'quarterly review notes');

      const results = tree.searchCascade(work.id, 'quarterly');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].depth).toBe(0);
      expect(results[0].vaultId).toBe(work.id);
    });

    it('cascades to parent when no match in child (depth 1)', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);

      tree.addContent(work.id, 'company-wide quarterly OKRs');
      // migration has no content matching 'OKRs'

      const results = tree.searchCascade(migration.id, 'OKRs');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].depth).toBe(1);
      expect(results[0].vaultId).toBe(work.id);
    });

    it('cascades up multiple levels to grandparent (depth 2)', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      tree.addContent(work.id, 'annual performance review');

      const results = tree.searchCascade(backend.id, 'performance review');
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results[0].depth).toBe(2);
      expect(results[0].vaultId).toBe(work.id);
    });

    it('returns results from multiple vault levels tagged with correct depth', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      tree.addContent(work.id, 'Django setup notes');
      tree.addContent(migration.id, 'Django migration plan');
      tree.addContent(backend.id, 'Django model schemas');

      const results = tree.searchCascade(backend.id, 'Django');
      expect(results.length).toBe(3);

      const depths = results.map((r) => r.depth);
      expect(depths).toContain(0); // backend
      expect(depths).toContain(1); // migration-project
      expect(depths).toContain(2); // work
    });

    it('returns empty array when no matches found in any ancestor', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);

      const results = tree.searchCascade(migration.id, 'nonexistent-topic-xyz');
      expect(results).toEqual([]);
    });
  });

  // ─── Auto-Routing ─────────────────────────────────────────────────

  describe('auto-routing', () => {
    let work: Vault;
    let personal: Vault;
    let migration: Vault;
    let backend: Vault;

    beforeEach(() => {
      work = tree.createVault('work', null);
      personal = tree.createVault('personal', null);
      tree.createVault('learning', null);

      migration = tree.createVault('migration-project', work.id);
      backend = tree.createVault('backend', migration.id);

      // Seed vaults with keywords/context so routing can classify
      tree.addContent(backend.id, 'Django migration backend API endpoints');
      tree.addContent(migration.id, 'migration project database schema refactor');
      tree.addContent(work.id, 'work tasks meetings deadlines');
      tree.addContent(personal.id, 'sleep anxiety feelings personal journal');
    });

    it('routes to deepest matching vault', () => {
      const result = tree.routeToVault('Working on the Django migration', {});
      expect(result.vault.path).toBe('work/migration-project/backend');
    });

    it('routes personal text to personal vault', () => {
      const result = tree.routeToVault("Can't sleep, feeling anxious", {});
      expect(result.vault.path).toBe('personal');
    });

    it('routes to nearest confident parent when ambiguous', () => {
      // Text mentions migration but not specifically backend
      const result = tree.routeToVault('Thinking about the database schema changes', {});
      // Should match migration-project or higher, not backend
      expect(result.vault.path).toMatch(/^work\/migration-project/);
    });

    it('accepts optional signals for routing hints', () => {
      const result = tree.routeToVault('reviewing the code', {
        emotion: 'hyperfocused',
        recentVaultId: backend.id,
      });
      // With a recent vault hint, should route to or near that vault
      expect(result.vault.path).toMatch(/^work/);
    });
  });

  // ─── Auto-Creation ─────────────────────────────────────────────────

  describe('auto-creation', () => {
    it('creates a new child vault when no existing vault matches', () => {
      const personal = tree.createVault('personal', null);
      tree.addContent(personal.id, 'personal thoughts feelings');

      const result = tree.routeToVault(
        'Learning Rust for the first time, excited about ownership model',
        {}
      );

      expect(result.created).toBe(true);
      expect(result.vault).toBeDefined();
      expect(result.vault.name).toBeTruthy();
      expect(result.vault.id).toBeDefined();
    });

    it('creates the new vault under the best-matching parent', () => {
      const work = tree.createVault('work', null);
      tree.addContent(work.id, 'work projects engineering');

      const result = tree.routeToVault(
        'Setting up the new CI/CD pipeline for deployment',
        {}
      );

      // Should create under work since it's engineering-related
      expect(result.created).toBe(true);
      expect(result.vault.parentId).toBe(work.id);
      expect(result.vault.path).toMatch(/^work\//);
    });

    it('creates a root vault when no parent matches at all', () => {
      tree.createVault('work', null);
      tree.addContent(
        tree.getVaultByPath('work')!.id,
        'work meetings deadlines'
      );

      const result = tree.routeToVault(
        'Planning my vacation to Iceland next summer',
        {}
      );

      expect(result.created).toBe(true);
      // Should be a root vault or under a new root since nothing matches
      const parent = result.vault.parentId;
      if (parent !== null) {
        // If placed under a parent, that parent should be a root
        const parentVault = tree.getVaultByPath(
          tree.getFullPath(parent)
        );
        expect(parentVault?.parentId).toBeNull();
      }
    });
  });

  // ─── Vault Consent ────────────────────────────────────────────────

  describe('vault consent', () => {
    it('sets consent explicitly on a vault', () => {
      const work = tree.createVault('work', null);
      tree.setConsent(work.id, true);
      expect(tree.getConsent(work.id)).toBe(true);

      tree.setConsent(work.id, false);
      expect(tree.getConsent(work.id)).toBe(false);
    });

    it('defaults sharingConsent to false', () => {
      const work = tree.createVault('work', null);
      expect(work.sharingConsent).toBe(false);
    });

    it('child inherits consent from parent when not explicitly set', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);

      tree.setConsent(work.id, true);

      // Child has no explicit consent, should inherit from parent
      expect(tree.getConsent(migration.id)).toBe(true);
    });

    it('child can override inherited consent', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);

      tree.setConsent(work.id, true);
      tree.setConsent(migration.id, false);

      expect(tree.getConsent(work.id)).toBe(true);
      expect(tree.getConsent(migration.id)).toBe(false);
    });

    it('consent cascades through multiple levels', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      tree.setConsent(work.id, true);

      // Neither migration nor backend have explicit consent
      expect(tree.getConsent(migration.id)).toBe(true);
      expect(tree.getConsent(backend.id)).toBe(true);
    });

    it('middle-level override stops cascade', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      tree.setConsent(work.id, true);
      tree.setConsent(migration.id, false);

      // backend inherits from migration (false), not work (true)
      expect(tree.getConsent(backend.id)).toBe(false);
    });
  });

  // ─── Reparenting ──────────────────────────────────────────────────

  describe('reparenting', () => {
    it('moves a vault to a new parent', () => {
      const work = tree.createVault('work', null);
      const personal = tree.createVault('personal', null);
      const project = tree.createVault('side-project', personal.id);

      tree.moveVault(project.id, work.id);

      const moved = tree.getVaultByPath('work/side-project');
      expect(moved).toBeDefined();
      expect(moved!.parentId).toBe(work.id);

      // Should no longer exist under personal
      expect(tree.getVaultByPath('personal/side-project')).toBeUndefined();
    });

    it('updates paths of all children when a vault is moved', () => {
      const work = tree.createVault('work', null);
      const personal = tree.createVault('personal', null);
      const project = tree.createVault('side-project', personal.id);
      tree.createVault('frontend', project.id);
      tree.createVault('api', project.id);

      tree.moveVault(project.id, work.id);

      expect(
        tree.getVaultByPath('work/side-project/frontend')
      ).toBeDefined();
      expect(
        tree.getVaultByPath('work/side-project/api')
      ).toBeDefined();

      // Old paths should be gone
      expect(
        tree.getVaultByPath('personal/side-project/frontend')
      ).toBeUndefined();
      expect(
        tree.getVaultByPath('personal/side-project/api')
      ).toBeUndefined();
    });

    it('can move a vault to root (null parent)', () => {
      const work = tree.createVault('work', null);
      const project = tree.createVault('side-project', work.id);

      tree.moveVault(project.id, null);

      const moved = tree.getVaultByPath('side-project');
      expect(moved).toBeDefined();
      expect(moved!.parentId).toBeNull();
      expect(moved!.path).toBe('side-project');
    });

    it('throws on circular reference - cannot move a vault under itself', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      expect(() => tree.moveVault(work.id, work.id)).toThrow();
    });

    it('throws on circular reference - cannot move a vault under its descendant', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);

      expect(() => tree.moveVault(work.id, backend.id)).toThrow();
    });
  });

  // ─── Cross-Vault Connections ──────────────────────────────────────

  describe('cross-vault connections', () => {
    it('canConnect always returns true (vaults never block connections)', () => {
      const work = tree.createVault('work', null);
      const personal = tree.createVault('personal', null);
      const migration = tree.createVault('migration-project', work.id);

      expect(tree.canConnect(work.id, personal.id)).toBe(true);
      expect(tree.canConnect(migration.id, personal.id)).toBe(true);
      expect(tree.canConnect(work.id, migration.id)).toBe(true);
    });

    it('canConnect returns true even for the same vault', () => {
      const work = tree.createVault('work', null);
      expect(tree.canConnect(work.id, work.id)).toBe(true);
    });

    it('getConnectionVaultPaths returns both paths for labeling', () => {
      const work = tree.createVault('work', null);
      const personal = tree.createVault('personal', null);
      const backend = tree.createVault(
        'backend',
        tree.createVault('migration-project', work.id).id
      );

      const paths = tree.getConnectionVaultPaths(backend.id, personal.id);
      expect(paths).toEqual({
        from: 'work/migration-project/backend',
        to: 'personal',
      });
    });

    it('getConnectionVaultPaths works with root-to-root connections', () => {
      const work = tree.createVault('work', null);
      const personal = tree.createVault('personal', null);

      const paths = tree.getConnectionVaultPaths(work.id, personal.id);
      expect(paths).toEqual({
        from: 'work',
        to: 'personal',
      });
    });
  });

  // ─── Deletion ─────────────────────────────────────────────────────

  describe('deletion', () => {
    it('deleting a leaf vault removes it', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);

      tree.deleteVault(migration.id);

      expect(tree.getVaultByPath('work/migration-project')).toBeUndefined();
      expect(tree.getChildren(work.id)).toHaveLength(0);
    });

    it('deleting a vault reparents its children to the deleted vault parent', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);
      const frontend = tree.createVault('frontend', migration.id);

      tree.deleteVault(migration.id);

      // Children should now be under work
      const workChildren = tree.getChildren(work.id);
      expect(workChildren).toHaveLength(2);
      const names = workChildren.map((c) => c.name);
      expect(names).toContain('backend');
      expect(names).toContain('frontend');

      // Paths should be updated
      expect(tree.getVaultByPath('work/backend')).toBeDefined();
      expect(tree.getVaultByPath('work/frontend')).toBeDefined();

      // Old paths should be gone
      expect(
        tree.getVaultByPath('work/migration-project/backend')
      ).toBeUndefined();
    });

    it('deleting a root vault reparents children to root', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const reports = tree.createVault('reports', work.id);

      tree.deleteVault(work.id);

      // Children should now be root vaults
      const migrationMoved = tree.getVaultByPath('migration-project');
      expect(migrationMoved).toBeDefined();
      expect(migrationMoved!.parentId).toBeNull();

      const reportsMoved = tree.getVaultByPath('reports');
      expect(reportsMoved).toBeDefined();
      expect(reportsMoved!.parentId).toBeNull();
    });

    it('deleting a vault does not orphan grandchildren', () => {
      const work = tree.createVault('work', null);
      const migration = tree.createVault('migration-project', work.id);
      const backend = tree.createVault('backend', migration.id);
      const models = tree.createVault('models', backend.id);

      tree.deleteVault(migration.id);

      // backend is now under work, models is still under backend
      expect(tree.getVaultByPath('work/backend/models')).toBeDefined();
    });
  });
});
