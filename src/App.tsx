import React, { useCallback, useEffect, useState } from 'react';
import { Pause, Play, Plus, X } from 'lucide-react';
import { DoubleSlitCanvas } from './components/DoubleSlitCanvas';
import { ControlConsole } from './components/ControlConsole';
import {
  DEFAULT_PARAMS,
  ExperimentPreset,
  SimulationParams,
  SlitMode,
  WaveRenderMode,
} from './physics/doubleSlit';

export default function App() {
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [activePreset, setActivePreset] = useState<ExperimentPreset>('superposition');
  const [showTheory, setShowTheory] = useState(false);
  const [singleShotTrigger, setSingleShotTrigger] = useState(0);
  const [resetTrigger, setResetTrigger] = useState(0);
  const [stats, setStats] = useState({
    totalHits: 0,
    slitAHits: 0,
    slitBHits: 0,
  });

  const handleReset = useCallback(() => {
    setResetTrigger((n) => n + 1);
  }, []);

  const handleSingleShot = useCallback(() => {
    setSingleShotTrigger((n) => n + 1);
  }, []);

  const applyPreset = (preset: ExperimentPreset) => {
    if (preset === 'theory') {
      setShowTheory(true);
      return;
    }
    setActivePreset(preset);
    if (preset === 'superposition') {
      setParams((prev) => ({
        ...prev,
        observerActive: false,
        slitMode: 'double',
        emissionRate: 28,
        waveRenderMode: 'interference',
        isPlaying: true,
      }));
      handleReset();
    } else if (preset === 'collapse') {
      setParams((prev) => ({
        ...prev,
        observerActive: true,
        slitMode: 'double',
        emissionRate: 28,
        waveRenderMode: 'interference',
        isPlaying: true,
      }));
      handleReset();
    } else if (preset === 'singlePhoton') {
      setParams((prev) => ({
        ...prev,
        observerActive: false,
        slitMode: 'double',
        emissionRate: 2,
        waveRenderMode: 'wavepacket',
        isPlaying: true,
      }));
      handleReset();
    }
  };

  const handleObserverToggle = (nextObserver: boolean) => {
    setParams((prev) => ({ ...prev, observerActive: nextObserver }));
    setActivePreset(nextObserver ? 'collapse' : 'superposition');
    handleReset();
  };

  const handleSlitModeChange = (mode: SlitMode) => {
    setParams((prev) => ({ ...prev, slitMode: mode }));
    handleReset();
  };

  // Keyboard shortcuts: Space for single photon emission, R for reset
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleSingleShot();
      } else if (e.key === 'Escape' && showTheory) {
        setShowTheory(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSingleShot, showTheory]);

  return (
    <div className="min-h-screen lg:h-screen w-full overflow-x-hidden lg:overflow-hidden bg-[#07090E] text-slate-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-[52px] shrink-0 px-4 lg:px-6 border-b border-white/10 bg-[#07090E] flex items-center justify-between gap-8">
        {/* Zone 1: Brand Title */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            applyPreset('superposition');
          }}
          className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
        >
          波粒二象性 · 双缝干涉实验
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-slate-400">
          {(
            [
              { id: 'superposition', label: '波粒叠加' },
              { id: 'collapse', label: '路径坍缩' },
              { id: 'singlePhoton', label: '单光子慢放' },
              { id: 'theory', label: '公式解析' },
            ] as { id: ExperimentPreset; label: string }[]
          ).map((item) => {
            const isActive =
              (item.id === 'theory' && showTheory) ||
              (item.id !== 'theory' && activePreset === item.id && !showTheory);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => applyPreset(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b ${
                  isActive
                    ? 'text-slate-100 border-cyan-400'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-1.5 text-xs font-medium text-slate-100 bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            重置累积
          </button>
        </div>
      </header>

      {/* Main Asymmetric Split Console */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Interactive Optical Bench Stage */}
        <div className="relative flex-1 min-h-[420px] lg:min-h-0 flex flex-col bg-[#07090E]">
          {/* Mobile preset bar */}
          <div className="flex md:hidden items-center gap-3 px-4 py-2 border-b border-white/[0.07] overflow-x-auto">
            {(
              [
                { id: 'superposition', label: '波粒叠加' },
                { id: 'collapse', label: '路径坍缩' },
                { id: 'singlePhoton', label: '单光子慢放' },
                { id: 'theory', label: '公式解析' },
              ] as { id: ExperimentPreset; label: string }[]
            ).map((item) => {
              const isActive =
                (item.id === 'theory' && showTheory) ||
                (item.id !== 'theory' && activePreset === item.id && !showTheory);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyPreset(item.id)}
                  className={`font-micro-sans whitespace-nowrap shrink-0 py-0.5 border-b ${
                    isActive
                      ? 'text-slate-100 border-cyan-400'
                      : 'text-slate-400 border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Subtle top-left 0.62rem canvas coordinate header */}
          <div className="pointer-events-none absolute top-11 md:top-3 left-4 z-10 flex items-center gap-3 font-micro text-slate-400">
            <span>λ = {params.wavelengthNm} nm</span>
            <span aria-hidden="true">·</span>
            <span>d = {params.slitSeparationMm.toFixed(2)} mm</span>
            <span aria-hidden="true">·</span>
            <span>a = {params.slitWidthMm.toFixed(3)} mm</span>
          </div>

          <DoubleSlitCanvas
            params={params}
            singleShotTrigger={singleShotTrigger}
            resetTrigger={resetTrigger}
            onStatsUpdate={setStats}
          />

          {/* Bottom Stage Control Dock (0.62rem refined instrument strip) */}
          <div className="h-[46px] shrink-0 px-4 border-t border-white/[0.08] bg-[#080B12] flex items-center justify-between gap-4 overflow-x-auto">
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setParams((prev) => ({ ...prev, isPlaying: !prev.isPlaying }))}
                className="flex items-center gap-1.5 px-3 py-1 rounded border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 font-micro-sans transition-colors whitespace-nowrap shrink-0"
              >
                {params.isPlaying ? (
                  <>
                    <Pause className="w-3 h-3 text-cyan-400" />
                    <span>暂停发射</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 text-cyan-400" />
                    <span>继续发射</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSingleShot}
                className="flex items-center gap-1.5 px-3 py-1 rounded border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 font-micro-sans transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3 h-3 text-slate-300" />
                <span>发射单颗光子</span>
              </button>
            </div>

            {/* Wave Visualization Layer Segmented Control */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-1 p-0.5 rounded bg-[#07090E] border border-white/[0.08]">
                {(
                  [
                    { id: 'interference', label: '干涉波纹' },
                    { id: 'wavepacket', label: '惠更斯波包' },
                    { id: 'particle', label: '纯粒子轨迹' },
                  ] as { id: WaveRenderMode; label: string }[]
                ).map((mode) => {
                  const active = params.waveRenderMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        setParams((prev) => ({ ...prev, waveRenderMode: mode.id }))
                      }
                      className={`px-2.5 py-1 rounded font-micro-sans transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-800 text-slate-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() =>
                  setParams((prev) => ({
                    ...prev,
                    spectralColorMode: !prev.spectralColorMode,
                  }))
                }
                className={`px-2.5 py-1 rounded border font-micro-sans transition-colors whitespace-nowrap shrink-0 ${
                  params.spectralColorMode
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
                    : 'border-white/12 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                }`}
              >
                {params.spectralColorMode ? '光谱波长色' : '量子青单色'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Parameter & Telemetry Console */}
        <ControlConsole
          params={params}
          stats={stats}
          onChange={setParams}
          onObserverToggle={handleObserverToggle}
          onSlitModeChange={handleSlitModeChange}
        />
      </main>

      {/* Formula & Quantum Principle Modal */}
      {showTheory && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setShowTheory(false)}
        >
          <div
            className="w-full max-w-xl bg-[#0B0F17] border border-white/15 rounded-lg p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <div className="font-micro text-cyan-400">QUANTUM OPTICS · MATHEMATICAL MODEL</div>
                <h2 className="text-base font-semibold text-slate-100 mt-1">
                  双缝干涉与波函数坍缩的数学描述
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTheory(false)}
                className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-white/10 transition-colors"
                aria-label="关闭公式解析"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs leading-relaxed text-slate-300">
              <div className="p-3.5 rounded bg-[#07090E] border border-white/10 space-y-1.5">
                <div className="font-micro text-slate-400">1. 未观测叠加态 · 弗劳恩霍夫干涉光强</div>
                <div className="font-mono text-sm text-cyan-300">
                  I(θ) = I₀ · (sin β / β)² · cos²(α)
                </div>
                <div className="font-micro text-slate-400">
                  其中 β = (π · a · sin θ) / λ 为单缝衍射包络，α = (π · d · sin θ) / λ 为双缝相干项，条纹间距 Δy ≈ λL / d。
                </div>
              </div>

              <div className="p-3.5 rounded bg-[#07090E] border border-white/10 space-y-1.5">
                <div className="font-micro text-amber-400">2. 开启路径观测 · 退相干与波函数坍缩</div>
                <div className="font-mono text-sm text-amber-300">
                  P(y) = |ψ₁(y)|² + |ψ₂(y)|²
                </div>
                <div className="font-micro text-slate-400">
                  当狭缝传感器记录粒子经过 A 或 B 时，相干交叉项 2·Re(ψ₁*ψ₂) 归零，干涉条纹立即消失，退化为两条经典粒子概率带。
                </div>
              </div>

              <p className="text-slate-400">
                费曼曾指出，双缝实验包含了量子力学的核心奥秘：微观粒子以概率波的形式探索所有可行路径，而在被探测器捕获的瞬间，以 |ψ|² 的概率密度坍缩为一个确定的点状粒子。
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
