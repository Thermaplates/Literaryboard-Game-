import { useEffect, useRef, type MutableRefObject } from 'react';
import { ELEMENT_META, type CardRarity, type ElementType } from '@aetherboard/shared';

interface Hologram3DCanvasProps {
  element: ElementType;
  rarity?: CardRarity;
  tiltRef?: MutableRefObject<{ x: number; y: number }>;
  size?: 'sm' | 'md' | 'lg';
  showGrid?: boolean;
  className?: string;
}

type Vec3 = [number, number, number];
type Edge = [number, number];

function rotatePoint(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  let [x, y, z] = v;
  // Rotate X
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y1 = y * cx - z * sx;
  const z1 = y * sx + z * cx;
  y = y1;
  z = z1;
  // Rotate Y
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x2 = x * cy + z * sy;
  const z2 = -x * sy + z * cy;
  x = x2;
  z = z2;
  // Rotate Z
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return [x * cz - y * sz, x * sz + y * cz, z];
}

function buildGeometry(element: ElementType, t: number): { verts: Vec3[]; edges: Edge[] } {
  if (element === 'steel') {
    // Nested counter-rotating tesseract-style wireframe cubes
    const verts: Vec3[] = [];
    const edges: Edge[] = [];
    const pushCube = (s: number, angleY: number) => {
      const base = verts.length;
      const c = Math.cos(angleY);
      const sn = Math.sin(angleY);
      for (let i = 0; i < 8; i++) {
        const px = (i & 1 ? 1 : -1) * s;
        const py = (i & 2 ? 1 : -1) * s;
        const pz = (i & 4 ? 1 : -1) * s;
        verts.push([px * c + pz * sn, py, -px * sn + pz * c]);
      }
      const cubeEdges: Edge[] = [
        [0, 1], [2, 3], [4, 5], [6, 7],
        [0, 2], [1, 3], [4, 6], [5, 7],
        [0, 4], [1, 5], [2, 6], [3, 7],
      ];
      for (const [a, b] of cubeEdges) edges.push([base + a, base + b]);
    };
    pushCube(0.85, 0);
    pushCube(0.46, t * 0.9);
    for (let i = 0; i < 8; i++) edges.push([i, i + 8]);
    return { verts, edges };
  }

  if (element === 'flesh') {
    // Rotating 3D double helix
    const verts: Vec3[] = [];
    const edges: Edge[] = [];
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const y = (i / (steps - 1)) * 1.9 - 0.95;
      const a = i * 0.68 + t * 1.4;
      const r = 0.56;
      verts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
      verts.push([Math.cos(a + Math.PI) * r, y, Math.sin(a + Math.PI) * r]);
      const idx = i * 2;
      edges.push([idx, idx + 1]);
      if (i > 0) {
        edges.push([idx - 2, idx]);
        edges.push([idx - 1, idx + 1]);
      }
    }
    return { verts, edges };
  }

  if (element === 'shadow' || element === 'void') {
    // Three intersecting tilted orbital rings + inner crystal octahedron
    const verts: Vec3[] = [];
    const edges: Edge[] = [];
    const segs = element === 'void' ? 16 : 12;
    const addRing = (radius: number, tiltX: number, tiltZ: number, phase: number) => {
      const base = verts.length;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + phase;
        const p = rotatePoint([Math.cos(a) * radius, 0, Math.sin(a) * radius], tiltX, 0, tiltZ);
        verts.push(p);
        edges.push([base + i, base + ((i + 1) % segs)]);
      }
    };
    addRing(0.95, 0.55, 0.25, t * 0.5);
    addRing(0.75, -0.75, 0.95, -t * 0.8);
    if (element === 'void') {
      addRing(0.52, 1.15, -0.45, t * 1.1);
    }
    const core = verts.length;
    verts.push([0, 0.36, 0], [0, -0.36, 0], [0.36, 0, 0], [-0.36, 0, 0], [0, 0, 0.36], [0, 0, -0.36]);
    for (let i = 2; i < 6; i++) {
      edges.push([core, core + i], [core + 1, core + i]);
    }
    return { verts, edges };
  }

  if (element === 'arcane' || element === 'aether') {
    // Counter-rotating dual tetrahedra (Merkaba / Celestial Gyroscope)
    const verts: Vec3[] = [
      [0, 1.0, 0], [-0.88, -0.45, 0.52], [0.88, -0.45, 0.52], [0, -0.45, -0.95],
      [0, -1.0, 0], [-0.88, 0.45, -0.52], [0.88, 0.45, -0.52], [0, 0.45, 0.95],
    ];
    const edges: Edge[] = [
      [0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1],
      [4, 5], [4, 6], [4, 7], [5, 6], [6, 7], [7, 5],
    ];
    if (element === 'aether') {
      const base = verts.length;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.4;
        verts.push([Math.cos(a) * 1.05, Math.sin(a) * 0.25, Math.sin(a) * 1.05]);
        edges.push([base + i, base + ((i + 1) % 12)]);
      }
    }
    return { verts, edges };
  }

  if (element === 'frost') {
    // Hexagonal crystal prism + equatorial snowflake ring
    const verts: Vec3[] = [[0, 1.05, 0], [0, -1.05, 0]];
    const edges: Edge[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      verts.push([Math.cos(a) * 0.78, 0.22, Math.sin(a) * 0.78]);
      verts.push([Math.cos(a + 0.52) * 0.78, -0.22, Math.sin(a + 0.52) * 0.78]);
      const up = 2 + i * 2;
      const dn = up + 1;
      const nextUp = 2 + ((i + 1) % 6) * 2;
      const nextDn = nextUp + 1;
      edges.push([0, up], [1, dn], [up, dn], [up, nextUp], [dn, nextDn]);
    }
    return { verts, edges };
  }

  if (element === 'storm') {
    // Jagged electric diamond cage
    const verts: Vec3[] = [
      [0, 1.1, 0], [0.45, 0.35, 0.35], [-0.4, 0.25, -0.35],
      [0.35, -0.25, -0.4], [-0.45, -0.35, 0.35], [0, -1.1, 0],
      [0.9, 0, 0], [0, 0, 0.9], [-0.9, 0, 0], [0, 0, -0.9],
    ];
    const edges: Edge[] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5],
      [0, 6], [0, 7], [0, 8], [0, 9],
      [5, 6], [5, 7], [5, 8], [5, 9],
      [6, 7], [7, 8], [8, 9], [9, 6],
    ];
    return { verts, edges };
  }

  if (element === 'blood') {
    // Ruby faceted spindle obelisk
    const verts: Vec3[] = [[0, 1.12, 0], [0, -1.12, 0]];
    const edges: Edge[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const idx = 2 + i;
      const next = 2 + ((i + 1) % 5);
      verts.push([Math.cos(a) * 0.65, 0.12 * (i % 2 ? 1 : -1), Math.sin(a) * 0.65]);
      edges.push([0, idx], [1, idx], [idx, next]);
    }
    return { verts, edges };
  }

  if (element === 'nature') {
    // Rotating 3D blossom / leaf crystal ring
    const verts: Vec3[] = [[0, 0.85, 0], [0, -0.85, 0]];
    const edges: Edge[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const idx = 2 + i;
      const next = 2 + ((i + 1) % 6);
      verts.push([Math.cos(a) * 0.9, Math.sin(a * 3) * 0.18, Math.sin(a) * 0.9]);
      edges.push([0, idx], [1, idx], [idx, next]);
    }
    return { verts, edges };
  }

  if (element === 'venom') {
    // Toxic flask / double diamond
    const verts: Vec3[] = [
      [0, 1.08, 0], [0.22, 0.62, 0], [-0.22, 0.62, 0],
      [0.72, -0.25, 0], [0, -0.25, 0.72], [-0.72, -0.25, 0], [0, -0.25, -0.72],
      [0, -1.05, 0],
    ];
    const edges: Edge[] = [
      [0, 1], [0, 2], [1, 3], [2, 5], [1, 4], [2, 6],
      [3, 4], [4, 5], [5, 6], [6, 3],
      [3, 7], [4, 7], [5, 7], [6, 7],
    ];
    return { verts, edges };
  }

  if (element === 'clockwork') {
    // Counter-rotating 3D interlocking gear rings
    const verts: Vec3[] = [];
    const edges: Edge[] = [];
    const segs = 10;
    for (let ring = 0; ring < 2; ring++) {
      const base = verts.length;
      const phase = ring === 0 ? t * 0.75 : -t * 0.95;
      const tilt = ring === 0 ? 0.45 : -0.95;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + phase;
        const r = i % 2 === 0 ? 0.96 : 0.72;
        verts.push(rotatePoint([Math.cos(a) * r, 0, Math.sin(a) * r], tilt, 0, ring * 0.8));
        edges.push([base + i, base + ((i + 1) % segs)]);
      }
    }
    return { verts, edges };
  }

  if (element === 'psychic' || element === 'sound') {
    // Concentric floating 3D psionic/sonic prism & halo
    const verts: Vec3[] = [[0, 0.75, 0], [0, -0.75, 0], [0.5, 0, 0], [-0.5, 0, 0], [0, 0, 0.5], [0, 0, -0.5]];
    const edges: Edge[] = [
      [0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5],
      [2, 4], [4, 3], [3, 5], [5, 2],
    ];
    const base = verts.length;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - t * 0.6;
      verts.push([Math.cos(a) * 1.02, Math.cos(a * 2) * 0.2, Math.sin(a) * 1.02]);
      edges.push([base + i, base + ((i + 1) % 8)]);
    }
    return { verts, edges };
  }

  if (element === 'gravity' || element === 'chaos') {
    const verts: Vec3[] = [];
    const edges: Edge[] = [];
    const segs = 14;
    for (let ring = 0; ring < 3; ring++) {
      const base = verts.length;
      const r = 0.92 - ring * 0.2;
      const ph = ring % 2 === 0 ? t * 0.7 : -t * 0.9;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + ph;
        verts.push(rotatePoint([Math.cos(a) * r, 0, Math.sin(a) * r], ring * 0.7, 0, ring * 0.5));
        edges.push([base + i, base + ((i + 1) % segs)]);
      }
    }
    return { verts, edges };
  }

  if (element === 'earth') {
    // Monolith pyramid
    const verts: Vec3[] = [
      [0, 1.05, 0], [-0.85, -0.8, 0.85], [0.85, -0.8, 0.85],
      [0.85, -0.8, -0.85], [-0.85, -0.8, -0.85],
    ];
    const edges: Edge[] = [
      [0, 1], [0, 2], [0, 3], [0, 4],
      [1, 2], [2, 3], [3, 4], [4, 1],
    ];
    return { verts, edges };
  }

  if (element === 'water' || element === 'wind') {
    // Flowing toroidal wave / vortex ring
    const verts: Vec3[] = [];
    const edges: Edge[] = [];
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + t * 0.7;
      verts.push([Math.cos(a) * 0.95, Math.sin(a * 2 + t) * 0.35, Math.sin(a) * 0.95]);
      edges.push([i, (i + 1) % segs]);
    }
    return { verts, edges };
  }

  // fire: Rotating octahedron + outer orbital diamond ring
  const verts: Vec3[] = [
    [0, 1.05, 0], [0, -1.05, 0], [0.76, 0, 0], [-0.76, 0, 0], [0, 0, 0.76], [0, 0, -0.76],
    [1.05, 0.15, 0], [0, 0.15, 1.05], [-1.05, 0.15, 0], [0, 0.15, -1.05],
  ];
  const edges: Edge[] = [
    [0, 2], [0, 3], [0, 4], [0, 5],
    [1, 2], [1, 3], [1, 4], [1, 5],
    [2, 4], [4, 3], [3, 5], [5, 2],
    [6, 7], [7, 8], [8, 9], [9, 6],
  ];
  return { verts, edges };
}

