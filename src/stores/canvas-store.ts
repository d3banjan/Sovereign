import { createRoot } from 'solid-js';
import { createStore, produce } from 'solid-js/store';
import type { SpatialNode, NodeConnection, CanvasViewport, EmotionState } from '../types';

export interface CanvasState {
  nodes: SpatialNode[];
  connections: NodeConnection[];
  viewport: CanvasViewport;
  selectedNodeId: string | null;
  isDragging: boolean;
}

const { state, setState } = createRoot(() => {
  const [state, setState] = createStore<CanvasState>({
    nodes: [],
    connections: [],
    viewport: { offsetX: 0, offsetY: 0, zoom: 1 },
    selectedNodeId: null,
    isDragging: false,
  });
  return { state, setState };
});

export { state as canvasState };

export function addNode(node: SpatialNode): void {
  setState('nodes', (nodes) => [...nodes, node]);
}

export function addNodes(newNodes: SpatialNode[]): void {
  setState('nodes', (nodes) => [...nodes, ...newNodes]);
}

export function moveNode(id: string, x: number, y: number): void {
  setState('nodes', (n) => n.id === id, { x, y });
}

export function updateNodeOpacity(id: string, opacity: number): void {
  setState('nodes', (n) => n.id === id, { opacity });
}

export function removeNode(id: string): void {
  setState(produce((s) => {
    s.nodes = s.nodes.filter((n) => n.id !== id);
    s.connections = s.connections.filter(
      (c) => c.fromId !== id && c.toId !== id
    );
    if (s.selectedNodeId === id) s.selectedNodeId = null;
  }));
}

export function selectNode(id: string | null): void {
  setState('selectedNodeId', id);
}

export function addConnection(conn: NodeConnection): void {
  setState('connections', (conns) => [...conns, conn]);
}

export function addConnections(conns: NodeConnection[]): void {
  setState('connections', (existing) => [...existing, ...conns]);
}

export function removeConnection(id: string): void {
  setState('connections', (conns) => conns.filter((c) => c.id !== id));
}

export function updateViewport(vp: Partial<CanvasViewport>): void {
  setState('viewport', (prev) => ({ ...prev, ...vp }));
}

export function setDragging(v: boolean): void {
  setState('isDragging', v);
}

export function loadState(
  nodes: SpatialNode[],
  connections: NodeConnection[],
  viewport: CanvasViewport
): void {
  setState({ nodes, connections, viewport, selectedNodeId: null, isDragging: false });
}

export function clearAll(): void {
  setState({ nodes: [], connections: [], selectedNodeId: null });
}
