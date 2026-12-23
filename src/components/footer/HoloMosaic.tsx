import React, { useEffect, useRef, useState } from 'react';
import './HoloMosaic.css';

export type HoloMosaicSpectrum = 'full' | 'warm' | 'cool' | 'mono';

export interface HoloMosaicProps {
  color?: string;
  metalColor?: string;
  spectrum?: HoloMosaicSpectrum;
  tileSize?: number;
  gap?: number;
  scatter?: number;
  tilt?: number;
  saturation?: number;
  intensity?: number;
  ripple?: number;
  glitter?: number;
  sheen?: number;
  grain?: number;
  speed?: number;
  intro?: boolean;
  mouseInteraction?: boolean;
  flipOnClick?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPointerActive;
uniform vec2 uFlipOrigin;
uniform float uFlipTime;
uniform vec3 uBaseColor;
uniform vec3 uMetalColor;
uniform float uSpectrumMode;
uniform float uTileSize;
uniform float uGap;
uniform float uScatter;
uniform float uTilt;
uniform float uSaturation;
uniform float uIntensity;
uniform float uRipple;
uniform float uGlitter;
uniform float uSheen;
uniform float uGrain;
uniform float uIntro;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  float n = hash21(p);
  return vec2(n, hash21(p + n * 17.31 + 5.7));
}

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

vec3 spectrumColor(float t, float mode) {
  if (mode < 0.5) {
    // Full holographic diffraction tuned for botanical emerald/gold richness
    return 0.52 + 0.48 * cos(6.28318 * (t + vec3(0.02, 0.31, 0.63)));
  } else if (mode < 1.5) {
    // Warm amber/gold/olive
    return mix(uBaseColor, uMetalColor, 0.5 + 0.5 * sin(t * 6.28318));
  } else if (mode < 2.5) {
    // Cool teal/emerald/silver
    return mix(vec3(0.08, 0.32, 0.25), vec3(0.55, 0.85, 0.72), 0.5 + 0.5 * sin(t * 6.28318));
  }
  return mix(uBaseColor, uMetalColor, fract(t));
}

