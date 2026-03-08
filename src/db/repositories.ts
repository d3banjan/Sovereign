import { getDb } from './database';
import type { SpatialNode, NodeConnection, BrainDumpEntry, CanvasViewport, EmotionState, EmbeddingRecord } from '../types';

// ─── Brain Dumps ───

export const BrainDumpRepository = {
  async save(entry: BrainDumpEntry): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('brain_dumps');
      items.push({
        id: entry.id,
        raw_text: entry.rawText,
        emotion: entry.emotion,
        created_at: entry.timestamp,
      });
      db._setStore('brain_dumps', items);
      return;
    }
    await db.execute(
      'INSERT INTO brain_dumps (id, raw_text, emotion, created_at) VALUES ($1, $2, $3, $4)',
      [entry.id, entry.rawText, entry.emotion, entry.timestamp]
    );
  },

  async getAll(): Promise<BrainDumpEntry[]> {
    const db = await getDb();
    const rows: any[] = await db.select(
      'SELECT * FROM brain_dumps WHERE deleted_at IS NULL ORDER BY created_at DESC'
    );
    return rows.map((r: any) => ({
      id: r.id,
      rawText: r.raw_text,
      timestamp: r.created_at,
      emotion: r.emotion as EmotionState,
      nodeIds: [],
    }));
  },
};

// ─── Nodes ───

