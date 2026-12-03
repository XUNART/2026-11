import React, { useEffect, useRef, useState } from 'react';
import {
  SimulationParams,
  SCREEN_DISTANCE_MM,
  SCREEN_HALF_SPAN_MM,
  computeQuantumIntensity,
  getActiveAccentRGB,
  rgbString,
  sampleLandingPosition,
} from '../physics/doubleSlit';

interface Particle {
  id: number;
  xRatio: number; // 0 (emitter) -> 1 (screen)
  yNorm: number; // current normalized y in [-1, 1]
  preSlitYNorm: number; // arrival y at slit plane
  targetUNorm: number; // final landing yNorm at screen
  chosenSlit: 'A' | 'B' | 'both';
  speed: number;
  phase: number;
  passedSlit: boolean;
  jitterX: number;
}

interface ImpactHit {
  u: number;
  jitterX: number;
  bornAt: number;
  slit: 'A' | 'B' | 'both';
}

interface SlitFlash {
  slit: 'A' | 'B';
  bornAt: number;
}

interface WavefrontRing {
  originXRatio: number;
  originYNorm: number;
  bornAt: number;
  slit: 'A' | 'B' | 'source';
}

interface ProbeInfo {
  xMm: number;
  yMm: number;
  intensity: number;
  deltaPhiPi: number;
}

interface DoubleSlitCanvasProps {
  params: SimulationParams;
  singleShotTrigger: number;
  resetTrigger: number;
  onStatsUpdate: (stats: { totalHits: number; slitAHits: number; slitBHits: number }) => void;
}

const HIST_BINS = 136;