export function Hologram3DCanvas({
  element,
  rarity = 'common',
  tiltRef,
  size = 'md',
  showGrid = false,
  className = '',
}: Hologram3DCanvasProps) {
  const isMobileOrReduced =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cfgRef = useRef({ element, rarity, size, showGrid });
  cfgRef.current = { element, rarity, size, showGrid };

  useEffect(() => {
    if (isMobileOrReduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;
    let lastFrameMs = 0;
    const startMs = performance.now();

    const render = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(render);
      if (document.hidden) return;
      if (now - lastFrameMs < 32) return; // Cap ~30fps to save CPU/battery
      lastFrameMs = now;

      const { element: curEl, rarity: curRarity, size: curSize, showGrid: grid } = cfgRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      const baseW = curSize === 'lg' ? 240 : curSize === 'md' ? 168 : 90;
      const baseH = curSize === 'lg' ? 320 : curSize === 'md' ? 224 : 120;
      const w = Math.round(baseW * dpr);
      const h = Math.round(baseH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);
      const t = (now - startMs) * 0.001;
      const tilt = tiltRef?.current ?? { x: 0, y: 0 };
      const color = ELEMENT_META[curEl]?.color ?? '#D4A351';
      const secondary =
        curRarity === 'mythic'
          ? '#FFFDF7'
          : curRarity === 'legendary'
            ? '#FEF08A'
            : curRarity === 'epic'
              ? '#E879F9'
              : curRarity === 'rare'
                ? '#38BDF8'
                : color;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Optional Space-Expedition style perspective blueprint grid floor
      if (grid) {
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, 0.8 * dpr);
        ctx.globalAlpha = 0.22;
        const horizonY = h * 0.56;
        const floorY = h * 0.84;
        const centerX = w * 0.5 + tilt.x * w * 0.04;
        for (let i = -4; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(centerX + i * w * 0.045, horizonY);
          ctx.lineTo(centerX + i * w * 0.14, floorY);
          ctx.stroke();
        }
        for (let r = 0; r < 5; r++) {
          const p = (r / 4) ** 1.35;
          const yLine = horizonY + (floorY - horizonY) * p;
          const halfSpan = w * (0.18 + 0.32 * p);
          ctx.beginPath();
          ctx.moveTo(centerX - halfSpan, yLine);
          ctx.lineTo(centerX + halfSpan, yLine);
          ctx.stroke();
        }
      }

      // 3D Hologram center (slightly raised above center so nameplate stays readable)
      const cx = w * 0.5 + tilt.x * w * 0.06;
      const cy = h * 0.44 + Math.sin(t * 2.1) * (h * 0.015) + tilt.y * h * 0.05;
      const scale = Math.min(w, h) * (curSize === 'sm' ? 0.25 : 0.27);
      const fov = 3.2;

      const { verts, edges } = buildGeometry(curEl, t);
      const rx = 0.36 + tilt.y * 0.45 + Math.sin(t * 0.7) * 0.14;
      const ry = t * 0.85 + tilt.x * 0.65;
      const rz = Math.sin(t * 0.45) * 0.18;

      const projected = verts.map((v) => {
        const p = rotatePoint(v, rx, ry, rz);
        const persp = fov / (fov + p[2] + 1.4);
        return {
          x: cx + p[0] * scale * persp,
          y: cy - p[1] * scale * persp,
          z: p[2],
          persp,
        };
      });

      // Outer glow pass
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.5, (curSize === 'sm' ? 1.8 : 2.6) * dpr);
      ctx.globalAlpha = curSize === 'sm' ? 0.28 : 0.35;
      ctx.beginPath();
      for (const [a, b] of edges) {
        const pa = projected[a];
        const pb = projected[b];
        if (!pa || !pb) continue;
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();

      // Crisp inner wireframe pass
      ctx.strokeStyle = secondary;
      ctx.lineWidth = Math.max(0.8, (curSize === 'sm' ? 0.85 : 1.15) * dpr);
      ctx.globalAlpha = curSize === 'sm' ? 0.55 : 0.78;
      ctx.beginPath();
      for (const [a, b] of edges) {
        const pa = projected[a];
        const pb = projected[b];
        if (!pa || !pb) continue;
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();

      // Glowing vertex nodes
      ctx.fillStyle = '#FFFDF7';
      ctx.globalAlpha = curSize === 'sm' ? 0.5 : 0.82;
      const dotR = (curSize === 'sm' ? 1.1 : 1.8) * dpr;
      for (const pt of projected) {
        if (pt.z < 0.9) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, dotR * pt.persp, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(render);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
    };
  }, [tiltRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none w-full h-full ${className}`}
    />
  );
}
