export type SlitMode = 'double' | 'slitA' | 'slitB';
export type WaveRenderMode = 'interference' | 'wavepacket' | 'particle';
export type ExperimentPreset = 'superposition' | 'collapse' | 'singlePhoton' | 'theory';

export interface SimulationParams {
  wavelengthNm: number; // 380 - 700 nm
  slitSeparationMm: number; // 0.12 - 0.56 mm
  slitWidthMm: number; // 0.02 - 0.12 mm
  emissionRate: number; // particles per second (1 - 120)
  observerActive: boolean; // Which-Path detector collapses wavefunction
  slitMode: SlitMode;
  waveRenderMode: WaveRenderMode;
  spectralColorMode: boolean; // true = true physical spectrum, false = quantum cyan
  isPlaying: boolean;
}

export const DEFAULT_PARAMS: SimulationParams = {
  wavelengthNm: 495,
  slitSeparationMm: 0.26,
  slitWidthMm: 0.045,
  emissionRate: 28,
  observerActive: false,
  slitMode: 'double',
  waveRenderMode: 'interference',
  spectralColorMode: false,
  isPlaying: true,
};

// Virtual optical bench constants
export const SCREEN_DISTANCE_MM = 1000; // L = 1.00 m
export const SCREEN_HALF_SPAN_MM = 9.5; // -9.5mm .. +9.5mm on detector screen

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/**
 * Converts wavelength in nanometers (380-700nm) to perceptual visible spectrum RGB.
 */
