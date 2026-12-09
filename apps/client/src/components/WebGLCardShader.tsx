import { useEffect, useRef, type MutableRefObject } from 'react';
import type { CardRarity, ElementType } from '@aetherboard/shared';

interface WebGLCardShaderProps {
  element: ElementType;
  rarity?: CardRarity;
  tiltRef?: MutableRefObject<{ x: number; y: number }>;
  intensity?: number;
  className?: string;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 v_uv;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_tilt;
uniform vec3 u_colorA;
uniform vec3 u_colorB;
uniform float u_mode;
uniform float u_rarity;
uniform float u_intensity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

vec3 rainbow(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}

void main() {
  vec2 uv = v_uv;
  vec2 centered = uv - 0.5;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2(centered.x * aspect, centered.y);

  // Subtle reactive parallax from 3D tilt
  vec2 parallax = p + u_tilt * 0.14;
  float t = u_time;

  // Element-driven procedural energy pattern
  float energy = 0.0;
  if (u_mode < 0.5) {
    // fire: rising flame turbulence
    float n = fbm(parallax * 3.8 - vec2(0.0, t * 0.85));
    float ember = pow(max(0.0, 1.0 - abs(uv.y - 0.35 + n * 0.35) * 2.4), 2.0);
    energy = n * 0.55 + ember * 0.45;
  } else if (u_mode < 1.5) {
    // steel: brushed holographic scanlines + specular core
    float lines = 0.5 + 0.5 * sin((uv.y * 90.0) + t * 2.0 + u_tilt.y * 6.0);
    float diag = 0.5 + 0.5 * sin((parallax.x + parallax.y) * 14.0 - t * 1.6);
    energy = lines * 0.25 + diag * 0.45 + fbm(parallax * 2.5 + t * 0.2) * 0.3;
  } else if (u_mode < 2.5) {
    // shadow: caustic dark wave
    float w1 = fbm(parallax * 3.2 + vec2(t * 0.28, -t * 0.18));
    float w2 = fbm(parallax * 5.0 - vec2(t * 0.22, w1 * 2.0));
    energy = smoothstep(0.32, 0.88, w2) * 0.85;
  } else if (u_mode < 3.5) {
    // void: cosmic nebula vortex
    float r = length(parallax);
    float a = atan(parallax.y, parallax.x) + r * 3.5 - t * 0.65;
    float swirl = 0.5 + 0.5 * sin(a * 3.0 + fbm(parallax * 4.0 + t * 0.3) * 4.0);
    energy = swirl * exp(-r * 1.1) * 1.1;
  } else if (u_mode < 4.5) {
    // flesh: bioluminescent liquid ripple
    float r = length(parallax - u_tilt * 0.08);
    float ripple = 0.5 + 0.5 * sin(r * 20.0 - t * 2.4 + fbm(parallax * 3.0) * 3.0);
    energy = ripple * 0.55 + fbm(parallax * 3.5 + t * 0.25) * 0.45;
  } else {
    // arcane: golden geometric rune prism
    float grid = abs(sin(parallax.x * 12.0 + t * 0.4)) * abs(sin(parallax.y * 12.0 - t * 0.4));
    float aura = fbm(parallax * 3.0 + vec2(0.0, t * 0.3));
    energy = pow(grid, 0.5) * 0.55 + aura * 0.5;
  }

  // Iridescent holographic Fresnel foil
  float viewAngle = dot(centered, vec2(0.7, 0.5)) * 2.2 + (u_tilt.x * 0.75 + u_tilt.y * 0.55);
  vec3 prism = rainbow(viewAngle + energy * 0.45 + t * 0.09);

  // Diagonal sweeping metallic foil highlight band (periodic + tilt-reactive)
  float sweepPos = fract(t * 0.22) * 2.6 - 0.8;
  float diagCoord = (uv.x * 0.72 + uv.y * 0.52) - (u_tilt.x * 0.22 + u_tilt.y * 0.16);
  float band = exp(-pow((diagCoord - sweepPos) * 8.5, 2.0));
  float foilRim = smoothstep(0.35, 0.5, max(abs(centered.x), abs(centered.y)));

  // Twinkling 4-point micro-sparkles
  vec2 cell = floor(uv * vec2(12.0, 16.0));
  vec2 local = fract(uv * vec2(12.0, 16.0)) - 0.5;
  float seed = hash(cell);
  float spark = 0.0;
  if (seed > mix(0.92, 0.80, u_rarity)) {
    float twinkle = pow(max(0.0, sin(t * (2.5 + seed * 3.0) + seed * 40.0)), 6.0);
    float star = max(0.0, 1.0 - (abs(local.x) * abs(local.y) * 55.0 + length(local) * 2.4));
    spark = twinkle * star * 1.4;
  }

  vec3 baseMix = mix(u_colorA, u_colorB, clamp(energy, 0.0, 1.0));
  vec3 holo = mix(baseMix, prism, 0.36 + 0.24 * u_rarity);
  vec3 finalCol =
    holo * (0.34 + 0.56 * energy) +
    mix(vec3(1.0), prism, 0.4) * band * (0.45 + 0.35 * u_rarity) +
    u_colorB * foilRim * 0.25 +
    vec3(1.0, 0.98, 0.92) * spark;

  float alpha = clamp((0.18 + 0.28 * energy + band * 0.32 + spark * 0.65) * (0.65 + 0.45 * u_rarity) * u_intensity, 0.0, 0.78);
  gl_FragColor = vec4(finalCol * alpha, alpha);
}
`;

const ELEMENT_SHADER_CFG: Record<
  ElementType,
  { mode: number; colorA: [number, number, number]; colorB: [number, number, number] }
> = {
  fire: { mode: 0, colorA: [0.88, 0.43, 0.42], colorB: [0.96, 0.68, 0.28] },
  steel: { mode: 1, colorA: [0.58, 0.64, 0.72], colorB: [0.84, 0.92, 0.98] },
  shadow: { mode: 2, colorA: [0.55, 0.16, 0.16], colorB: [0.65, 0.55, 0.98] },
  void: { mode: 3, colorA: [0.22, 0.74, 0.97], colorB: [0.85, 0.27, 0.94] },
  flesh: { mode: 4, colorA: [0.48, 0.64, 0.52], colorB: [0.22, 0.85, 0.65] },
  arcane: { mode: 5, colorA: [0.83, 0.64, 0.32], colorB: [0.99, 0.9, 0.55] },
  frost: { mode: 1, colorA: [0.4, 0.91, 0.98], colorB: [0.88, 0.96, 1.0] },
  storm: { mode: 0, colorA: [0.98, 0.8, 0.08], colorB: [0.38, 0.65, 0.98] },
  blood: { mode: 4, colorA: [0.86, 0.15, 0.15], colorB: [0.99, 0.64, 0.68] },
  aether: { mode: 5, colorA: [0.99, 0.9, 0.54], colorB: [1.0, 0.99, 0.94] },
  nature: { mode: 4, colorA: [0.13, 0.77, 0.37], colorB: [0.53, 0.94, 0.67] },
  venom: { mode: 2, colorA: [0.52, 0.8, 0.09], colorB: [0.75, 0.95, 0.39] },
  clockwork: { mode: 1, colorA: [0.98, 0.57, 0.24], colorB: [0.99, 0.88, 0.28] },
  psychic: { mode: 3, colorA: [0.91, 0.47, 0.98], colorB: [0.51, 0.55, 0.97] },
  earth: { mode: 1, colorA: [0.85, 0.47, 0.02], colorB: [0.57, 0.25, 0.05] },
  water: { mode: 4, colorA: [0.05, 0.65, 0.91], colorB: [0.49, 0.83, 0.99] },
  wind: { mode: 5, colorA: [0.18, 0.83, 0.75], colorB: [0.8, 0.98, 0.95] },
  sound: { mode: 3, colorA: [0.96, 0.45, 0.71], colorB: [0.75, 0.52, 0.99] },
  gravity: { mode: 2, colorA: [0.51, 0.55, 0.97], colorB: [0.19, 0.18, 0.51] },
  chaos: { mode: 0, colorA: [0.93, 0.28, 0.6], colorB: [0.96, 0.25, 0.37] },
};

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function WebGLCardShader({
  element,
  rarity = 'common',
  tiltRef,
  intensity = 1,
  className = '',
}: WebGLCardShaderProps) {
  const isMobileOrReduced =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cfgRef = useRef({ element, rarity, intensity });
  cfgRef.current = { element, rarity, intensity };

  useEffect(() => {
    if (isMobileOrReduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPos = gl.getAttribLocation(program, 'a_pos');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uRes = gl.getUniformLocation(program, 'u_resolution');
    const uTilt = gl.getUniformLocation(program, 'u_tilt');
    const uColorA = gl.getUniformLocation(program, 'u_colorA');
    const uColorB = gl.getUniformLocation(program, 'u_colorB');
    const uMode = gl.getUniformLocation(program, 'u_mode');
    const uRarity = gl.getUniformLocation(program, 'u_rarity');
    const uIntensity = gl.getUniformLocation(program, 'u_intensity');

    let rafId = 0;
    let disposed = false;
    let lost = false;
    const startMs = performance.now();

    const onLost = (e: Event) => {
      e.preventDefault();
      lost = true;
    };
    const onRestored = () => {
      lost = false;
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    const syncSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const render = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(render);
      if (document.hidden || lost) return;

      syncSize();
      const { element: curEl, rarity: curRarity, intensity: curInt } = cfgRef.current;
      const elCfg = ELEMENT_SHADER_CFG[curEl] ?? ELEMENT_SHADER_CFG.arcane;
      const rarityVal =
        curRarity === 'mythic'
          ? 1.15
          : curRarity === 'legendary'
            ? 0.95
            : curRarity === 'epic'
              ? 0.78
              : curRarity === 'rare'
                ? 0.58
                : 0.35;
      const tilt = tiltRef?.current ?? { x: 0, y: 0 };

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform1f(uTime, (now - startMs) * 0.001);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uTilt, tilt.x, tilt.y);
      gl.uniform3f(uColorA, elCfg.colorA[0], elCfg.colorA[1], elCfg.colorA[2]);
      gl.uniform3f(uColorB, elCfg.colorB[0], elCfg.colorB[1], elCfg.colorB[2]);
      gl.uniform1f(uMode, elCfg.mode);
      gl.uniform1f(uRarity, rarityVal);
      gl.uniform1f(uIntensity, curInt);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      try {
        gl.deleteBuffer(buf);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // ignore WebGL teardown errors
      }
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
