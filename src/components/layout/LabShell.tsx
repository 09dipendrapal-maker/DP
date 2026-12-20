import { type ReactNode, useState, useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  StepForward,
  RotateCcw,
  Grid3x3,
  Axis3d,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  X,
  Home,
} from 'lucide-react';
import { CHAMBERS, type ChamberId, getChamberMeta } from '../../data/chambers';
import { THEORY_DATA } from '../../data/theoryData';
import { useLabStore, type TheoryTab } from '../../store/useLabStore';
import { BlockMath, DerivationAccordion } from '../math/MathBlock';

interface LabShellProps {
  chamberId: ChamberId;
  leftControls: ReactNode;
  rightTelemetry: ReactNode;
  children: ReactNode;
  onReset?: () => void;
  onStep?: () => void;
  headerBadge?: ReactNode;
}

const THEORY_TABS: { id: TheoryTab; label: string }[] = [
  { id: 'intuition', label: 'Physical Intuition' },
  { id: 'equations', label: 'Governing Equations' },
  { id: 'derivations', label: 'Derivations' },
  { id: 'applications', label: 'Applications' },
];

export function LabShell({
  chamberId,
  leftControls,
  rightTelemetry,
  children,
  onReset,
  onStep,
  headerBadge,
}: LabShellProps) {
  const {
    playing,
    speed,
    showGrid,
    showAxes,
    leftPanelOpen,
    rightPanelOpen,
    theoryOpen,
    theoryTab,
    setActiveView,
    togglePlaying,
    setSpeed,
    toggleGrid,
    toggleAxes,
    toggleLeftPanel,
    toggleRightPanel,
    toggleTheory,
    setTheoryOpen,
    setTheoryTab,
    triggerReset,
    triggerStep,
  } = useLabStore();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const meta = getChamberMeta(chamberId);
  const theory = THEORY_DATA[chamberId];

  const handleReset = () => {
    triggerReset();
    onReset?.();
  };

  const handleStep = () => {
    triggerStep();
    onStep?.();
  };

  return (
    <div className="relative flex flex-col w-screen h-screen overflow-hidden bg-[#050811] text-slate-100">
      {/* Top Control Ribbon */}
      <header className="relative z-30 h-14 shrink-0 flex items-center justify-between gap-4 px-4 bg-[#070b16] border-b border-slate-800/90">
        {/* Left: Home + Chamber Switcher */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setActiveView('hub')}
            aria-label="Back to Lab Hub"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-display font-semibold text-cyan-300 hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="hidden sm:inline tracking-wide">MECHANICA</span>
          </button>

          <span className="h-5 w-px bg-slate-800 shrink-0" aria-hidden="true" />

          <div ref={switcherRef} className="relative min-w-0">
            <button
              type="button"
              onClick={() => setSwitcherOpen((v) => !v)}
              aria-expanded={switcherOpen}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded bg-slate-900/90 border border-slate-700/70 hover:border-cyan-500/50 text-left transition-colors cursor-pointer max-w-[260px] sm:max-w-[340px]"
            >
              <span className="font-mono text-xs text-cyan-400 shrink-0 tabular-nums">
                {meta.number}
              </span>
              <span className="font-display text-sm font-semibold text-slate-100 truncate">
                {meta.shortTitle}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {switcherOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-72 rounded bg-[#080d1a] border border-slate-700/80 shadow-2xl py-1.5 z-50">
                {CHAMBERS.map((ch) => {
                  const active = ch.id === chamberId;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setActiveView(ch.id);
                        setSwitcherOpen(false);
                      }}
                      className={`w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-cyan-500/15 text-cyan-100'
                          : 'text-slate-300 hover:bg-slate-800/75'
                      }`}
                    >
                      <span className="font-mono text-xs text-cyan-400 mt-0.5 tabular-nums">
                        {ch.number}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-display font-semibold truncate">
                          {ch.title}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {ch.domain}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {headerBadge && <div className="hidden lg:flex items-center shrink-0">{headerBadge}</div>}
        </div>

        {/* Center: Transport Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={togglePlaying}
            aria-label={playing ? 'Pause simulation' : 'Play simulation'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{playing ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            onClick={handleStep}
            aria-label="Step forward"
            title="Step forward"
            className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700/70 text-slate-200 transition-colors cursor-pointer"
          >
            <StepForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset simulation"
            title="Reset simulation"
            className="p-1.5 rounded bg-slate-800/90 hover:bg-slate-700 border border-slate-700/70 text-slate-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="hidden md:flex items-center gap-2 ml-2 pl-2 border-l border-slate-800">
            <label
              htmlFor="sim-speed-slider"
              className="text-[11px] font-mono text-slate-400 whitespace-nowrap tabular-nums"
            >
              Speed {speed.toFixed(1)}×
            </label>
            <input
              id="sim-speed-slider"
              type="range"
              min={0.1}
              max={5.0}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="mech-slider w-20"
            />
          </div>
        </div>

        {/* Right: View toggles + Theory */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleGrid}
            aria-pressed={showGrid}
            aria-label="Toggle grid"
            title="Toggle coordinate grid"
            className={`p-1.5 rounded border text-xs transition-colors cursor-pointer ${
              showGrid
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-900 border-slate-700/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleAxes}
            aria-pressed={showAxes}
            aria-label="Toggle axes"
            title="Toggle coordinate axes"
            className={`p-1.5 rounded border text-xs transition-colors cursor-pointer ${
              showAxes
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-900 border-slate-700/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Axis3d className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleTheory}
            aria-expanded={theoryOpen}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              theoryOpen
                ? 'bg-amber-500/20 border-amber-500/60 text-amber-200'
                : 'bg-slate-900 border-slate-700/70 text-slate-200 hover:border-amber-500/50'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Theory</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Area: Flex layout with Left Panel + 3D Canvas + Right Panel */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Left Collapsible Panel — Experiment Mode */}
        <aside
          aria-label="Experiment controls"
          className={`relative z-20 shrink-0 flex flex-col bg-[#070c18] border-r border-slate-800/85 transition-[width] duration-200 ${
            leftPanelOpen ? 'w-[280px]' : 'w-0 border-r-0 overflow-hidden'
          }`}
        >
          {leftPanelOpen && (
            <div className="flex flex-col h-full min-w-[280px]">
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/80 shrink-0">
                <h2 className="font-display text-xs font-semibold tracking-wider text-cyan-300">
                  Experiment Controls
                </h2>
                <button
                  type="button"
                  onClick={toggleLeftPanel}
                  aria-label="Collapse experiment panel"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
                {leftControls}
              </div>
            </div>
          )}
        </aside>

        {!leftPanelOpen && (
          <button
            type="button"
            onClick={toggleLeftPanel}
            aria-label="Expand experiment panel"
            className="absolute left-2 top-3 z-20 flex items-center gap-1 px-2 py-1.5 rounded bg-[#070c18]/92 border border-slate-700/80 text-xs text-slate-200 hover:border-cyan-500/60 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5 text-cyan-400" />
            <span>Controls</span>
          </button>
        )}

        {/* Full-bleed Interactive 3D Viewport */}
        <main className="relative flex-1 min-w-0 h-full overflow-hidden">
          {children}

          {/* Expandable Bottom Theory & Derivations Drawer */}
          {theoryOpen && (
            <section
              aria-label="Theory and derivations"
              className="absolute inset-x-0 bottom-0 z-30 h-[56%] max-h-[520px] min-h-[260px] flex flex-col bg-[#060a14] border-t border-slate-700/80 shadow-2xl"
            >
              <div className="flex items-center justify-between px-4 py-2 border-b border-slate-800 shrink-0 gap-4">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {THEORY_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTheoryTab(t.id)}
                      className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        theoryTab === t.id
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                          : 'text-slate-400 hover:text-slate-100 border border-transparent'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setTheoryOpen(false)}
                  aria-label="Close theory drawer"
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4">
                {theoryTab === 'intuition' && (
                  <div className="max-w-3xl space-y-3">
                    <h3 className="font-display text-base font-semibold text-slate-100">
                      Physical Intuition — {meta.title}
                    </h3>
                    {theory.intuition.map((p, i) => (
                      <p key={i} className="text-sm leading-relaxed text-slate-300">
                        {p}
                      </p>
                    ))}
                  </div>
                )}

                {theoryTab === 'equations' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 max-w-5xl">
                    {theory.governingEquations.map((eq, i) => (
                      <div
                        key={i}
                        className="rounded border border-slate-800 bg-slate-900/60 px-4 py-3"
                      >
                        <div className="text-xs font-mono text-amber-300 mb-1">
                          {eq.label}
                        </div>
                        <BlockMath tex={eq.tex} />
                      </div>
                    ))}
                  </div>
                )}

                {theoryTab === 'derivations' && (
                  <div className="max-w-4xl">
                    <DerivationAccordion derivations={theory.derivations} />
                  </div>
                )}

                {theoryTab === 'applications' && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl">
                    {theory.applications.map((app, i) => (
                      <div
                        key={i}
                        className="rounded border border-slate-800 bg-slate-900/55 p-4 space-y-1.5"
                      >
                        <h4 className="font-display text-sm font-semibold text-emerald-300">
                          {app.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {app.summary}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>

        {/* Right Collapsible Panel — Live Telemetry & Equations */}
        <aside
          aria-label="Live telemetry and equations"
          className={`relative z-20 shrink-0 flex flex-col bg-[#070c18] border-l border-slate-800/85 transition-[width] duration-200 ${
            rightPanelOpen ? 'w-[300px]' : 'w-0 border-l-0 overflow-hidden'
          }`}
        >
          {rightPanelOpen && (
            <div className="flex flex-col h-full min-w-[300px]">
              <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800/80 shrink-0">
                <h2 className="font-display text-xs font-semibold tracking-wider text-amber-300">
                  Live Telemetry & Equations
                </h2>
                <button
                  type="button"
                  onClick={toggleRightPanel}
                  aria-label="Collapse telemetry panel"
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
                {rightTelemetry}
              </div>
            </div>
          )}
        </aside>

        {!rightPanelOpen && (
          <button
            type="button"
            onClick={toggleRightPanel}
            aria-label="Expand telemetry panel"
            className="absolute right-2 top-3 z-20 flex items-center gap-1 px-2 py-1.5 rounded bg-[#070c18]/92 border border-slate-700/80 text-xs text-slate-200 hover:border-amber-500/60 cursor-pointer"
          >
            <span>Telemetry</span>
            <ChevronLeft className="w-3.5 h-3.5 text-amber-400" />
          </button>
        )}
      </div>
    </div>
  );
}
