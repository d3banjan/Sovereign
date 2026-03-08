interface Stroke {
  points: Array<{ x: number; y: number }>;
  opacity: number;
  hue: number;
  width: number;
  born: number;
}

interface SemanticLine {
  from: { x: number; y: number };
  to: { x: number; y: number };
  strength: number;
  born: number;
}

const MAX_STROKES = 30;
const STROKE_LIFETIME_MS = 12000;

export class DoodleEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private strokes: Stroke[] = [];
  private semanticLines: SemanticLine[] = [];
  private animFrameId = 0;
  private typingIntensity = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
  }

  start() {
    this.resize();
    this.animFrameId = requestAnimationFrame((t) => this.render(t));
  }

  stop() {
    cancelAnimationFrame(this.animFrameId);
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.ctx.scale(dpr, dpr);
  }

  setSemanticField(connections: Array<{from: {x: number; y: number}; to: {x: number; y: number}; strength: number}>): void {
    const now = performance.now();
    this.semanticLines = connections.map(c => ({
      ...c,
      born: now,
    }));
  }

  onKeystroke(speed: number) {
    this.typingIntensity = Math.min(1, speed / 8);

    // Generate a new stroke based on typing rhythm
    const w = this.canvas.getBoundingClientRect().width;
    const h = this.canvas.getBoundingClientRect().height;

    const points: Array<{ x: number; y: number }> = [];
    const startX = Math.random() * w;
    const startY = Math.random() * h;
    const segments = 3 + Math.floor(Math.random() * 4);

    let cx = startX;
    let cy = startY;
    for (let i = 0; i < segments; i++) {
      cx += (Math.random() - 0.5) * 80 * (1 + this.typingIntensity);
      cy += (Math.random() - 0.5) * 60 * (1 + this.typingIntensity);
      points.push({ x: cx, y: cy });
    }

    this.strokes.push({
      points,
      opacity: 0.05 + this.typingIntensity * 0.04,
      hue: 30 + Math.random() * 20,
      width: 0.5 + Math.random() * 1.5,
      born: performance.now(),
    });

    // Prune old strokes
    if (this.strokes.length > MAX_STROKES) {
      this.strokes.shift();
    }
  }

  private render(time: number) {
    const { width, height } = this.canvas.getBoundingClientRect();
    this.ctx.clearRect(0, 0, width, height);

    const now = performance.now();
    this.strokes = this.strokes.filter((s) => now - s.born < STROKE_LIFETIME_MS);

    for (const stroke of this.strokes) {
      const age = now - stroke.born;
      const life = 1 - age / STROKE_LIFETIME_MS;
      const alpha = stroke.opacity * life;

      if (stroke.points.length < 2) continue;

      this.ctx.save();
      this.ctx.globalAlpha = alpha;
      this.ctx.strokeStyle = `hsla(${stroke.hue}, 20%, 50%, 1)`;
      this.ctx.lineWidth = stroke.width;
      this.ctx.lineCap = 'round';
      this.ctx.lineJoin = 'round';

      this.ctx.beginPath();
      this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);

      for (let i = 1; i < stroke.points.length - 1; i++) {
        const xc = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
        const yc = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
        this.ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, xc, yc);
      }

      const last = stroke.points[stroke.points.length - 1];
      this.ctx.lineTo(last.x, last.y);
      this.ctx.stroke();
      this.ctx.restore();
    }

    // Draw semantic connection lines
    for (const line of this.semanticLines) {
      const age = now - line.born;
      const fadeIn = Math.min(1, age / 2000); // Fade in over 2 seconds
      const breathe = 0.5 + 0.5 * Math.sin(time * 0.001 * Math.PI * 2 / 4000); // Pulse

      const midX = (line.from.x + line.to.x) / 2;
      const midY = (line.from.y + line.to.y) / 2;
      const dx = line.to.x - line.from.x;
      const dy = line.to.y - line.from.y;
      // Sine wave displacement for drift
      const drift = Math.sin(time * 0.0005 + midX * 0.01) * 15;
      const cpX = midX - dy * 0.2 + drift;
      const cpY = midY + dx * 0.2 + drift * 0.7;

      this.ctx.save();
      this.ctx.globalAlpha = line.strength * 0.15 * fadeIn * breathe;
      this.ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-accent-dim').trim() || 'hsla(32, 20%, 48%, 1)';
      this.ctx.lineWidth = line.strength * 1.5;
      this.ctx.lineCap = 'round';
      this.ctx.setLineDash([6, 8]);
      this.ctx.beginPath();
      this.ctx.moveTo(line.from.x, line.from.y);
      this.ctx.quadraticCurveTo(cpX, cpY, line.to.x, line.to.y);
      this.ctx.stroke();
      this.ctx.setLineDash([]);
      this.ctx.restore();
    }

    this.animFrameId = requestAnimationFrame((t) => this.render(t));
  }
}
