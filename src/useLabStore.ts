import { create } from 'zustand';
import type { ChamberId } from '../data/chambers';

export type TheoryTab = 'intuition' | 'equations' | 'derivations' | 'applications';

interface LabStore {
  activeView: 'hub' | ChamberId;
  playing: boolean;
  speed: number;
  showGrid: boolean;
  showAxes: boolean;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  theoryOpen: boolean;
  theoryTab: TheoryTab;
  stepCounter: number;
  resetCounter: number;

  setActiveView: (view: 'hub' | ChamberId) => void;
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setSpeed: (speed: number) => void;
  toggleGrid: () => void;
  toggleAxes: () => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  setTheoryOpen: (open: boolean) => void;
  toggleTheory: () => void;
  setTheoryTab: (tab: TheoryTab) => void;
  triggerStep: () => void;
  triggerReset: () => void;
}

function getInitialView(): 'hub' | ChamberId {
  if (typeof window === 'undefined') return 'hub';
  const params = new URLSearchParams(window.location.search);
  const lab = params.get('lab');
  if (
    lab === 'orbital' ||
    lab === 'rutherford' ||
    lab === 'gyroscope' ||
    lab === 'top' ||
    lab === 'coriolis' ||
    lab === 'chain'
  ) {
    return lab;
  }
  if (params.get('autostart') === '1') {
    return 'orbital';
  }
  return 'hub';
}

export const useLabStore = create<LabStore>((set) => ({
  activeView: getInitialView(),
  playing: true,
  speed: 1.0,
  showGrid: true,
  showAxes: false,
  leftPanelOpen: true,
  rightPanelOpen: true,
  theoryOpen: false,
  theoryTab: 'intuition',
  stepCounter: 0,
  resetCounter: 0,

  setActiveView: (activeView) =>
    set({
      activeView,
      playing: true,
      theoryOpen: false,
    }),
  setPlaying: (playing) => set({ playing }),
  togglePlaying: () => set((s) => ({ playing: !s.playing })),
  setSpeed: (speed) => set({ speed }),
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
  toggleAxes: () => set((s) => ({ showAxes: !s.showAxes })),
  toggleLeftPanel: () => set((s) => ({ leftPanelOpen: !s.leftPanelOpen })),
  toggleRightPanel: () => set((s) => ({ rightPanelOpen: !s.rightPanelOpen })),
  setTheoryOpen: (theoryOpen) => set({ theoryOpen }),
  toggleTheory: () => set((s) => ({ theoryOpen: !s.theoryOpen })),
  setTheoryTab: (theoryTab) => set({ theoryTab }),
  triggerStep: () => set((s) => ({ playing: false, stepCounter: s.stepCounter + 1 })),
  triggerReset: () => set((s) => ({ resetCounter: s.resetCounter + 1 })),
}));