export const NodeRepository = {
  async save(node: SpatialNode): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('nodes');
      items.push(this._toRow(node));
      db._setStore('nodes', items);
      return;
    }
    await db.execute(
      `INSERT OR REPLACE INTO nodes (id, brain_dump_id, text, x, y, width, height, opacity, emotion_at_creation, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [node.id, node.brainDumpId || null, node.text, node.x, node.y, node.width, node.height, node.opacity, node.emotionAtCreation, node.createdAt, Date.now()]
    );
  },

  async saveMany(nodes: SpatialNode[]): Promise<void> {
    for (const node of nodes) {
      await this.save(node);
    }
  },

  async updatePosition(id: string, x: number, y: number): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('nodes');
      const node = items.find((n: any) => n.id === id);
      if (node) { node.x = x; node.y = y; node.updated_at = Date.now(); }
      db._setStore('nodes', items);
      return;
    }
    await db.execute(
      'UPDATE nodes SET x = $1, y = $2, updated_at = $3 WHERE id = $4',
      [x, y, Date.now(), id]
    );
  },

  async softDelete(id: string): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('nodes').filter((n: any) => n.id !== id);
      db._setStore('nodes', items);
      return;
    }
    await db.execute(
      'UPDATE nodes SET deleted_at = $1 WHERE id = $2',
      [Date.now(), id]
    );
  },

  async getAll(): Promise<SpatialNode[]> {
    const db = await getDb();
    if (db._isLocalStorage) {
      return db._getStore('nodes').map(this._fromRow);
    }
    const rows: any[] = await db.select(
      'SELECT * FROM nodes WHERE deleted_at IS NULL ORDER BY created_at'
    );
    return rows.map(this._fromRow);
  },

  _toRow(node: SpatialNode): any {
    return {
      id: node.id, brain_dump_id: node.brainDumpId || null, text: node.text,
      x: node.x, y: node.y, width: node.width, height: node.height,
      opacity: node.opacity, emotion_at_creation: node.emotionAtCreation,
      created_at: node.createdAt, updated_at: Date.now(),
    };
  },

  _fromRow(r: any): SpatialNode {
    return {
      id: r.id, text: r.text, x: r.x, y: r.y, width: r.width, height: r.height,
      opacity: r.opacity ?? 1, createdAt: r.created_at, emotionAtCreation: r.emotion_at_creation || 'neutral',
      brainDumpId: r.brain_dump_id,
    };
  },
};

// ─── Connections ───

export const ConnectionRepository = {
  async save(conn: NodeConnection): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('connections');
      items.push({ id: conn.id, from_node_id: conn.fromId, to_node_id: conn.toId, strength: conn.strength, created_at: Date.now() });
      db._setStore('connections', items);
      return;
    }
    await db.execute(
      'INSERT OR REPLACE INTO connections (id, from_node_id, to_node_id, strength, created_at) VALUES ($1, $2, $3, $4, $5)',
      [conn.id, conn.fromId, conn.toId, conn.strength, Date.now()]
    );
  },

  async saveMany(conns: NodeConnection[]): Promise<void> {
    for (const c of conns) await this.save(c);
  },

  async getAll(): Promise<NodeConnection[]> {
    const db = await getDb();
    if (db._isLocalStorage) {
      return db._getStore('connections').map((r: any) => ({
        id: r.id, fromId: r.from_node_id, toId: r.to_node_id, strength: r.strength,
      }));
    }
    const rows: any[] = await db.select(
      'SELECT * FROM connections WHERE deleted_at IS NULL'
    );
    return rows.map((r: any) => ({
      id: r.id, fromId: r.from_node_id, toId: r.to_node_id, strength: r.strength,
    }));
  },
};

// ─── Viewport ───

export const ViewportRepository = {
  async save(vp: CanvasViewport): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      db._setStore('viewport_state', [{ id: 1, offset_x: vp.offsetX, offset_y: vp.offsetY, zoom: vp.zoom, updated_at: Date.now() }]);
      return;
    }
    await db.execute(
      'UPDATE viewport_state SET offset_x = $1, offset_y = $2, zoom = $3, updated_at = $4 WHERE id = 1',
      [vp.offsetX, vp.offsetY, vp.zoom, Date.now()]
    );
  },

  async get(): Promise<CanvasViewport & { updatedAt: number }> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('viewport_state');
      if (items.length > 0) {
        const r = items[0];
        return { offsetX: r.offset_x, offsetY: r.offset_y, zoom: r.zoom, updatedAt: r.updated_at };
      }
      return { offsetX: 0, offsetY: 0, zoom: 1, updatedAt: 0 };
    }
    const rows: any[] = await db.select('SELECT * FROM viewport_state WHERE id = 1');
    if (rows.length > 0) {
      const r = rows[0];
      return { offsetX: r.offset_x, offsetY: r.offset_y, zoom: r.zoom, updatedAt: r.updated_at };
    }
    return { offsetX: 0, offsetY: 0, zoom: 1, updatedAt: 0 };
  },
};

// ─── Emotion History ───

export const EmotionHistoryRepository = {
  async save(state: string, confidence: number): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('emotion_history');
      items.push({ state, confidence, recorded_at: Date.now() });
      db._setStore('emotion_history', items);
      return;
    }
    await db.execute(
      'INSERT INTO emotion_history (state, confidence, recorded_at) VALUES ($1, $2, $3)',
      [state, confidence, Date.now()]
    );
  },
};

// ─── Embeddings ───

export const EmbeddingRepository = {
  async save(record: EmbeddingRecord): Promise<void> {
    const db = await getDb();
    if (db._isLocalStorage) {
      const items = db._getStore('embeddings');
      items.push({
        id: record.id,
        brain_dump_id: record.brainDumpId,
        text: record.text,
        embedding: JSON.stringify(record.embedding),
        created_at: record.createdAt,
      });
      db._setStore('embeddings', items);
      return;
    }
    await db.execute(
      'INSERT INTO embeddings (id, brain_dump_id, text, embedding, created_at) VALUES ($1, $2, $3, $4, $5)',
      [record.id, record.brainDumpId, record.text, JSON.stringify(record.embedding), record.createdAt]
    );
  },

  async getAll(): Promise<EmbeddingRecord[]> {
    const db = await getDb();
    const rows: any[] = await db.select('SELECT * FROM embeddings ORDER BY created_at DESC');
    return rows.map((r: any) => ({
      id: r.id,
      brainDumpId: r.brain_dump_id,
      text: r.text,
      embedding: typeof r.embedding === 'string' ? JSON.parse(r.embedding) : r.embedding,
      createdAt: r.created_at,
    }));
  },
};