export function wavelengthToRGB(wavelengthNm: number): RGB {
  let r = 0;
  let g = 0;
  let b = 0;

  if (wavelengthNm >= 380 && wavelengthNm < 440) {
    r = -(wavelengthNm - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (wavelengthNm >= 440 && wavelengthNm < 490) {
    r = 0;
    g = (wavelengthNm - 440) / (490 - 440);
    b = 1;
  } else if (wavelengthNm >= 490 && wavelengthNm < 510) {
    r = 0;
    g = 1;
    b = -(wavelengthNm - 510) / (510 - 490);
  } else if (wavelengthNm >= 510 && wavelengthNm < 580) {
    r = (wavelengthNm - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (wavelengthNm >= 580 && wavelengthNm < 645) {
    r = 1;
    g = -(wavelengthNm - 645) / (645 - 580);
    b = 0;
  } else if (wavelengthNm >= 645 && wavelengthNm <= 780) {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1.0;
  if (wavelengthNm >= 380 && wavelengthNm < 420) {
    factor = 0.45 + (0.55 * (wavelengthNm - 380)) / (420 - 380);
  } else if (wavelengthNm > 650 && wavelengthNm <= 700) {
    factor = 0.45 + (0.55 * (700 - wavelengthNm)) / (700 - 650);
  }

  const gamma = 0.8;
  const adjust = (c: number) =>
    c === 0 ? 0 : Math.round(255 * Math.pow(c * factor, gamma));

  return {
    r: adjust(r),
    g: adjust(g),
    b: adjust(b),
  };
}

export function getActiveAccentRGB(params: SimulationParams): RGB {
  if (params.observerActive) {
    return { r: 245, g: 158, b: 11 }; // Observation Amber (#F59E0B)
  }
  if (params.spectralColorMode) {
    return wavelengthToRGB(params.wavelengthNm);
  }
  return { r: 34, g: 211, b: 238 }; // Coherent Quantum Cyan (#22D3EE)
}

export function rgbString(rgb: RGB, alpha = 1): string {
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

function sincSq(x: number): number {
  if (Math.abs(x) < 1e-5) return 1;
  const s = Math.sin(x) / x;
  return s * s;
}

/**
 * Computes normalized intensity I(u) / I0 in [0, 1] for normalized screen coordinate u in [-1, 1].
 * Models both quantum wave superposition (unobserved double slit) and classical collapse / single slit.
 */
export function computeQuantumIntensity(u: number, params: SimulationParams): number {
  const yMm = u * SCREEN_HALF_SPAN_MM;
  const lambdaMm = params.wavelengthNm * 1e-6;
  const sinTheta = yMm / Math.sqrt(yMm * yMm + SCREEN_DISTANCE_MM * SCREEN_DISTANCE_MM);

  // Diffraction envelope parameter beta = (pi * a * sinTheta) / lambda
  const beta = (Math.PI * params.slitWidthMm * sinTheta) / lambdaMm;

  // Projected slit axis offset on screen for classical two-band clarity
  const slitScreenOffsetMm = params.slitSeparationMm * 6.8;

  if (params.slitMode === 'slitA') {
    const dyMm = yMm + slitScreenOffsetMm * 0.5;
    const sThetaA = dyMm / Math.sqrt(dyMm * dyMm + SCREEN_DISTANCE_MM * SCREEN_DISTANCE_MM);
    const betaA = (Math.PI * params.slitWidthMm * 1.15 * sThetaA) / lambdaMm;
    const gaussCore = Math.exp(-(dyMm * dyMm) / (2 * 2.15 * 2.15));
    return 0.65 * sincSq(betaA * 0.72) + 0.35 * gaussCore;
  }

  if (params.slitMode === 'slitB') {
    const dyMm = yMm - slitScreenOffsetMm * 0.5;
    const sThetaB = dyMm / Math.sqrt(dyMm * dyMm + SCREEN_DISTANCE_MM * SCREEN_DISTANCE_MM);
    const betaB = (Math.PI * params.slitWidthMm * 1.15 * sThetaB) / lambdaMm;
    const gaussCore = Math.exp(-(dyMm * dyMm) / (2 * 2.15 * 2.15));
    return 0.65 * sincSq(betaB * 0.72) + 0.35 * gaussCore;
  }

  // Double-slit with Which-Path Observer ON => Wavefunction collapses to P_A + P_B (no cross term)
  if (params.observerActive) {
    const dyA = yMm + slitScreenOffsetMm * 0.5;
    const dyB = yMm - slitScreenOffsetMm * 0.5;
    const sThetaA = dyA / Math.sqrt(dyA * dyA + SCREEN_DISTANCE_MM * SCREEN_DISTANCE_MM);
    const sThetaB = dyB / Math.sqrt(dyB * dyB + SCREEN_DISTANCE_MM * SCREEN_DISTANCE_MM);

    const betaA = (Math.PI * params.slitWidthMm * 1.15 * sThetaA) / lambdaMm;
    const betaB = (Math.PI * params.slitWidthMm * 1.15 * sThetaB) / lambdaMm;

    const bandA = 0.65 * sincSq(betaA * 0.72) + 0.35 * Math.exp(-(dyA * dyA) / (2 * 2.05 * 2.05));
    const bandB = 0.65 * sincSq(betaB * 0.72) + 0.35 * Math.exp(-(dyB * dyB) / (2 * 2.05 * 2.05));
    // Normalize peak around ~0.92
    return Math.min(1, 0.78 * (bandA + bandB));
  }

  // Unobserved Double-Slit => Full Quantum Superposition |psi_A + psi_B|^2
  const alpha = (Math.PI * params.slitSeparationMm * sinTheta) / lambdaMm;
  const interference = Math.cos(alpha) * Math.cos(alpha);
  const envelope = sincSq(beta);
  return envelope * interference;
}

/**
 * Rejection-samples a landing screen position u in [-1, 1] from the exact probability density |psi(u)|^2.
 */
export function sampleLandingPosition(params: SimulationParams): {
  u: number;
  chosenSlit: 'A' | 'B' | 'both';
} {
  let chosenSlit: 'A' | 'B' | 'both' = 'both';
  if (params.slitMode === 'slitA') chosenSlit = 'A';
  else if (params.slitMode === 'slitB') chosenSlit = 'B';
  else if (params.observerActive) chosenSlit = Math.random() < 0.5 ? 'A' : 'B';

  // If collapsed to a specific slit, sample directly from that slit's band so the particle trajectory matches its landing band
  const sampleParams: SimulationParams =
    chosenSlit === 'A'
      ? { ...params, slitMode: 'slitA' }
      : chosenSlit === 'B'
      ? { ...params, slitMode: 'slitB' }
      : params;

  for (let attempt = 0; attempt < 48; attempt++) {
    const u = Math.random() * 2 - 1;
    const p = computeQuantumIntensity(u, sampleParams);
    if (Math.random() <= p) {
      return { u, chosenSlit };
    }
  }

  return { u: (Math.random() - 0.5) * 0.4, chosenSlit };
}

/**
 * Returns derived optical metrics for live tabular telemetry.
 */
export function computeDerivedMetrics(params: SimulationParams) {
  const lambdaMm = params.wavelengthNm * 1e-6;
  const fringePitchMm = (lambdaMm * SCREEN_DISTANCE_MM) / params.slitSeparationMm;
  const visibility =
    params.slitMode === 'double' && !params.observerActive ? 1.0 : 0.0;
  const centralDiffractionWidthMm =
    (2 * lambdaMm * SCREEN_DISTANCE_MM) / params.slitWidthMm;

  return {
    fringePitchMm,
    visibility,
    centralDiffractionWidthMm,
  };
}