void main() {
  vec2 res = max(uResolution, vec2(1.0));
  float aspect = res.x / res.y;
  vec2 uv = vUv;

  // Tile grid density scales cleanly across desktop and mobile aspect ratios
  float baseCount = clamp(18.0 / max(uTileSize, 0.25), 8.0, 44.0);
  vec2 grid = vec2(baseCount * aspect, baseCount);
  vec2 cellPos = uv * grid;
  vec2 id = floor(cellPos);
  vec2 local = fract(cellPos) - 0.5;

  vec2 rnd = hash22(id);
  float rnd2 = hash21(id + vec2(19.7, 43.1));

  // Center coordinates of this tile in normalized [0..1] space
  vec2 tileCenter = (id + 0.5) / grid;
  vec2 deltaPointer = tileCenter - uPointer;
  deltaPointer.x *= aspect;
  float distPointer = length(deltaPointer);

  // Subtle travelling surface ripple + pointer wake
  float waveA = sin(tileCenter.x * 9.0 + uTime * 0.95 + cos(tileCenter.y * 7.0 - uTime * 0.6) * 1.4);
  float waveB = cos(tileCenter.y * 11.0 - uTime * 0.75 + tileCenter.x * 4.5);
  float pointerRipple = uPointerActive * exp(-distPointer * 3.4) * cos(distPointer * 18.0 - uTime * 3.2);
  float rippleAmt = (waveA * 0.35 + waveB * 0.25 + pointerRipple * 0.95) * uRipple;

  // Click-to-flip expanding ring wave
  vec2 deltaFlip = tileCenter - uFlipOrigin;
  deltaFlip.x *= aspect;
  float distFlip = length(deltaFlip);
  float flipAge = uTime - uFlipTime;
  float flipWave = 0.0;
  if (uFlipTime > -900.0 && flipAge >= 0.0 && flipAge < 2.8) {
    float front = flipAge * 1.05;
    float band = 1.0 - smoothstep(0.0, 0.26, abs(distFlip - front));
    flipWave = band * (1.0 - flipAge / 2.8);
  }

  // Smooth intro sweep from bottom-left to top-right
  float introEdge = (tileCenter.x * 0.55 + (1.0 - tileCenter.y) * 0.45) * 0.85;
  float introMask = smoothstep(introEdge - 0.15, introEdge + 0.1, uIntro);

  // Per-tile scattered orientation and slight bevel tilt
  vec2 tileNormalOffset = (rnd - 0.5) * uScatter * 1.25;
  tileNormalOffset += vec2(waveA, waveB) * 0.22 * uRipple;
  tileNormalOffset += normalize(deltaPointer + vec2(1e-4)) * uPointerActive * exp(-distPointer * 2.6) * uTilt * 0.65;

  // Tile flip narrows apparent width transiently along the wave
  float flipSquash = mix(1.0, max(0.18, abs(cos(flipWave * 3.14159))), step(0.01, flipWave));

  // Rounded mosaic tile mask with clean grout gap
  float halfExtent = 0.5 - clamp(uGap, 0.01, 0.3) * 0.5;
  vec2 d = abs(vec2(local.x / flipSquash, local.y)) - (halfExtent * mix(0.65, 1.0, introMask) - 0.045);
  float sdf = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.045;
  float tileMask = 1.0 - smoothstep(-0.02, 0.025, sdf);

  // Subtle chamfer edge highlight
  float bevel = smoothstep(-0.14, 0.0, sdf) * tileMask;

  // Surface normal and simulated grazing light
  vec3 N = normalize(vec3(tileNormalOffset + local * 0.45, 1.0));
  vec3 L1 = normalize(vec3(cos(uTime * 0.25) * 0.75, sin(uTime * 0.2) * 0.55 + 0.35, 0.85));
  vec3 L2 = normalize(vec3((uPointer.x - 0.5) * 1.6, (uPointer.y - 0.5) * 1.6, 0.9));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);

  float diff = clamp(dot(N, L1) * 0.65 + 0.35, 0.0, 1.0);
  float spec1 = pow(max(dot(N, H1), 0.0), 18.0);
  float spec2 = pow(max(dot(N, H2), 0.0), 28.0) * (0.35 + 0.65 * uPointerActive);

  // Diagonal silky holographic sheen sweep
  float sheenBand = pow(
    max(0.0, 1.0 - abs(fract((tileCenter.x * 0.72 + tileCenter.y * 0.45) - uTime * 0.085) * 2.0 - 1.0)),
    3.4
  );

  // Diffraction rainbow term controlled cleanly by uSaturation & uSpectrumMode
  float huePhase =
    rnd.x * 0.45 +
    tileCenter.x * 0.55 +
    tileCenter.y * 0.35 +
    rippleAmt * 0.42 +
    uTime * 0.06 +
    flipWave * 0.75;
  vec3 holo = spectrumColor(huePhase, uSpectrumMode);
  vec3 metalMix = mix(uBaseColor, uMetalColor, clamp(rnd.y * 0.52 + sheenBand * 0.55 + flipWave * 0.75, 0.0, 1.0));
  vec3 tileAlbedo = mix(metalMix, mix(metalMix, holo, 0.65), clamp(uSaturation + 0.26 + sheenBand * 0.35, 0.0, 0.85));

  // Fine holographic micro-glitter sparkles per tile sub-cell
  vec2 subUv = floor((local + 0.5) * 4.0) + id * 4.0;
  float sparkSeed = hash21(subUv + vec2(3.1, 7.7));
  float sparkPulse = pow(max(0.0, sin(uTime * 1.9 + sparkSeed * 41.0 + distPointer * 6.0)), 14.0);
  float sparkle = sparkPulse * smoothstep(0.62, 0.99, sparkSeed) * uGlitter;

  // Combine tile lighting
  vec3 groutColor = uBaseColor * vec3(0.24, 0.28, 0.21);
  vec3 litTile = tileAlbedo * (0.52 + 0.62 * diff);
  litTile += mix(uMetalColor, holo, 0.35) * (spec1 * 0.55 + spec2 * 0.75 + bevel * 0.24) * uSheen;
  litTile += uMetalColor * sheenBand * 0.32 * uSheen;
  litTile += mix(uMetalColor, vec3(1.0, 0.97, 0.86), 0.65) * sparkle * 0.9;
  litTile += uMetalColor * flipWave * 0.55;

  // Deep calm vertical vignette so footer text remains legible across the entire surface
  float depthFade = 0.68 + 0.32 * smoothstep(0.0, 1.0, uv.y);
  vec3 color = mix(groutColor, litTile, tileMask) * depthFade * uIntensity;

  // Delicate photographic film grain
  float noise = (hash21(gl_FragCoord.xy + fract(uTime) * 100.0) - 0.5) * uGrain;
  color += noise;

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const cleaned = hex.trim().replace('#', '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return fallback;
}

