import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import {
  SimulationParams,
  SlitMode,
  computeDerivedMetrics,
  getActiveAccentRGB,
  rgbString,
} from '../physics/doubleSlit';

interface ControlConsoleProps {
  params: SimulationParams;
  stats: {
    totalHits: number;
    slitAHits: number;
    slitBHits: number;
  };
  onChange: (updater: (prev: SimulationParams) => SimulationParams) => void;
  onObserverToggle: (nextObserver: boolean) => void;
  onSlitModeChange: (mode: SlitMode) => void;
}

export const ControlConsole: React.FC<ControlConsoleProps> = ({
  params,
  stats,
  onChange,
  onObserverToggle,
  onSlitModeChange,
}) => {
  const accent = getActiveAccentRGB(params);
  const accentHex = rgbString(accent, 1);
  const metrics = computeDerivedMetrics(params);

  const isInterfering = params.slitMode === 'double' && !params.observerActive;

  return (
    <aside className="w-full lg:w-[348px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0A0E16] flex flex-col justify-between overflow-y-auto">
      <div className="divide-y divide-white/[0.07]">
        {/* Section 1: Experiment Index & Quantum State Switch */}
        <section className="p-5 space-y-4">
          <div className="flex items-center justify-between text-slate-400 font-micro">
            <span>实验序列 06 · 量子光学</span>
            <span>L = 1.00 m</span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-micro-sans text-slate-300">路径观测器 · Which-Path</span>
              <span
                className={`font-micro ${
                  params.observerActive ? 'text-amber-400' : 'text-cyan-400'
                }`}
              >
                {params.observerActive ? '◉ 坍缩态' : '◈ 叠加态'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onObserverToggle(!params.observerActive)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-md border text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                params.observerActive
                  ? 'border-amber-500/45 bg-amber-500/10 text-amber-200 hover:bg-amber-500/15'
                  : 'border-cyan-500/35 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/15'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {params.observerActive ? (
                  <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                )}
                <span className="text-xs font-medium whitespace-nowrap">
                  {params.observerActive ? '已开启狭缝探测 (观测路径)' : '未开启探测 (自由演化)'}
                </span>
              </span>
              <span className="font-micro text-slate-400 whitespace-nowrap">
                {params.observerActive ? '点击关闭' : '点击观测'}
              </span>
            </button>
          </div>

          {/* Slit Configuration Segmented Control */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-micro-sans text-slate-400">狭缝光阑构型</span>
              <span className="font-micro text-slate-400">
                {params.slitMode === 'double'
                  ? 'A + B 双缝'
                  : params.slitMode === 'slitA'
                  ? '仅开放 A'
                  : '仅开放 B'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#07090E] border border-white/[0.08]">
              {(
                [
                  { id: 'double', label: '双缝 A+B' },
                  { id: 'slitA', label: '仅左缝 A' },
                  { id: 'slitB', label: '仅右缝 B' },
                ] as { id: SlitMode; label: string }[]
              ).map((opt) => {
                const active = params.slitMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSlitModeChange(opt.id)}
                    className={`py-1.5 px-2 rounded text-[0.68rem] font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 ${
                      active
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 2: Calibrated Optical Parameters */}
        <section
          className="p-5 space-y-4"
          style={{ '--slider-accent': accentHex } as React.CSSProperties}
        >
          <div className="flex items-center justify-between text-slate-400 font-micro">
            <span>光学物理参数</span>
            <span>CALIBRATED</span>
          </div>

          {/* Wavelength Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="slider-wavelength" className="font-micro-sans text-slate-300">
                德布罗意 / 光子波长 λ
              </label>
              <span className="font-micro text-slate-100">{params.wavelengthNm} nm</span>
            </div>
            <input
              id="slider-wavelength"
              type="range"
              min={380}
              max={700}
              step={1}
              value={params.wavelengthNm}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, wavelengthNm: Number(e.target.value) }))
              }
              className="quantum-slider"
            />
            <div className="flex justify-between font-micro text-slate-500">
              <span>380 nm</span>
              <span>540 nm</span>
              <span>700 nm</span>
            </div>
          </div>

          {/* Slit Separation Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="slider-separation" className="font-micro-sans text-slate-300">
                双缝中心间距 d
              </label>
              <span className="font-micro text-slate-100">
                {params.slitSeparationMm.toFixed(2)} mm
              </span>
            </div>
            <input
              id="slider-separation"
              type="range"
              min={0.12}
              max={0.56}
              step={0.01}
              value={params.slitSeparationMm}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, slitSeparationMm: Number(e.target.value) }))
              }
              className="quantum-slider"
            />
            <div className="flex justify-between font-micro text-slate-500">
              <span>0.12 mm</span>
              <span>0.34 mm</span>
              <span>0.56 mm</span>
            </div>
          </div>

          {/* Slit Width Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="slider-width" className="font-micro-sans text-slate-300">
                单缝狭孔宽度 a
              </label>
              <span className="font-micro text-slate-100">
                {params.slitWidthMm.toFixed(3)} mm
              </span>
            </div>
            <input
              id="slider-width"
              type="range"
              min={0.02}
              max={0.12}
              step={0.005}
              value={params.slitWidthMm}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, slitWidthMm: Number(e.target.value) }))
              }
              className="quantum-slider"
            />
            <div className="flex justify-between font-micro text-slate-500">
              <span>0.020 mm</span>
              <span>0.070 mm</span>
              <span>0.120 mm</span>
            </div>
          </div>

          {/* Emission Rate Slider */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="slider-rate" className="font-micro-sans text-slate-300">
                粒子发射通量 Φ
              </label>
              <span className="font-micro text-slate-100">{params.emissionRate} /s</span>
            </div>
            <input
              id="slider-rate"
              type="range"
              min={1}
              max={100}
              step={1}
              value={params.emissionRate}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, emissionRate: Number(e.target.value) }))
              }
              className="quantum-slider"
            />
            <div className="flex justify-between font-micro text-slate-500">
              <span>1 /s 单光子</span>
              <span>30 /s</span>
              <span>100 /s 光束</span>
            </div>
          </div>
        </section>

        {/* Section 3: Live Quantitative Telemetry */}
        <section className="p-5 space-y-3">
          <div className="flex items-center justify-between text-slate-400 font-micro">
            <span>探测屏实时统计</span>
            <span>|ψ|² TELEMETRY</span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div>
              <div className="font-micro text-slate-500">已累积粒子数 N</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                {stats.totalHits.toLocaleString()}
              </div>
            </div>

            <div>
              <div className="font-micro text-slate-500">理论条纹间距 Δy</div>
              <div className="font-mono tabular-nums text-base font-semibold text-slate-100 mt-0.5">
                {isInterfering ? `${metrics.fringePitchMm.toFixed(2)} mm` : '—'}
              </div>
            </div>

            <div>
              <div className="font-micro text-slate-500">干涉可见度 V</div>
              <div
                className={`font-mono tabular-nums text-sm font-semibold mt-0.5 ${
                  isInterfering ? 'text-cyan-400' : 'text-amber-400'
                }`}
              >
                {metrics.visibility.toFixed(2)} {isInterfering ? '相干' : '退相干'}
              </div>
            </div>

            <div>
              <div className="font-micro text-slate-500">路径探测计数 A / B</div>
              <div className="font-mono tabular-nums text-sm font-semibold text-slate-200 mt-0.5">
                {params.observerActive || params.slitMode !== 'double'
                  ? `${stats.slitAHits} / ${stats.slitBHits}`
                  : '未测量'}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Section 4: Contextual Quantum Interpretation */}
      <div className="p-5 border-t border-white/[0.07] bg-[#080B12] space-y-1.5">
        <div className="font-micro text-slate-400">
          {isInterfering
            ? '叠加态概率幅：P = |ψ₁ + ψ₂|²'
            : params.observerActive
            ? '路径坍缩概率：P = |ψ₁|² + |ψ₂|²'
            : '单缝衍射包络：I ∝ sinc²(β)'}
        </div>
        <p className="text-[0.68rem] leading-relaxed text-slate-400">
          {isInterfering
            ? '即使将通量调至 1/s 逐颗发射，单光子仍以概率波同时穿过双缝并发生自干涉；累积数百颗后，明暗相间的干涉条纹自随机落点中浮现。'
            : params.observerActive
            ? '狭缝处的路径探测器获取了粒子的“哪条缝”信息，量子相干项 2Re(ψ₁*ψ₂) 消失，波函数坍缩为两条经典的粒子分布带。'
            : '封闭另一条狭缝后，不再存在双路径相位差，探测屏仅呈现宽阔的中央单缝衍射主极大光斑。'}
        </p>
      </div>
    </aside>
  );
};