export const DoubleSlitCanvas: React.FC<DoubleSlitCanvasProps> = ({
  params,
  singleShotTrigger,
  resetTrigger,
  onStatsUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fieldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paramsRef = useRef<SimulationParams>(params);
  paramsRef.current = params;

  const particlesRef = useRef<Particle[]>([]);
  const hitsRef = useRef<ImpactHit[]>([]);
  const binsRef = useRef<Float32Array>(new Float32Array(HIST_BINS));
  const countsRef = useRef({ totalHits: 0, slitAHits: 0, slitBHits: 0 });
  const flashesRef = useRef<SlitFlash[]>([]);
  const ringsRef = useRef<WavefrontRing[]>([]);
  const nextIdRef = useRef(1);
  const emitAccumulatorRef = useRef(0);
  const lastStatsEmitRef = useRef(0);

  const [probe, setProbe] = useState<ProbeInfo | null>(null);
  const hoverNormRef = useRef<{ x: number; y: number } | null>(null);

  // Clear accumulated hits on reset or structural mode change if requested
  const clearAccumulation = () => {
    hitsRef.current = [];
    binsRef.current.fill(0);
    countsRef.current = { totalHits: 0, slitAHits: 0, slitBHits: 0 };
    particlesRef.current = [];
    flashesRef.current = [];
    ringsRef.current = [];
    onStatsUpdate({ totalHits: 0, slitAHits: 0, slitBHits: 0 });
  };

  useEffect(() => {
    if (resetTrigger > 0) {
      clearAccumulation();
    }
  }, [resetTrigger]);

  // Spawn a single particle on manual trigger
  const spawnParticle = (nowSec: number, slowMotion = false) => {
    const p = paramsRef.current;
    const { u, chosenSlit } = sampleLandingPosition(p);
    const speedBase = slowMotion || p.emissionRate <= 4 ? 0.34 : p.emissionRate <= 16 ? 0.48 : 0.66;

    // Slight Gaussian spread around center before hitting slit
    const preSlitYNorm =
      chosenSlit === 'A'
        ? -0.08 + (Math.random() - 0.5) * 0.04
        : chosenSlit === 'B'
        ? 0.08 + (Math.random() - 0.5) * 0.04
        : (Math.random() - 0.5) * 0.16;

    particlesRef.current.push({
      id: nextIdRef.current++,
      xRatio: 0,
      yNorm: 0,
      preSlitYNorm,
      targetUNorm: u,
      chosenSlit,
      speed: speedBase * (0.94 + Math.random() * 0.12),
      phase: Math.random() * Math.PI * 2,
      passedSlit: false,
      jitterX: (Math.random() - 0.5) * 10,
    });

    if (p.waveRenderMode === 'wavepacket' && ringsRef.current.length < 36) {
      ringsRef.current.push({
        originXRatio: 0,
        originYNorm: 0,
        bornAt: nowSec,
        slit: 'source',
      });
    }
  };

  useEffect(() => {
    if (singleShotTrigger > 0) {
      spawnParticle(performance.now() * 0.001, true);
    }
  }, [singleShotTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    if (!fieldCanvasRef.current) {
      fieldCanvasRef.current = document.createElement('canvas');
    }

    let animationFrameId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const renderFrame = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - lastTime) / 1000);
      lastTime = nowMs;
      const nowSec = nowMs * 0.001;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      const p = paramsRef.current;
      const accent = getActiveAccentRGB(p);

      // Layout coordinates
      const topPad = 42;
      const bottomPad = 44;
      const activeHeight = Math.max(120, height - topPad - bottomPad);
      const centerY = topPad + activeHeight * 0.5;
      const halfSpanPx = activeHeight * 0.44;

      const emitterX = width * 0.075;
      const slitX = width * 0.375;
      const screenX = width * 0.785;
      const histLeftX = screenX + 18;
      const histRightX = width * 0.965;
      const histWidth = Math.max(40, histRightX - histLeftX);
      const benchSpanPx = screenX - emitterX;
      const slitRatio = (slitX - emitterX) / benchSpanPx;

      // Visual slit geometry mapped proportionally to mm controls
      // slitSeparationMm in [0.12, 0.56], slitWidthMm in [0.02, 0.12]
      const slitHalfSepPx = (p.slitSeparationMm / 0.56) * (halfSpanPx * 0.24) + 10;
      const slitGapPx = Math.max(5, (p.slitWidthMm / 0.12) * 16);
      const slitAY = centerY - slitHalfSepPx;
      const slitBY = centerY + slitHalfSepPx;

      // Emission step
      if (p.isPlaying) {
        emitAccumulatorRef.current += dt * p.emissionRate;
        const maxPerFrame = 5;
        let spawned = 0;
        while (emitAccumulatorRef.current >= 1 && spawned < maxPerFrame) {
          emitAccumulatorRef.current -= 1;
          spawnParticle(nowSec, false);
          spawned++;
        }
        if (emitAccumulatorRef.current > 4) emitAccumulatorRef.current = 0;
      }

      // Advance particles
      const aliveParticles: Particle[] = [];
      for (let i = 0; i < particlesRef.current.length; i++) {
        const pt = particlesRef.current[i];
        const prevRatio = pt.xRatio;
        pt.xRatio += pt.speed * dt;

        if (!pt.passedSlit && pt.xRatio >= slitRatio) {
          pt.passedSlit = true;
          if (p.observerActive && p.slitMode === 'double') {
            flashesRef.current.push({
              slit: pt.chosenSlit === 'B' ? 'B' : 'A',
              bornAt: nowSec,
            });
          }
          if (p.waveRenderMode === 'wavepacket' && ringsRef.current.length < 44) {
            if (pt.chosenSlit === 'both') {
              ringsRef.current.push(
                { originXRatio: slitRatio, originYNorm: -slitHalfSepPx / halfSpanPx, bornAt: nowSec, slit: 'A' },
                { originXRatio: slitRatio, originYNorm: slitHalfSepPx / halfSpanPx, bornAt: nowSec, slit: 'B' }
              );
            } else {
              ringsRef.current.push({
                originXRatio: slitRatio,
                originYNorm:
                  pt.chosenSlit === 'A'
                    ? -slitHalfSepPx / halfSpanPx
                    : slitHalfSepPx / halfSpanPx,
                bornAt: nowSec,
                slit: pt.chosenSlit,
              });
            }
          }
        }

        if (pt.xRatio >= 1) {
          // Record impact on screen
          const uClamped = Math.max(-0.999, Math.min(0.999, pt.targetUNorm));
          hitsRef.current.push({
            u: uClamped,
            jitterX: pt.jitterX,
            bornAt: nowSec,
            slit: pt.chosenSlit,
          });
          if (hitsRef.current.length > 4200) {
            hitsRef.current.shift();
          }

          const binIdx = Math.min(
            HIST_BINS - 1,
            Math.max(0, Math.floor(((uClamped + 1) * 0.5) * HIST_BINS))
          );
          binsRef.current[binIdx] += 1;

          countsRef.current.totalHits += 1;
          if (pt.chosenSlit === 'A') countsRef.current.slitAHits += 1;
          if (pt.chosenSlit === 'B') countsRef.current.slitBHits += 1;
          continue;
        }

        // Interpolate position
        if (pt.xRatio < slitRatio) {
          const t = pt.xRatio / slitRatio;
          const slitTargetNorm =
            pt.chosenSlit === 'A'
              ? -slitHalfSepPx / halfSpanPx
              : pt.chosenSlit === 'B'
              ? slitHalfSepPx / halfSpanPx
              : pt.preSlitYNorm;
          pt.yNorm = slitTargetNorm * t;
        } else {
          const t = (pt.xRatio - slitRatio) / (1 - slitRatio);
          const startNorm =
            pt.chosenSlit === 'A'
              ? -slitHalfSepPx / halfSpanPx
              : pt.chosenSlit === 'B'
              ? slitHalfSepPx / halfSpanPx
              : 0;
          // Smoothly guide particle from slit plane to exact sampled screen coordinate
          const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          pt.yNorm = startNorm + (pt.targetUNorm - startNorm) * (0.25 * t + 0.75 * easeT);
        }

        if (prevRatio < 1) {
          aliveParticles.push(pt);
        }
      }
      particlesRef.current = aliveParticles;

      // Clean expired flashes and rings
      flashesRef.current = flashesRef.current.filter((f) => nowSec - f.bornAt < 0.45);
      ringsRef.current = ringsRef.current.filter((r) => nowSec - r.bornAt < 1.8);

      // Throttle React stats update (~12fps)
      if (nowMs - lastStatsEmitRef.current > 80) {
        lastStatsEmitRef.current = nowMs;
        onStatsUpdate({ ...countsRef.current });
      }

      // === BEGIN DRAWING ===
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Obsidian Optical Bench Canvas
      ctx.fillStyle = '#07090E';
      ctx.fillRect(0, 0, width, height);

      // Subtle calibrated grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
      ctx.lineWidth = 1;
      const gridStepY = halfSpanPx / 4;
      for (let g = -4; g <= 4; g++) {
        const gy = Math.round(centerY + g * gridStepY) + 0.5;
        ctx.beginPath();
        ctx.moveTo(emitterX - 18, gy);
        ctx.lineTo(histRightX, gy);
        ctx.stroke();
      }
      for (let i = 0; i <= 8; i++) {
        const gx = Math.round(emitterX + ((screenX - emitterX) * i) / 8) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, topPad);
        ctx.lineTo(gx, height - bottomPad);
        ctx.stroke();
      }

      // Central optical axis
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(emitterX, centerY);
      ctx.lineTo(screenX, centerY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Real-time 2D Quantum Wave Interference Field (when waveRenderMode === 'interference')
      if (p.waveRenderMode === 'interference') {
        const fieldW = 168;
        const fieldH = 112;
        const fc = fieldCanvasRef.current!;
        if (fc.width !== fieldW || fc.height !== fieldH) {
          fc.width = fieldW;
          fc.height = fieldH;
        }
        const fctx = fc.getContext('2d');
        if (fctx) {
          const img = fctx.createImageData(fieldW, fieldH);
          const data = img.data;

          // Lock 2D interference nodal geometry to theoretical screen fringe count
          const lambdaMm = p.wavelengthNm * 1e-6;
          const fringesAcrossHalf =
            (p.slitSeparationMm * SCREEN_HALF_SPAN_MM) / (lambdaMm * SCREEN_DISTANCE_MM);

          const postW = screenX - slitX;
          const postH = halfSpanPx * 2;
          const sinMaxPx = halfSpanPx / Math.sqrt(halfSpanPx * halfSpanPx + postW * postW);
          const dSlitPx = slitAY !== slitBY ? Math.abs(slitBY - slitAY) : 1;
          const lambdaPx = Math.max(
            6,
            (dSlitPx * sinMaxPx) / Math.max(0.5, fringesAcrossHalf)
          );
          const k = (Math.PI * 2) / lambdaPx;
          const omegaT = nowSec * 7.2;

          for (let py = 0; py < fieldH; py++) {
            const worldY = centerY - halfSpanPx + (py / (fieldH - 1)) * postH;
            const dyA = worldY - slitAY;
            const dyB = worldY - slitBY;

            for (let px = 0; px < fieldW; px++) {
              const dx = 4 + (px / (fieldW - 1)) * (postW - 4);
              const rA = Math.sqrt(dx * dx + dyA * dyA);
              const rB = Math.sqrt(dx * dx + dyB * dyB);

              let intensity = 0;
              if (p.slitMode === 'slitA') {
                const waveA = 0.5 + 0.5 * Math.cos(k * rA - omegaT);
                const envA = Math.exp(-(dyA * dyA) / (2 * (halfSpanPx * 0.42) ** 2));
                intensity = (0.28 + 0.72 * waveA) * envA * (1 / (1 + dx * 0.0022));
              } else if (p.slitMode === 'slitB') {
                const waveB = 0.5 + 0.5 * Math.cos(k * rB - omegaT);
                const envB = Math.exp(-(dyB * dyB) / (2 * (halfSpanPx * 0.42) ** 2));
                intensity = (0.28 + 0.72 * waveB) * envB * (1 / (1 + dx * 0.0022));
              } else if (p.observerActive) {
                // Collapsed incoherent sum: |psi_A|^2 + |psi_B|^2 (no cross interference)
                const wA = 0.5 + 0.5 * Math.cos(k * rA - omegaT);
                const wB = 0.5 + 0.5 * Math.cos(k * rB - omegaT * 1.07);
                const envA = Math.exp(-(dyA * dyA) / (2 * (halfSpanPx * 0.34) ** 2));
                const envB = Math.exp(-(dyB * dyB) / (2 * (halfSpanPx * 0.34) ** 2));
                intensity =
                  ((0.35 + 0.65 * wA) * envA + (0.35 + 0.65 * wB) * envB) *
                  0.68 *
                  (1 / (1 + dx * 0.0018));
              } else {
                // Coherent Superposition: psi = psi_A + psi_B
                const ampA = Math.cos(k * rA - omegaT) / Math.sqrt(1 + rA * 0.015);
                const ampB = Math.cos(k * rB - omegaT) / Math.sqrt(1 + rB * 0.015);
                const sum = (ampA + ampB) * 0.55;
                const sq = Math.min(1, sum * sum * 2.1);
                const radialFade = Math.exp(-Math.pow((worldY - centerY) / (halfSpanPx * 1.05), 2) * 0.8);
                intensity = sq * radialFade;
              }

              const idx = (py * fieldW + px) * 4;
              const alpha = Math.min(255, Math.floor(intensity * 108));
              data[idx] = accent.r;
              data[idx + 1] = accent.g;
              data[idx + 2] = accent.b;
              data[idx + 3] = alpha;
            }
          }

          fctx.putImageData(img, 0, 0);
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.globalCompositeOperation = 'screen';
          ctx.drawImage(fc, slitX + 2, centerY - halfSpanPx, postW - 2, postH);
          ctx.restore();
        }
      }

      // 3. Expanding Huygens Wavepacket Rings (wavepacket mode)
      if (p.waveRenderMode === 'wavepacket') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(emitterX, topPad, screenX - emitterX, activeHeight);
        ctx.clip();

        for (const ring of ringsRef.current) {
          const age = nowSec - ring.bornAt;
          const radius = age * (benchSpanPx * 0.55);
          const alpha = Math.max(0, 1 - age / 1.75) * 0.36;
          const ox = emitterX + ring.originXRatio * benchSpanPx;
          const oy = centerY + ring.originYNorm * halfSpanPx;

          ctx.strokeStyle = rgbString(accent, alpha);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          if (ring.slit === 'source') {
            ctx.arc(ox, oy, radius, -0.45, 0.45);
          } else {
            ctx.arc(ox, oy, radius, -Math.PI * 0.48, Math.PI * 0.48);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Pre-slit coherent beam glow
      const beamGrad = ctx.createLinearGradient(emitterX, centerY, slitX, centerY);
      beamGrad.addColorStop(0, rgbString(accent, 0.22));
      beamGrad.addColorStop(1, rgbString(accent, 0.05));
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(emitterX, centerY - 3);
      ctx.lineTo(slitX, centerY - slitHalfSepPx - slitGapPx * 1.4);
      ctx.lineTo(slitX, centerY + slitHalfSepPx + slitGapPx * 1.4);
      ctx.lineTo(emitterX, centerY + 3);
      ctx.closePath();
      ctx.fill();

      // 5. Quantum Emitter Source
      ctx.save();
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5);
      const emitterGlow = ctx.createRadialGradient(emitterX, centerY, 2, emitterX, centerY, 22);
      emitterGlow.addColorStop(0, rgbString(accent, 0.75));
      emitterGlow.addColorStop(1, rgbString(accent, 0));
      ctx.fillStyle = emitterGlow;
      ctx.beginPath();
      ctx.arc(emitterX, centerY, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0D111A';
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(emitterX - 14, centerY - 12, 22, 24, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = rgbString(accent, 0.7 + pulse * 0.3);
      ctx.beginPath();
      ctx.arc(emitterX + 4, centerY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 6. Double-Slit Metallic Barrier Plate
      const barrierTop = topPad + 8;
      const barrierBottom = height - bottomPad - 8;
      const barrierW = 7;
      const slitAOpen = p.slitMode === 'double' || p.slitMode === 'slitA';
      const slitBOpen = p.slitMode === 'double' || p.slitMode === 'slitB';

      const drawWallSegment = (y1: number, y2: number) => {
        if (y2 <= y1) return;
        ctx.fillStyle = '#182132';
        ctx.fillRect(slitX - barrierW / 2, y1, barrierW, y2 - y1);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(slitX - barrierW / 2, y1, barrierW, y2 - y1);
      };

      const slitATop = slitAY - slitGapPx / 2;
      const slitABot = slitAY + slitGapPx / 2;
      const slitBTop = slitBY - slitGapPx / 2;
      const slitBBot = slitBY + slitGapPx / 2;

      if (slitAOpen && slitBOpen) {
        drawWallSegment(barrierTop, slitATop);
        drawWallSegment(slitABot, slitBTop);
        drawWallSegment(slitBBot, barrierBottom);
      } else if (slitAOpen) {
        drawWallSegment(barrierTop, slitATop);
        drawWallSegment(slitABot, barrierBottom);
      } else {
        drawWallSegment(barrierTop, slitBTop);
        drawWallSegment(slitBBot, barrierBottom);
      }

      // Highlight open slit edges
      ctx.strokeStyle = rgbString(accent, 0.75);
      ctx.lineWidth = 1.5;
      if (slitAOpen) {
        ctx.beginPath();
        ctx.moveTo(slitX - 4, slitATop);
        ctx.lineTo(slitX + 4, slitATop);
        ctx.moveTo(slitX - 4, slitABot);
        ctx.lineTo(slitX + 4, slitABot);
        ctx.stroke();
      }
      if (slitBOpen) {
        ctx.beginPath();
        ctx.moveTo(slitX - 4, slitBTop);
        ctx.lineTo(slitX + 4, slitBTop);
        ctx.moveTo(slitX - 4, slitBBot);
        ctx.lineTo(slitX + 4, slitBBot);
        ctx.stroke();
      }

      // Which-Path Detector Probe Graphics at Slits
      if (p.observerActive) {
        const drawDetector = (sy: number, activeSlit: boolean, label: string) => {
          if (!activeSlit) return;
          // Amber laser ring around slit
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(slitX + 12, sy, 8, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(245, 158, 11, 0.9)';
          ctx.font = '500 9.5px "IBM Plex Mono", monospace';
          ctx.fillText(label, slitX + 24, sy + 3);
        };
        drawDetector(slitAY, slitAOpen, 'DET A');
        drawDetector(slitBY, slitBOpen, 'DET B');

        // Triggered particle collapse flashes
        for (const flash of flashesRef.current) {
          const age = nowSec - flash.bornAt;
          const alpha = Math.max(0, 1 - age / 0.45);
          const fy = flash.slit === 'A' ? slitAY : slitBY;
          ctx.strokeStyle = `rgba(245, 158, 11, ${alpha})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(slitX + 12, fy, 8 + age * 28, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 7. Flying Quantum Particles
      for (const pt of particlesRef.current) {
        const px = emitterX + pt.xRatio * benchSpanPx;
        const py = centerY + pt.yNorm * halfSpanPx;

        // If unobserved and right at/past slit, show ghostly dual superposition twin until ~62% of post-slit flight
        if (!p.observerActive && p.slitMode === 'double' && pt.xRatio >= slitRatio) {
          const postT = (pt.xRatio - slitRatio) / (1 - slitRatio);
          if (postT < 0.65) {
            const ghostAlpha = (1 - postT / 0.65) * 0.45;
            const yA = slitAY + (centerY + pt.targetUNorm * halfSpanPx - slitAY) * postT;
            const yB = slitBY + (centerY + pt.targetUNorm * halfSpanPx - slitBY) * postT;

            ctx.fillStyle = rgbString(accent, ghostAlpha);
            ctx.beginPath();
            ctx.arc(px, yA, 2.2, 0, Math.PI * 2);
            ctx.arc(px, yB, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Core particle glow
        const glow = ctx.createRadialGradient(px, py, 0.5, px, py, 7.5);
        glow.addColorStop(0, '#FFFFFF');
        glow.addColorStop(0.35, rgbString(accent, 0.9));
        glow.addColorStop(1, rgbString(accent, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 8. Detection Phosphor Screen Strip
      ctx.fillStyle = '#0D121C';
      ctx.fillRect(screenX - 8, centerY - halfSpanPx, 16, halfSpanPx * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(screenX - 8, centerY - halfSpanPx, 16, halfSpanPx * 2);

      // Persistent particle impact dots
      for (let i = 0; i < hitsRef.current.length; i++) {
        const hit = hitsRef.current[i];
        const hy = centerY + hit.u * halfSpanPx;
        const hx = screenX + hit.jitterX * 0.62;
        const age = nowSec - hit.bornAt;

        if (age < 0.35) {
          const flashAlpha = (1 - age / 0.35) * 0.85;
          ctx.fillStyle = rgbString(accent, flashAlpha);
          ctx.beginPath();
          ctx.arc(hx, hy, 4.2 - age * 6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = age < 0.2 ? '#FFFFFF' : rgbString(accent, 0.72);
        ctx.beginPath();
        ctx.arc(hx, hy, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // 9. Live Empirical Histogram + Theoretical |ψ(y)|² Curve
      let maxBin = 1;
      for (let b = 0; b < HIST_BINS; b++) {
        if (binsRef.current[b] > maxBin) maxBin = binsRef.current[b];
      }

      const binHeight = (halfSpanPx * 2) / HIST_BINS;
      ctx.fillStyle = rgbString(accent, 0.42);
      for (let b = 0; b < HIST_BINS; b++) {
        const count = binsRef.current[b];
        if (count <= 0) continue;
        const barW = (count / maxBin) * (histWidth * 0.88);
        const by = centerY - halfSpanPx + b * binHeight;
        ctx.fillRect(histLeftX, by, barW, Math.max(1.2, binHeight - 0.6));
      }

      // Theoretical |psi(y)|^2 dashed curve overlay
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.68)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      const samples = 160;
      for (let s = 0; s <= samples; s++) {
        const u = -1 + (2 * s) / samples;
        const intensity = computeQuantumIntensity(u, p);
        const cx = histLeftX + intensity * (histWidth * 0.88);
        const cy = centerY + u * halfSpanPx;
        if (s === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Histogram axis baseline
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(histLeftX, centerY - halfSpanPx);
      ctx.lineTo(histLeftX, centerY + halfSpanPx);
      ctx.stroke();

      // 10. Precision 0.62rem Optical Bench Scale Markings
      ctx.fillStyle = 'rgba(148, 163, 184, 0.68)';
      ctx.font = '500 9.9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('0.00 m · 量子发射源', emitterX + 10, topPad - 14);
      ctx.fillText('双缝光阑 (d / a)', slitX, topPad - 14);
      ctx.fillText('L = 1.00 m · 探测屏', screenX, topPad - 14);
      ctx.fillText('|ψ(y)|² 分布直方图', histLeftX + histWidth * 0.45, topPad - 14);

      // Vertical mm ruler ticks along detection screen left edge
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      const tickVals = [-8, -4, 0, 4, 8];
      for (const tv of tickVals) {
        const ty = centerY + (tv / SCREEN_HALF_SPAN_MM) * halfSpanPx;
        ctx.fillText(`${tv > 0 ? '+' : ''}${tv}mm`, screenX - 13, ty + 3);
      }

      // 11. Interactive Crosshair Probe
      if (hoverNormRef.current) {
        const hx = hoverNormRef.current.x * width;
        const hy = hoverNormRef.current.y * height;
        if (hx >= emitterX && hx <= histRightX && hy >= topPad && hy <= height - bottomPad) {
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.18)';
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.moveTo(hx, topPad);
          ctx.lineTo(hx, height - bottomPad);
          ctx.moveTo(emitterX, hy);
          ctx.lineTo(histRightX, hy);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      ctx.restore();
      animationFrameId = requestAnimationFrame(renderFrame);
    };

    animationFrameId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(animationFrameId);
      observer.disconnect();
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    hoverNormRef.current = { x: rx, y: ry };

    const topPad = 42;
    const bottomPad = 44;
    const activeHeight = Math.max(120, rect.height - topPad - bottomPad);
    const centerY = topPad + activeHeight * 0.5;
    const halfSpanPx = activeHeight * 0.44;

    const u = ((e.clientY - rect.top) - centerY) / halfSpanPx;
    if (Math.abs(u) <= 1.05 && rx >= 0.06 && rx <= 0.97) {
      const p = paramsRef.current;
      const yMm = u * SCREEN_HALF_SPAN_MM;
      const xMm = Math.max(0, Math.round(((rx - 0.075) / (0.785 - 0.075)) * SCREEN_DISTANCE_MM));
      const intensity = computeQuantumIntensity(Math.max(-1, Math.min(1, u)), p);
      const lambdaMm = p.wavelengthNm * 1e-6;
      const sinTheta = yMm / Math.sqrt(yMm * yMm + SCREEN_DISTANCE_MM * SCREEN_DISTANCE_MM);
      const deltaPhiPi = (2 * p.slitSeparationMm * sinTheta) / lambdaMm;

      setProbe({
        xMm,
        yMm,
        intensity,
        deltaPhiPi,
      });
    } else {
      setProbe(null);
    }
  };

  const handlePointerLeave = () => {
    hoverNormRef.current = null;
    setProbe(null);
  };

  const handleCanvasClick = () => {
    spawnParticle(performance.now() * 0.001, true);
  };

  return (
    <div ref={containerRef} className="relative w-full h-full select-none overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleCanvasClick}
        className="block w-full h-full cursor-crosshair"
        aria-label="波粒二象性双缝干涉光学实验台画布"
      />

      {/* Precision 0.62rem corner crosshair probe readout */}
      <div className="pointer-events-none absolute left-4 bottom-3 flex items-center gap-4 text-slate-400 font-micro">
        {probe ? (
          <>
            <span>X: {probe.xMm} mm</span>
            <span aria-hidden="true">·</span>
            <span>Y: {probe.yMm >= 0 ? `+${probe.yMm.toFixed(2)}` : probe.yMm.toFixed(2)} mm</span>
            <span aria-hidden="true">·</span>
            <span>Δφ: {probe.deltaPhiPi.toFixed(2)}π</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-200">I/I₀: {(probe.intensity * 100).toFixed(1)}%</span>
          </>
        ) : (
          <span className="text-slate-500">点击画布发射单颗量子 · 悬停探测相位差 Δφ 与光强 I/I₀</span>
        )}
      </div>
    </div>
  );
};