function spectrumToMode(spectrum: HoloMosaicSpectrum): number {
  switch (spectrum) {
    case 'warm':
      return 1;
    case 'cool':
      return 2;
    case 'mono':
      return 3;
    case 'full':
    default:
      return 0;
  }
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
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

export const HoloMosaic: React.FC<HoloMosaicProps> = ({
  color = '#4b7b02',
  metalColor = '#eab308',
  spectrum = 'full',
  tileSize = 1,
  gap = 0.08,
  scatter = 0.3,
  tilt = 0.35,
  saturation = 0.1,
  intensity = 1.25,
  ripple = 0.6,
  glitter = 0.85,
  sheen = 0.8,
  grain = 0.08,
  speed = 0.5,
  intro = true,
  mouseInteraction = true,
  flipOnClick = true,
  className = '',
  style,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({
    color,
    metalColor,
    spectrum,
    tileSize,
    gap,
    scatter,
    tilt,
    saturation,
    intensity,
    ripple,
    glitter,
    sheen,
    grain,
    speed,
    intro,
    mouseInteraction,
    flipOnClick,
  });

  propsRef.current = {
    color,
    metalColor,
    spectrum,
    tileSize,
    gap,
    scatter,
    tilt,
    saturation,
    intensity,
    ripple,
    glitter,
    sheen,
    grain,
    speed,
    intro,
    mouseInteraction,
    flipOnClick,
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || typeof window === 'undefined') return;

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        powerPreference: 'low-power',
      });
    } catch {
      gl = null;
    }

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);
      if (frag) gl.deleteShader(frag);
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      setWebglFailed(true);
      return;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setWebglFailed(true);
      return;
    }

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const uniforms = {
      uResolution: gl.getUniformLocation(program, 'uResolution'),
      uTime: gl.getUniformLocation(program, 'uTime'),
      uPointer: gl.getUniformLocation(program, 'uPointer'),
      uPointerActive: gl.getUniformLocation(program, 'uPointerActive'),
      uFlipOrigin: gl.getUniformLocation(program, 'uFlipOrigin'),
      uFlipTime: gl.getUniformLocation(program, 'uFlipTime'),
      uBaseColor: gl.getUniformLocation(program, 'uBaseColor'),
      uMetalColor: gl.getUniformLocation(program, 'uMetalColor'),
      uSpectrumMode: gl.getUniformLocation(program, 'uSpectrumMode'),
      uTileSize: gl.getUniformLocation(program, 'uTileSize'),
      uGap: gl.getUniformLocation(program, 'uGap'),
      uScatter: gl.getUniformLocation(program, 'uScatter'),
      uTilt: gl.getUniformLocation(program, 'uTilt'),
      uSaturation: gl.getUniformLocation(program, 'uSaturation'),
      uIntensity: gl.getUniformLocation(program, 'uIntensity'),
      uRipple: gl.getUniformLocation(program, 'uRipple'),
      uGlitter: gl.getUniformLocation(program, 'uGlitter'),
      uSheen: gl.getUniformLocation(program, 'uSheen'),
      uGrain: gl.getUniformLocation(program, 'uGrain'),
      uIntro: gl.getUniformLocation(program, 'uIntro'),
    };

    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: 0, targetActive: 0 };
    const flip = { x: 0.5, y: 0.5, time: -999 };

    let disposed = false;
    let inView = true;
    let docVisible = document.visibilityState !== 'hidden';
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let introProgress = propsRef.current.intro && !prefersReducedMotion ? 0 : 1;

    const resize = () => {
      if (!gl || disposed) return;
      const rect = container.getBoundingClientRect();
      const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const drawFrame = () => {
      if (!gl || disposed) return;
      const p = propsRef.current;
      const base = hexToRgbTuple(p.color, [0.294, 0.482, 0.008]);
      const metal = hexToRgbTuple(p.metalColor, [0.918, 0.702, 0.031]);

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uniforms.uResolution, canvas.width, canvas.height);
      gl.uniform1f(uniforms.uTime, elapsed);
      gl.uniform2f(uniforms.uPointer, pointer.x, pointer.y);
      gl.uniform1f(uniforms.uPointerActive, pointer.active);
      gl.uniform2f(uniforms.uFlipOrigin, flip.x, flip.y);
      gl.uniform1f(uniforms.uFlipTime, flip.time);
      gl.uniform3f(uniforms.uBaseColor, base[0], base[1], base[2]);
      gl.uniform3f(uniforms.uMetalColor, metal[0], metal[1], metal[2]);
      gl.uniform1f(uniforms.uSpectrumMode, spectrumToMode(p.spectrum));
      gl.uniform1f(uniforms.uTileSize, p.tileSize);
      gl.uniform1f(uniforms.uGap, p.gap);
      gl.uniform1f(uniforms.uScatter, p.scatter);
      gl.uniform1f(uniforms.uTilt, p.tilt);
      gl.uniform1f(uniforms.uSaturation, p.saturation);
      gl.uniform1f(uniforms.uIntensity, p.intensity);
      gl.uniform1f(uniforms.uRipple, p.ripple);
      gl.uniform1f(uniforms.uGlitter, p.glitter);
      gl.uniform1f(uniforms.uSheen, p.sheen);
      gl.uniform1f(uniforms.uGrain, p.grain);
      gl.uniform1f(uniforms.uIntro, introProgress);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      gl.bindVertexArray(null);
    };

    const tick = (now: number) => {
      if (disposed || !inView || !docVisible || prefersReducedMotion) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt * Math.max(0.05, propsRef.current.speed);
      if (introProgress < 1) {
        introProgress = Math.min(1, introProgress + dt * 0.85);
      }
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 6);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 6);
      pointer.active += (pointer.targetActive - pointer.active) * Math.min(1, dt * 5);

      drawFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (prefersReducedMotion) {
        drawFrame();
        return;
      }
      if (!rafId && inView && docVisible && !disposed) {
        lastTs = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!propsRef.current.mouseInteraction || event.pointerType === 'touch') return;
      const rect = container.getBoundingClientRect();
      if (
        event.clientY < rect.top ||
        event.clientY > rect.bottom ||
        event.clientX < rect.left ||
        event.clientX > rect.right
      ) {
        pointer.targetActive = 0;
        return;
      }
      pointer.tx = (event.clientX - rect.left) / Math.max(rect.width, 1);
      pointer.ty = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1);
      pointer.targetActive = 1;
    };

    const onPointerLeave = () => {
      pointer.targetActive = 0;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!propsRef.current.flipOnClick || event.pointerType === 'touch') return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('a, button, input, textarea, select, label, [role="button"]')) return;
      const rect = container.getBoundingClientRect();
      if (
        event.clientY < rect.top ||
        event.clientY > rect.bottom ||
        event.clientX < rect.left ||
        event.clientX > rect.right
      ) {
        return;
      }
      flip.x = (event.clientX - rect.left) / Math.max(rect.width, 1);
      flip.y = 1 - (event.clientY - rect.top) / Math.max(rect.height, 1);
      flip.time = elapsed;
    };

    const onVisibility = () => {
      docVisible = document.visibilityState !== 'hidden';
      if (docVisible) {
        ensureLoop();
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      setWebglFailed(true);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
    resizeObserver?.observe(container);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              inView = entries.some((entry) => entry.isIntersecting);
              if (inView) {
                ensureLoop();
              } else if (rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
              }
            },
            { threshold: 0.02 }
          )
        : null;
    io?.observe(container);

    resize();
    drawFrame();
    ensureLoop();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onContextLost, false);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      io?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mouseleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      if (vbo) gl.deleteBuffer(vbo);
      if (vao) gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <div ref={containerRef} className={`holo-mosaic-root ${className}`} style={style} aria-hidden="true">
      {webglFailed ? (
        <div className="holo-mosaic-fallback-grid" />
      ) : (
        <canvas ref={canvasRef} className="holo-mosaic-canvas" />
      )}
    </div>
  );
};

export default HoloMosaic;
