import { onMount, onCleanup, createEffect, on } from 'solid-js';
import {
  canvasState,
  moveNode,
  selectNode,
  updateViewport,
  setDragging,
} from '../../stores/canvas-store';
import { createPhysicsBridge, type PhysicsBridge } from '../../physics/canvas-physics-bridge';
import type { SpatialNode, NodeConnection } from '../../types';

interface SpatialCanvasProps {
  onNodeSelect?: (id: string | null) => void;
  /** When true, node positions are driven by the physics force engine. */
  usePhysics?: boolean;
}

export default function SpatialCanvas(props: SpatialCanvasProps) {
  let canvasEl: HTMLCanvasElement | undefined;
  let ctx: CanvasRenderingContext2D | null = null;
  let animFrameId: number = 0;
  let resizeObserver: ResizeObserver | null = null;
  let physicsBridge: PhysicsBridge | null = null;

  // Interaction state
  let isPanning = false;
  let isDraggingNode = false;
  let dragNodeId: string | null = null;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // CSS pixel dimensions (updated on resize)
  let cssWidth = 0;
  let cssHeight = 0;

  // Constellation stars
  const stars: Array<{ x: number; y: number; r: number; speed: number }> = [];
  for (let i = 0; i < 60; i++) {
    stars.push({
      x: Math.random() * 4000 - 2000,
      y: Math.random() * 4000 - 2000,
      r: Math.random() * 1.5 + 0.3,
      speed: Math.random() * 0.1 + 0.02,
    });
  }

  function screenToWorld(sx: number, sy: number): [number, number] {
    const vp = canvasState.viewport;
    return [
      (sx - cssWidth / 2) / vp.zoom - vp.offsetX,
      (sy - cssHeight / 2) / vp.zoom - vp.offsetY,
    ];
  }

  function worldToScreen(wx: number, wy: number): [number, number] {
    const vp = canvasState.viewport;
    return [
      (wx + vp.offsetX) * vp.zoom + cssWidth / 2,
      (wy + vp.offsetY) * vp.zoom + cssHeight / 2,
    ];
  }

  function hitTestNode(sx: number, sy: number): string | null {
    const [wx, wy] = screenToWorld(sx, sy);
    const nodes = canvasState.nodes;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (wx >= n.x - n.width / 2 && wx <= n.x + n.width / 2 &&
          wy >= n.y - n.height / 2 && wy <= n.y + n.height / 2) {
        return n.id;
      }
    }
    return null;
  }

  function getComputedColors() {
    const style = getComputedStyle(document.documentElement);
    return {
      bgPrimary: style.getPropertyValue('--color-bg-primary').trim() || '#1a1a18',
      bgSurface: style.getPropertyValue('--color-bg-surface').trim() || '#2a2a27',
      textPrimary: style.getPropertyValue('--color-text-primary').trim() || '#e8e4dd',
      textSecondary: style.getPropertyValue('--color-text-secondary').trim() || '#a8a49c',
      textMuted: style.getPropertyValue('--color-text-muted').trim() || '#6b6860',
      accent: style.getPropertyValue('--color-accent').trim() || '#c4a882',
      accentDim: style.getPropertyValue('--color-accent-dim').trim() || '#8a7a64',
      glowColor: style.getPropertyValue('--glow-color').trim() || 'hsl(32, 20%, 50%)',
      glowRadius: style.getPropertyValue('--glow-radius').trim() || '40px',
      glowIntensity: style.getPropertyValue('--glow-intensity').trim() || '0.15',
    };
  }

  function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  function drawNode(ctx: CanvasRenderingContext2D, node: SpatialNode, colors: any, isSelected: boolean) {
    const vp = canvasState.viewport;
    const [sx, sy] = worldToScreen(node.x, node.y);
    const w = node.width * vp.zoom;
    const h = node.height * vp.zoom;
    const r = 12 * vp.zoom;

    // Skip if off screen
    if (sx + w / 2 < 0 || sx - w / 2 > cssWidth ||
        sy + h / 2 < 0 || sy - h / 2 > cssHeight) return;

    ctx.save();
    ctx.globalAlpha = node.opacity;

    // Ambient glow behind node
    const glowColor = colors.glowColor || 'hsla(32, 20%, 50%, 0.15)';
    const glowRadius = parseFloat(colors.glowRadius || '40');
    const glowIntensity = parseFloat(colors.glowIntensity || '0.15');
    const glowSize = Math.max(w, h) * 0.8 + glowRadius * vp.zoom;
    const glowGrad = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowSize);
    glowGrad.addColorStop(0, glowColor.replace(')', `, ${glowIntensity})`).replace('hsl(', 'hsla('));
    glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(sx - glowSize, sy - glowSize, glowSize * 2, glowSize * 2);

    // Shadow
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = isSelected ? 20 : 8;
    ctx.shadowOffsetY = 2;

    // Rounded rect
    const x = sx - w / 2;
    const y = sy - h / 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = isSelected ? colors.bgSurface : colors.bgSurface;
    ctx.fill();

    if (isSelected) {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Text
    const fontSize = Math.max(11, 14 * vp.zoom);
    ctx.font = `${fontSize}px Inter, sans-serif`;
    ctx.fillStyle = colors.textPrimary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const padding = 16 * vp.zoom;
    const lines = wrapText(ctx, node.text, w - padding * 2);
    const lineHeight = fontSize * 1.5;
    const textStartY = y + padding;

    for (let i = 0; i < Math.min(lines.length, 4); i++) {
      let line = lines[i];
      if (i === 3 && lines.length > 4) line = line.slice(0, -3) + '...';
      ctx.fillText(line, x + padding, textStartY + i * lineHeight);
    }

    ctx.restore();
  }

  function drawConnection(ctx: CanvasRenderingContext2D, conn: NodeConnection, colors: any) {
    const fromNode = canvasState.nodes.find((n) => n.id === conn.fromId);
    const toNode = canvasState.nodes.find((n) => n.id === conn.toId);
    if (!fromNode || !toNode) return;

    const [x1, y1] = worldToScreen(fromNode.x, fromNode.y);
    const [x2, y2] = worldToScreen(toNode.x, toNode.y);

    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const cpX = midX - dy * 0.15;
    const cpY = midY + dx * 0.15;

    ctx.save();
    ctx.globalAlpha = conn.strength * 0.5;
    ctx.strokeStyle = colors.accentDim;
    ctx.lineWidth = conn.strength * 2;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cpX, cpY, x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawStars(ctx: CanvasRenderingContext2D, colors: any, time: number) {
    ctx.save();
    ctx.fillStyle = colors.textMuted;
    for (const star of stars) {
      const drift = Math.sin(time * star.speed) * 2;
      const [sx, sy] = worldToScreen(star.x + drift, star.y + drift * 0.7);
      ctx.globalAlpha = 0.15 + Math.sin(time * star.speed + star.x) * 0.08;
      ctx.beginPath();
      ctx.arc(sx, sy, star.r * canvasState.viewport.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function render(time: number) {
    if (!ctx || !canvasEl) return;

    const w = cssWidth;
    const h = cssHeight;
    const colors = getComputedColors();

    // Clear (use backing store dimensions to clear everything)
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

    // Background constellation
    drawStars(ctx, colors, time * 0.001);

    // Ambient volumetric light at viewport center
    const glowColor = colors.glowColor || 'hsl(32, 20%, 50%)';
    const ambientSize = Math.max(w, h) * 0.6;
    const ambientGrad = ctx.createRadialGradient(
      w / 2, h / 2, 0,
      w / 2, h / 2, ambientSize
    );
    const ambientIntensity = parseFloat(colors.glowIntensity || '0.15') * 0.3;
    ambientGrad.addColorStop(0, glowColor.replace(')', `, ${ambientIntensity})`).replace('hsl(', 'hsla('));
    ambientGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ambientGrad;
    ctx.fillRect(0, 0, w, h);

    // Connections
    for (const conn of canvasState.connections) {
      drawConnection(ctx, conn, colors);
    }

    // Nodes
    for (const node of canvasState.nodes) {
      drawNode(ctx, node, colors, node.id === canvasState.selectedNodeId);
    }

    animFrameId = requestAnimationFrame(render);
  }

  function handleMouseDown(e: MouseEvent) {
    const rect = canvasEl!.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const hitId = hitTestNode(sx, sy);

    if (hitId) {
      isDraggingNode = true;
      dragNodeId = hitId;
      selectNode(hitId);
      props.onNodeSelect?.(hitId);
      // Pin the node in the physics engine while the user drags it
      if (props.usePhysics && physicsBridge) {
        physicsBridge.pinNode(hitId);
      }
    } else {
      isPanning = true;
      selectNode(null);
      props.onNodeSelect?.(null);
    }

    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    setDragging(true);
  }

  function handleMouseMove(e: MouseEvent) {
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;

    if (isPanning) {
      const vp = canvasState.viewport;
      updateViewport({
        offsetX: vp.offsetX + dx / vp.zoom,
        offsetY: vp.offsetY + dy / vp.zoom,
      });
    } else if (isDraggingNode && dragNodeId) {
      const vp = canvasState.viewport;
      const node = canvasState.nodes.find((n) => n.id === dragNodeId);
      if (node) {
        moveNode(dragNodeId, node.x + dx / vp.zoom, node.y + dy / vp.zoom);
      }
    }
  }

  function handleMouseUp() {
    // Unpin the node in the physics engine now that the user released it
    if (props.usePhysics && physicsBridge && isDraggingNode && dragNodeId) {
      physicsBridge.unpinNode(dragNodeId);
    }
    isPanning = false;
    isDraggingNode = false;
    dragNodeId = null;
    setDragging(false);
  }

  function handleWheel(e: WheelEvent) {
    e.preventDefault();
    const vp = canvasState.viewport;
    const zoomFactor = e.deltaY > 0 ? 0.92 : 1.08;
    const newZoom = Math.min(3, Math.max(0.2, vp.zoom * zoomFactor));
    updateViewport({ zoom: newZoom });
  }

  onMount(() => {
    if (!canvasEl) return;
    ctx = canvasEl.getContext('2d');

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvasEl!.getBoundingClientRect();
      cssWidth = rect.width;
      cssHeight = rect.height;
      canvasEl!.width = rect.width * dpr;
      canvasEl!.height = rect.height * dpr;
      ctx!.scale(dpr, dpr);
    };

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvasEl);
    resize();

    canvasEl.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    canvasEl.addEventListener('wheel', handleWheel, { passive: false });

    animFrameId = requestAnimationFrame(render);

    // Start physics bridge if requested
    if (props.usePhysics) {
      physicsBridge = createPhysicsBridge();
      physicsBridge.start();
    }
  });

  onCleanup(() => {
    cancelAnimationFrame(animFrameId);
    if (physicsBridge) {
      physicsBridge.stop();
      physicsBridge = null;
    }
    resizeObserver?.disconnect();
    canvasEl?.removeEventListener('mousedown', handleMouseDown);
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', handleMouseUp);
    canvasEl?.removeEventListener('wheel', handleWheel);
  });

  return (
    <canvas
      ref={canvasEl}
      style={{
        position: 'fixed',
        inset: '0',
        width: '100%',
        height: '100%',
        cursor: isPanning ? 'grabbing' : 'default',
        'background-color': 'transparent',
      }}
    />
  );
}
