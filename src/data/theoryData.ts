import type { ChamberId } from './chambers';
import type { DerivationItem } from '../components/math/MathBlock';

export interface ChamberTheory {
  intuition: string[];
  governingEquations: { label: string; tex: string }[];
  derivations: DerivationItem[];
  applications: { title: string; summary: string }[];
}

export const THEORY_DATA: Record<ChamberId, ChamberTheory> = {
  orbital: {
    intuition: [
      'Under an inverse-square central gravitational force, angular momentum is strictly conserved. This confines the entire trajectory to a single fixed plane and creates an outward centrifugal barrier in the effective radial potential.',
      'Whether a spacecraft orbits in a circle, stretches into an ellipse, escapes along a parabola, or flies past on a hyperbola depends solely on the sign and magnitude of its total mechanical energy E = T + U.',
      'Because gravity does zero torque about the focus, equal areas are swept in equal times (Kepler’s Second Law): the body accelerates sharply near perihelion and drifts slowly near aphelion.',
    ],
    governingEquations: [
      { label: 'Newtonian Gravity', tex: '\\mathbf{F} = -\\frac{GMm}{r^2}\\,\\hat{\\mathbf{r}}' },
      { label: 'Conic Orbit Equation', tex: 'r(\\theta) = \\frac{p}{1 + e\\cos\\theta}, \\quad p = \\frac{L^2}{\\mu GMm}' },
      { label: 'Specific Orbital Energy', tex: '\\varepsilon = \\frac{v^2}{2} - \\frac{GM}{r} = -\\frac{GM}{2a}' },
      { label: 'Kepler’s Second & Third Laws', tex: '\\frac{dA}{dt} = \\frac{L}{2m}, \\qquad \\frac{T^2}{a^3} = \\frac{4\\pi^2}{GM}' },
      { label: 'Hohmann Transfer Time', tex: 't_H = \\pi\\sqrt{\\frac{(r_1 + r_2)^3}{8GM}}' },
    ],
    derivations: [
      {
        id: 'orb-two-body',
        title: 'Reduction of the Two-Body Problem to One-Body Central Force',
        steps: [
          {
            title: 'Center-of-mass and relative coordinates',
            explanation: 'Define the center of mass R and relative separation vector r = r₁ − r₂ for masses m₁ and m₂.',
            equation: '\\mathbf{R} = \\frac{m_1\\mathbf{r}_1 + m_2\\mathbf{r}_2}{m_1 + m_2}, \\qquad \\mathbf{r} = \\mathbf{r}_1 - \\mathbf{r}_2',
          },
          {
            title: 'Introduce the reduced mass μ',
            explanation: 'In the center-of-mass frame, the kinetic energy decouples and the relative coordinate obeys a single-particle equation with reduced mass μ.',
            equation: '\\mu = \\frac{m_1 m_2}{m_1 + m_2}, \\qquad \\mu\\ddot{\\mathbf{r}} = -\\frac{Gm_1 m_2}{r^2}\\hat{\\mathbf{r}}',
          },
        ],
      },
      {
        id: 'orb-ueff',
        title: 'Effective Potential & Orbit Classification from Total Energy',
        steps: [
          {
            title: 'Separate radial and angular kinetic energy',
            explanation: 'Using conserved angular momentum L = mr²θ̇, replace the angular velocity θ̇ in the energy equation.',
            equation: 'E = \\frac{1}{2}m\\dot{r}^2 + \\underbrace{\\frac{L^2}{2mr^2} - \\frac{GMm}{r}}_{U_{\\text{eff}}(r)}',
          },
          {
            title: 'Classify eccentricity from E',
            explanation: 'The turning points satisfy E = U_eff(r). The eccentricity relates directly to total energy E and angular momentum L.',
            equation: 'e = \\sqrt{1 + \\frac{2EL^2}{m(GMm)^2}} \\implies \\begin{cases} e = 0 & \\text{Circular } (E = U_{\\min}) \\\\ 0 < e < 1 & \\text{Elliptical } (E < 0) \\\\ e = 1 & \\text{Parabolic } (E = 0) \\\\ e > 1 & \\text{Hyperbolic } (E > 0) \\end{cases}',
          },
        ],
      },
      {
        id: 'orb-binet',
        title: 'Derivation of Conic Sections via the Binet Equation',
        steps: [
          {
            title: 'Substitute u = 1/r into the radial equation',
            explanation: 'Convert time derivatives to angular derivatives via d/dt = (L/m) u² d/dθ.',
            equation: '\\frac{d^2 u}{d\\theta^2} + u = -\\frac{m}{L^2 u^2} F\\!\\left(\\frac{1}{u}\\right) = \\frac{GMm^2}{L^2} = \\frac{1}{p}',
          },
          {
            title: 'Solve the linear ODE',
            explanation: 'The general solution is a constant particular term plus a cosine homogeneous term aligned with perihelion.',
            equation: 'u(\\theta) = \\frac{1}{p}(1 + e\\cos\\theta) \\implies r(\\theta) = \\frac{p}{1 + e\\cos\\theta}',
          },
        ],
      },
      {
        id: 'orb-kepler',
        title: 'Proof of Kepler’s Second and Third Laws',
        steps: [
          {
            title: 'Constant areal velocity (2nd Law)',
            explanation: 'In infinitesimal time dt, the position vector sweeps a triangle of area dA = ½ r² dθ.',
            equation: '\\frac{dA}{dt} = \\frac{1}{2}r^2\\dot{\\theta} = \\frac{L}{2m} = \\text{const}',
          },
          {
            title: 'Period-radius scaling (3rd Law)',
            explanation: 'Integrate dA over one period T to equal the ellipse area πab, using b = a√(1−e²) and p = a(1−e²).',
            equation: 'T = \\frac{2m\\pi ab}{L} \\implies T^2 = \\frac{4\\pi^2 a^3}{GM}',
          },
        ],
      },
      {
        id: 'orb-hohmann',
        title: 'Hohmann Transfer Delta-V and Flight Time',
        steps: [
          {
            title: 'Vis-viva velocities at periapsis and apoapsis',
            explanation: 'A tangent ellipse bridging circular orbits r₁ and r₂ has semi-major axis a_t = (r₁ + r₂)/2.',
            equation: '\\Delta v_1 = \\sqrt{\\frac{GM}{r_1}}\\left(\\sqrt{\\frac{2r_2}{r_1+r_2}} - 1\\right), \\quad \\Delta v_2 = \\sqrt{\\frac{GM}{r_2}}\\left(1 - \\sqrt{\\frac{2r_1}{r_1+r_2}}\\right)',
          },
          {
            title: 'Half-period transfer duration',
            explanation: 'The spacecraft coasts along exactly half of the transfer ellipse.',
            equation: 't_H = \\frac{1}{2}T_t = \\pi\\sqrt{\\frac{a_t^3}{GM}} = \\pi\\sqrt{\\frac{(r_1 + r_2)^3}{8GM}}',
          },
        ],
      },
    ],
    applications: [
      { title: 'Geostationary Injection', summary: 'Communications satellites climb from Low Earth Orbit (LEO) to GEO (35,786 km) using two-burn Hohmann transfer orbits.' },
      { title: 'Interplanetary Mission Windows', summary: 'Mars transfer windows repeat every 26 months when Earth and Mars align at the exact Hohmann phase angle.' },
      { title: 'Gravity-Assist Slingshots', summary: 'Deep-space probes like Voyager and Cassini execute hyperbolic planetary flybys to exchange momentum with giant planets.' },
    ],
  },
  rutherford: {
    intuition: [
      'When a positively charged alpha particle approaches a heavy atomic nucleus, the repulsive inverse-square Coulomb force bends its path into a smooth hyperbola.',
      'The impact parameter b measures how off-center the incoming beam is relative to the nucleus. Large b produces gentle deflection; near-head-on shots (b ≈ 0) decelerate to rest at r_min and bounce straight back (θ → 180°).',
      'In 1911, the rare large-angle deflections observed by Geiger and Marsden proved that almost all of an atom’s mass and positive charge sit inside a tiny, dense nucleus.',
    ],
    governingEquations: [
      { label: 'Repulsive Coulomb Force', tex: '\\mathbf{F}_c = +\\frac{k Z_1 Z_2 e^2}{r^2}\\,\\hat{\\mathbf{r}}' },
      { label: 'Impact Parameter Relation', tex: 'b = \\frac{k Z_1 Z_2 e^2}{2E}\\cot\\!\\left(\\frac{\\theta}{2}\\right)' },
      { label: 'Closest Approach', tex: 'r_{\\min} = \\frac{d}{2}\\left(1 + \\sqrt{1 + \\left(\\frac{2b}{d}\\right)^2}\\right), \\quad d = \\frac{k Z_1 Z_2 e^2}{E}' },
      { label: 'Rutherford Cross-Section', tex: '\\frac{d\\sigma}{d\\Omega} = \\left(\\frac{k Z_1 Z_2 e^2}{4E}\\right)^2 \\csc^4\\!\\left(\\frac{\\theta}{2}\\right)' },
    ],
    derivations: [
      {
        id: 'ruth-hyperbola',
        title: 'Repulsive Inverse-Square Hyperbolic Orbit',
        steps: [
          {
            title: 'Binet equation with repulsive sign',
            explanation: 'Reversing the sign of the central force flips the constant term on the right-hand side of Binet’s equation.',
            equation: 'u(\\phi) = \\frac{1}{p}(e\\cos\\phi - 1), \\qquad e = \\sqrt{1 + \\frac{2EL^2}{mK^2}} > 1',
          },
          {
            title: 'Asymptote angles',
            explanation: 'As r → ∞ (u → 0), cos φ_∞ = 1/e. By symmetry the total deflection angle satisfies θ = π − 2φ_∞.',
            equation: '\\cot\\!\\left(\\frac{\\theta}{2}\\right) = \\tan\\phi_\\infty = \\sqrt{e^2 - 1} = \\frac{2bE}{K}',
          },
        ],
      },
      {
        id: 'ruth-cross-section',
        title: 'Derivation of the Differential Scattering Cross-Section',
        steps: [
          {
            title: 'Flux conservation in an annular ring',
            explanation: 'Particles entering an annulus of radius b and width db scatter into solid angle dΩ = 2π sinθ |dθ|.',
            equation: '\\frac{d\\sigma}{d\\Omega} = \\frac{b}{\\sin\\theta}\\left|\\frac{db}{d\\theta}\\right|',
          },
          {
            title: 'Differentiate b(θ) = (d/2) cot(θ/2)',
            explanation: 'Compute |db/dθ| = (d/4) csc²(θ/2) and apply sinθ = 2 sin(θ/2) cos(θ/2).',
            equation: '\\frac{d\\sigma}{d\\Omega} = \\left(\\frac{d}{2}\\cot\\frac{\\theta}{2}\\right)\\frac{1}{2\\sin\\frac{\\theta}{2}\\cos\\frac{\\theta}{2}}\\left(\\frac{d}{4}\\csc^2\\frac{\\theta}{2}\\right) = \\left(\\frac{K}{4E}\\right)^2 \\csc^4\\!\\left(\\frac{\\theta}{2}\\right)',
          },
        ],
      },
      {
        id: 'ruth-history',
        title: 'Geiger–Marsden Gold Foil Experiment & Nuclear Discovery',
        steps: [
          {
            title: 'Plum-pudding failure',
            explanation: 'A uniform positive cloud predicted only tiny Gaussian deflections (< 1°). Backscattering above 90° was statistically impossible.',
            equation: 'P(\\theta > 90^\\circ) \\propto \\frac{1}{E^2} \\quad \\text{(point-like Coulomb core)}',
          },
          {
            title: 'Upper bound on nuclear radius',
            explanation: 'For 7.7 MeV α-particles scattering off gold (Z = 79), the head-on distance d ≈ 30 fm showed the nucleus is over 10,000× smaller than the atom.',
            equation: 'r_{\\text{nuc}} < d = \\frac{k Z_1 Z_2 e^2}{E} \\approx 3 \\times 10^{-14}\\,\\text{m}',
          },
        ],
      },
    ],
    applications: [
      { title: 'Rutherford Backscattering Spectrometry (RBS)', summary: 'Materials scientists fire MeV He⁺ ions at silicon wafers to measure elemental composition and film thickness non-destructively.' },
      { title: 'Nuclear Radius Mapping', summary: 'Deviations from pure csc⁴(θ/2) scattering at very high energies reveal where the strong nuclear force begins.' },
      { title: 'Plasma Coulomb Collisions', summary: 'Fusion tokamak models rely on Rutherford cross-sections to calculate ion-ion scattering and energy loss rates.' },
    ],
  },
  gyroscope: {
    intuition: [
      'A spinning flywheel resists changes to the direction of its angular momentum vector L. When gravity applies a horizontal torque τ = r × Mg perpendicular to L, the vector rotates sideways instead of tipping downward.',
      'This sideways chase is gyroscopic precession: dL/dt = τ causes the spin axis to sweep steadily around the vertical axis at angular rate Ω_p ≈ Mgr / (I₃ ω_s).',
      'Faster spin ω_s means larger angular momentum L, so the same gravitational torque bends L through a smaller angle per second—yielding slower, more rock-steady precession.',
    ],
    governingEquations: [
      { label: 'Inertia Tensor', tex: 'L_i = \\sum_j I_{ij}\\omega_j, \\quad I_{ij} = \\int (r^2\\delta_{ij} - x_i x_j)\\,dm' },
      { label: 'Torque–Momentum Law', tex: '\\boldsymbol{\\tau} = \\frac{d\\mathbf{L}}{dt} = \\boldsymbol{\\Omega}_p \\times \\mathbf{L}' },
      { label: 'Steady Precession Rate', tex: '\\Omega_p \\approx \\frac{Mgr}{I_3\\omega_s}' },
      { label: 'Rotational Kinetic Energy', tex: 'T = \\frac{1}{2}\\boldsymbol{\\omega}^T \\mathbf{I}\\, \\boldsymbol{\\omega} = \\frac{1}{2}(I_1\\omega_1^2 + I_2\\omega_2^2 + I_3\\omega_3^2)' },
    ],
    derivations: [
      {
        id: 'gyro-euler-matrix',
        title: 'Z-X-Z Euler Angle Rotation Matrix & Body Angular Velocity',
        steps: [
          {
            title: 'Sequential intrinsic rotations',
            explanation: 'Rotate first by precession φ about lab Z, next by nutation θ about the line of nodes N, and finally by spin ψ about the body symmetry axis z′.',
            equation: 'R(\\phi,\\theta,\\psi) = R_z(\\psi)\\,R_x(\\theta)\\,R_z(\\phi)',
          },
          {
            title: 'Project rotation rates onto body axes',
            explanation: 'Combine ω = φ̇ ẑ + θ̇ n̂ + ψ̇ ẑ′ and transform into the body-fixed principal frame.',
            equation: '\\begin{aligned}\\omega_1 &= \\dot{\\phi}\\sin\\theta\\sin\\psi + \\dot{\\theta}\\cos\\psi \\\\ \\omega_2 &= \\dot{\\phi}\\sin\\theta\\cos\\psi - \\dot{\\theta}\\sin\\psi \\\\ \\omega_3 &= \\dot{\\phi}\\cos\\theta + \\dot{\\psi}\\end{aligned}',
          },
        ],
      },
      {
        id: 'gyro-precession',
        title: 'Steady Gyroscopic Precession Formula',
        steps: [
          {
            title: 'Evaluate gravitational torque magnitude',
            explanation: 'At inclination θ from the vertical, the center of mass lies at horizontal lever arm r sinθ.',
            equation: '|\\boldsymbol{\\tau}| = |\\mathbf{r} \\times M\\mathbf{g}| = Mgr\\sin\\theta',
          },
          {
            title: 'Equate with |Ω_p × L|',
            explanation: 'In the fast-spin limit L ≈ I₃ ω_s aligned with the axle, the rate of change of L is Ω_p L sinθ.',
            equation: '\\Omega_p (I_3\\omega_s\\sin\\theta) = Mgr\\sin\\theta \\implies \\Omega_p \\approx \\frac{Mgr}{I_3\\omega_s}',
          },
        ],
      },
    ],
    applications: [
      { title: 'Inertial Navigation Systems (INS)', summary: 'Submarines, aircraft, and spacecraft use gimbaled and optical gyroscopes to maintain orientation without GPS.' },
      { title: 'Reaction Wheels & CMGs', summary: 'Space stations like the ISS tilt heavy spinning Control Moment Gyroscopes to reorient without expending propellant.' },
      { title: 'Bicycle & Motorcycle Stability', summary: 'Wheel spin angular momentum contributes precession torque that assists steering self-correction during leans.' },
    ],
  },
  top: {
    intuition: [
      'A heavy symmetrical top moves simultaneously in three angles: spinning about its symmetry axis (ψ), precessing around the vertical (φ), and bobbing up and down in inclination (θ) — a motion called nutation.',
      'Because neither gravity nor the pivot torque depends on φ or ψ, two canonical angular momenta p_φ and p_ψ are strictly conserved. This reduces the entire 3D motion to a 1D particle sliding in an effective potential U_eff(θ).',
      'When released from rest (φ̇₀ = 0), the top initially falls slightly under gravity, gaining precession momentum until it bounces back up—creating the iconic cusped nutation curve traced on the unit sphere.',
    ],
    governingEquations: [
      { label: 'Lagrangian (Heavy Top)', tex: '\\mathcal{L} = \\frac{1}{2}I_1(\\dot{\\theta}^2 + \\dot{\\phi}^2\\sin^2\\theta) + \\frac{1}{2}I_3(\\dot{\\psi} + \\dot{\\phi}\\cos\\theta)^2 - Mgl\\cos\\theta' },
      { label: 'Conserved Momenta', tex: 'p_\\psi = I_3\\omega_3 = \\text{const}, \\qquad p_\\phi = I_1\\dot{\\phi}\\sin^2\\theta + p_\\psi\\cos\\theta = \\text{const}' },
      { label: 'Effective Potential', tex: 'U_{\\text{eff}}(\\theta) = \\frac{(p_\\phi - p_\\psi\\cos\\theta)^2}{2I_1\\sin^2\\theta} + Mgl\\cos\\theta' },
      { label: 'Sleeping Top Condition', tex: 'I_3^2\\omega_3^2 > 4MglI_1' },
    ],
    derivations: [
      {
        id: 'top-euler',
        title: 'Euler’s Rigid-Body Equations in the Principal Frame',
        steps: [
          {
            title: 'Differentiate L in the rotating body frame',
            explanation: 'Use (dL/dt)_lab = (dL/dt)_body + ω × L = τ with principal moments I₁ = I₂ ≠ I₃.',
            equation: '\\begin{aligned}I_1\\dot{\\omega}_1 - (I_1 - I_3)\\omega_2\\omega_3 &= \\tau_1 \\\\ I_1\\dot{\\omega}_2 - (I_3 - I_1)\\omega_3\\omega_1 &= \\tau_2 \\\\ I_3\\dot{\\omega}_3 &= 0\\end{aligned}',
          },
        ],
      },
      {
        id: 'top-cyclic',
        title: 'Cyclic Coordinates, Effective Potential & Nutation Turning Points',
        steps: [
          {
            title: 'Eliminate φ̇ using conserved p_φ',
            explanation: 'Solve p_φ = I₁ φ̇ sin²θ + p_ψ cosθ for φ̇ and substitute into the conserved total energy E.',
            equation: 'E\' = E - \\frac{p_\\psi^2}{2I_3} = \\frac{1}{2}I_1\\dot{\\theta}^2 + \\frac{(p_\\phi - p_\\psi\\cos\\theta)^2}{2I_1\\sin^2\\theta} + Mgl\\cos\\theta',
          },
          {
            title: 'Determine nutation bounds θ₁ ≤ θ ≤ θ₂',
            explanation: 'Setting θ̇ = 0 yields the roots of E′ = U_eff(θ). Cusps occur if φ̇(θ₁) = 0; loops occur if φ̇ reverses sign between θ₁ and θ₂.',
            equation: '\\dot{\\phi}(\\theta) = \\frac{p_\\phi - p_\\psi\\cos\\theta}{I_1\\sin^2\\theta}',
          },
        ],
      },
      {
        id: 'top-sleep',
        title: 'Stability Criterion for the Upright “Sleeping Top”',
        steps: [
          {
            title: 'Expand U_eff(θ) near θ = 0',
            explanation: 'For a vertical top, p_φ = p_ψ. Expanding in small θ yields an effective quadratic harmonic potential.',
            equation: 'U_{\\text{eff}}(\\theta) \\approx Mgl + \\frac{1}{2}\\left(\\frac{p_\\psi^2}{4I_1} - Mgl\\right)\\theta^2',
          },
          {
            title: 'Require positive curvature (d²U_eff/dθ² > 0)',
            explanation: 'The upright position is stable only when the spin term exceeds gravity’s destabilizing pull.',
            equation: '\\frac{I_3^2\\omega_3^2}{4I_1} > Mgl \\iff I_3^2\\omega_3^2 > 4MglI_1',
          },
        ],
      },
    ],
    applications: [
      { title: 'Axial Precession of the Equinoxes', summary: 'Solar and lunar tidal torques cause Earth’s tilted spin axis to precess around the ecliptic pole every 25,772 years.' },
      { title: 'Spinning Spacecraft Attitude Stability', summary: 'Artillery shells and spin-stabilized satellites must satisfy strict oblate/prolate inertia ratios to avoid tumbling.' },
      { title: 'NMR & Larmor Precession', summary: 'Magnetic moments in quantum mechanics obey the exact classical torque-precession analogy inside MRI scanners.' },
    ],
  },
  coriolis: {
    intuition: [
      'In the left (Inertial) viewport, the puck glides along a completely straight line, and the Earth air parcel follows a pure great-circle geodesic. No mysterious sideways force acts on it at all.',
      'In the right (Co-Rotating) viewport, our camera spins alongside the planet or turntable. Because the floor rotates beneath the moving object, its path appears to curve strongly sideways.',
      'In the Northern Hemisphere (λ > 0), moving objects deflect to the RIGHT of their velocity vector; in the Southern Hemisphere (λ < 0), they deflect to the LEFT. At the equator, the horizontal component vanishes.',
    ],
    governingEquations: [
      { label: 'Vector Time Derivative', tex: '\\left(\\frac{d\\mathbf{A}}{dt}\\right)_{\\text{inertial}} = \\left(\\frac{d\\mathbf{A}}{dt}\\right)_{\\text{rot}} + \\boldsymbol{\\Omega} \\times \\mathbf{A}' },
      { label: 'Rotating Frame Acceleration', tex: '\\mathbf{a}_{\\text{rot}} = \\mathbf{a}_{\\text{in}} - 2\\,\\boldsymbol{\\Omega}\\times\\mathbf{v}_{\\text{rel}} - \\boldsymbol{\\Omega}\\times(\\boldsymbol{\\Omega}\\times\\mathbf{r})' },
      { label: 'Coriolis Acceleration', tex: '\\mathbf{a}_C = -2\\,\\boldsymbol{\\Omega}\\times\\mathbf{v}_{\\text{rel}}, \\qquad |a_{C,\\text{horiz}}| = 2\\Omega v|\\sin\\lambda|' },
      { label: 'Centrifugal Acceleration', tex: '\\mathbf{a}_{\\text{cf}} = -\\boldsymbol{\\Omega}\\times(\\boldsymbol{\\Omega}\\times\\mathbf{r})' },
    ],
    derivations: [
      {
        id: 'cor-deriv',
        title: 'Acceleration in a Non-Inertial Rotating Coordinate Frame',
        steps: [
          {
            title: 'Apply the transport operator once to position r',
            explanation: 'Relate inertial velocity to rotating-frame velocity v_rel.',
            equation: '\\mathbf{v}_{\\text{in}} = \\mathbf{v}_{\\text{rel}} + \\boldsymbol{\\Omega}\\times\\mathbf{r}',
          },
          {
            title: 'Apply the transport operator a second time to v_in',
            explanation: 'For constant Ω (zero Euler term Ω̇ × r), two cross-terms combine into the Coriolis acceleration.',
            equation: '\\mathbf{a}_{\\text{in}} = \\mathbf{a}_{\\text{rel}} + 2\\,\\boldsymbol{\\Omega}\\times\\mathbf{v}_{\\text{rel}} + \\boldsymbol{\\Omega}\\times(\\boldsymbol{\\Omega}\\times\\mathbf{r})',
          },
          {
            title: 'Isolate the apparent accelerations',
            explanation: 'Moving inertial fictitious terms to the force side reveals Coriolis and centrifugal accelerations.',
            equation: '\\mathbf{a}_{\\text{rel}} = \\frac{\\mathbf{F}}{m} \\underbrace{- 2\\,\\boldsymbol{\\Omega}\\times\\mathbf{v}_{\\text{rel}}}_{\\text{Coriolis}} \\underbrace{- \\boldsymbol{\\Omega}\\times(\\boldsymbol{\\Omega}\\times\\mathbf{r})}_{\\text{Centrifugal}}',
          },
        ],
      },
      {
        id: 'cor-latitude',
        title: 'Horizontal Coriolis Component vs. Latitude λ',
        steps: [
          {
            title: 'Decompose Ω into vertical and northward components',
            explanation: 'At latitude λ, Ω points parallel to the Earth’s axis: Ω = Ω cosλ n̂_N + Ω sinλ n̂_up.',
            equation: '\\mathbf{a}_{C,\\text{horiz}} = -2\\Omega\\sin\\lambda\\,(\\hat{\\mathbf{n}}_{\\text{up}} \\times \\mathbf{v}_{\\text{horiz}})',
          },
        ],
      },
    ],
    applications: [
      { title: 'Cyclones & Trade Winds', summary: 'Air rushing into low-pressure zones deflects right in the Northern Hemisphere, spawning counter-clockwise hurricanes (clockwise in the South).' },
      { title: 'Foucault Pendulum', summary: 'A tall pendulum’s oscillation plane appears to rotate at rate Ω sinλ per hour, proving directly that Earth rotates on its axis.' },
      { title: 'Long-Range Ballistics & Oceanography', summary: 'Artillery shells, missiles, and giant ocean gyres require continuous Coriolis corrections over tens to thousands of kilometers.' },
    ],
  },
  chain: {
    intuition: [
      'When coupled masses vibrate around equilibrium, their individual motions look complicated—energy sloshes back and forth in beating envelopes between neighboring masses.',
      'Yet every small oscillation is simply a linear superposition of special collective patterns called Normal Modes. In a pure normal mode, every mass oscillates sinusoidally at the exact same angular frequency ω_p.',
      'As the number of masses N increases toward infinity, discrete normal modes smoothly morph into standing waves on a continuous vibrating string, governed by the 1D wave equation.',
    ],
    governingEquations: [
      { label: 'Generalized Eigenvalue Problem', tex: '\\det(\\mathbf{V} - \\omega^2\\mathbf{T}) = 0' },
      { label: 'Two Coupled Oscillators', tex: '\\omega_1 = \\sqrt{\\frac{k}{m}}, \\qquad \\omega_2 = \\sqrt{\\frac{k + 2k_c}{m}}' },
      { label: 'N-Mass Chain Dispersion', tex: '\\omega_p = 2\\sqrt{\\frac{k}{m}}\\sin\\!\\left(\\frac{p\\pi}{2(N+1)}\\right), \\quad p = 1,\\dots,N' },
      { label: 'Eigenvector Profile', tex: 'A_{j,p} = \\sin\\!\\left(\\frac{jp\\pi}{N+1}\\right)' },
    ],
    derivations: [
      {
        id: 'chain-eigen',
        title: 'Taylor Expansion & Generalized Eigenvalue Problem',
        steps: [
          {
            title: 'Quadratic approximation near equilibrium',
            explanation: 'At a stable minimum ∂V/∂q_i = 0, leaving the Hessian stiffness matrix V_ij.',
            equation: 'V(\\mathbf{q}) \\approx V_0 + \\frac{1}{2}\\sum_{i,j} V_{ij} q_i q_j, \\qquad T(\\dot{\\mathbf{q}}) = \\frac{1}{2}\\sum_{i,j} T_{ij} \\dot{q}_i \\dot{q}_j',
          },
          {
            title: 'Seek harmonic normal-mode solutions',
            explanation: 'Substituting q(t) = a e^(iωt) converts the coupled ODEs into a symmetric matrix eigenvalue equation.',
            equation: '(\\mathbf{V} - \\omega^2\\mathbf{T})\\mathbf{a} = 0 \\implies \\det(\\mathbf{V} - \\omega^2\\mathbf{T}) = 0',
          },
        ],
      },
      {
        id: 'chain-coupled',
        title: 'Explicit Normal Modes & Beating for Two Coupled Oscillators',
        steps: [
          {
            title: 'Symmetric and antisymmetric coordinates',
            explanation: 'Define Q₁ = (x₁ + x₂)/√2 (middle spring unstretched) and Q₂ = (x₁ − x₂)/√2 (middle spring stretched by 2x).',
            equation: '\\ddot{Q}_1 = -\\frac{k}{m}Q_1, \\qquad \\ddot{Q}_2 = -\\frac{k + 2k_c}{m}Q_2',
          },
          {
            title: 'Energy beating envelope',
            explanation: 'Starting from x₁(0) = A, x₂(0) = 0 produces rapid oscillation at (ω₁+ω₂)/2 modulated by a slow beat at |ω₂−ω₁|/2.',
            equation: 'x_1(t) = A\\cos\\!\\left(\\frac{\\omega_2-\\omega_1}{2}t\\right)\\cos\\!\\left(\\frac{\\omega_2+\\omega_1}{2}t\\right)',
          },
        ],
      },
      {
        id: 'chain-dispersion',
        title: 'N-Mass Harmonic Chain & Continuum Limit to the Wave Equation',
        steps: [
          {
            title: 'Discrete standing-wave ansatz',
            explanation: 'Substitute x_j(t) = sin(j p π / (N+1)) cos(ω_p t) into m ẍ_j = k(x_{j-1} + x_{j+1} − 2x_j).',
            equation: '-\\omega_p^2 = \\frac{k}{m}\\left[2\\cos\\!\\left(\\frac{p\\pi}{N+1}\\right) - 2\\right] = -\\frac{4k}{m}\\sin^2\\!\\left(\\frac{p\\pi}{2(N+1)}\\right)',
          },
          {
            title: 'Continuum limit (a → 0, N → ∞)',
            explanation: 'With linear density ρ = m/a and tension τ = ka, the discrete difference becomes a second spatial derivative.',
            equation: '\\frac{\\partial^2 u}{\\partial t^2} = c^2\\frac{\\partial^2 u}{\\partial x^2}, \\qquad c = a\\sqrt{\\frac{k}{m}} = \\sqrt{\\frac{\\tau}{\\rho}}',
          },
        ],
      },
    ],
    applications: [
      { title: 'Crystal Phonon Dispersion', summary: 'Thermal vibrations of solid lattices are quantized normal modes of coupled atomic chains — acoustic and optical phonons.' },
      { title: 'Structural Earthquake Engineering', summary: 'Skyscrapers and bridges are modeled as coupled mass-spring chains to avoid resonance with seismic normal frequencies.' },
      { title: 'Molecular Spectroscopy', summary: 'Infrared absorption peaks correspond directly to symmetric, antisymmetric, and bending normal modes of chemical bonds.' },
    ],
  },
};
