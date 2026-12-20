export type ChamberId =
  | 'orbital'
  | 'rutherford'
  | 'gyroscope'
  | 'top'
  | 'coriolis'
  | 'chain';

export interface ChamberMeta {
  id: ChamberId;
  number: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  domain: string;
  integrator: string;
  keyEquation: string;
  accent: 'cyan' | 'amber' | 'emerald' | 'rose';
}

export const CHAMBERS: ChamberMeta[] = [
  {
    id: 'orbital',
    number: '01',
    title: 'Orbital Mechanics & Space Mission',
    shortTitle: 'Orbital Mechanics',
    subtitle: "Kepler's Laws, conic sections & Hohmann transfer burns",
    domain: 'Celestial Mechanics',
    integrator: 'RK4',
    keyEquation: 'r(\\theta) = \\frac{p}{1 + e\\cos\\theta}',
    accent: 'cyan',
  },
  {
    id: 'rutherford',
    number: '02',
    title: 'Rutherford Scattering',
    shortTitle: 'Rutherford Scattering',
    subtitle: 'Repulsive inverse-square collision & cross-section',
    domain: 'Central Force Scattering',
    integrator: 'RK4',
    keyEquation: '\\frac{d\\sigma}{d\\Omega} = \\left(\\frac{k Z_1 Z_2 e^2}{4E}\\right)^2 \\csc^4\\!\\left(\\frac{\\theta}{2}\\right)',
    accent: 'amber',
  },
  {
    id: 'gyroscope',
    number: '03',
    title: 'Rigid Body & Gyroscope',
    shortTitle: 'Rigid Body & Gyroscope',
    subtitle: 'Angular momentum, Euler Z-X-Z angles & precession',
    domain: 'Rotational Dynamics',
    integrator: 'Euler Z-X-Z',
    keyEquation: '\\boldsymbol{\\tau} = \\frac{d\\mathbf{L}}{dt},\\quad \\Omega_p \\approx \\frac{Mgr}{I_3\\omega_s}',
    accent: 'emerald',
  },
  {
    id: 'top',
    number: '04',
    title: 'The Symmetrical Top',
    shortTitle: 'Symmetrical Top',
    subtitle: 'Nutation loops, effective potential & sleeping stability',
    domain: 'Lagrangian Rigid Body',
    integrator: 'RK4',
    keyEquation: 'I_3^2\\omega_3^2 > 4MglI_1',
    accent: 'rose',
  },
  {
    id: 'coriolis',
    number: '05',
    title: 'Coriolis Force & Rotating Planet',
    shortTitle: 'Coriolis Force',
    subtitle: 'Dual inertial & co-rotating split-screen frames',
    domain: 'Non-Inertial Frames',
    integrator: 'RK4',
    keyEquation: '\\mathbf{a}_C = -2\\,\\boldsymbol{\\Omega}\\times\\mathbf{v}_{\\text{rel}}',
    accent: 'cyan',
  },
  {
    id: 'chain',
    number: '06',
    title: 'Small Oscillations & Harmonic Chain',
    shortTitle: 'Harmonic Chain',
    subtitle: 'Coupled oscillators, beating & N-mass normal modes',
    domain: 'Normal Modes & Waves',
    integrator: 'Velocity Verlet',
    keyEquation: '\\omega_p = 2\\sqrt{\\frac{k}{m}}\\sin\\!\\left(\\frac{p\\pi}{2(N+1)}\\right)',
    accent: 'amber',
  },
];

export function getChamberMeta(id: ChamberId): ChamberMeta {
  return CHAMBERS.find((c) => c.id === id) || CHAMBERS[0];
}
