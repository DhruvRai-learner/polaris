import type { SprintTopic, SprintTier } from './types';

// Public checklist metadata only. Never infer a student's activity from the original workbook.
const plan: [SprintTier, string, string, number][] = [
  ['Tier 1', 'General Aptitude', 'Numerical Ability: Percentages, Ratios & Work', 5],
  ['Tier 1', 'General Aptitude', 'Verbal Reasoning & Critical Thinking', 5],
  ['Tier 1', 'Engineering Mathematics', 'Linear Algebra: Eigenvalues & Cayley-Hamilton', 10],
  ['Tier 1', 'Engineering Mathematics', 'Calculus: Maxima/Minima & Vector Calculus', 10],
  ['Tier 1', 'Engineering Mathematics', 'Probability & Statistics: Distributions & Bayes', 10],
  ['Tier 1', 'Engineering Mathematics', 'Differential Equations & Complex Analysis', 10],
  ['Tier 1', 'Networks', 'KCL, KVL, Thevenin & Norton Theorems', 8],
  ['Tier 1', 'Networks', 'Two-Port Networks & Maximum Power Transfer', 8],
  ['Tier 1', 'Networks', 'Transient Response: First & Second Order RLC', 8],
  ['Tier 1', 'Networks', 'AC Network Analysis & Resonance', 8],
  ['Tier 1', 'Signals and Systems', 'Continuous-Time LTI & Graphical Convolution', 9],
  ['Tier 1', 'Signals and Systems', 'Fourier Series & Continuous Fourier Transform', 9],
  ['Tier 1', 'Signals and Systems', 'Laplace Transform & Region of Convergence (ROC)', 9],
  ['Tier 1', 'Signals and Systems', 'Z-Transform & Discrete-Time System Analysis', 9],
  ['Tier 2', 'Control Systems', 'Routh-Hurwitz Stability & Root Locus Rules', 10],
  ['Tier 2', 'Control Systems', 'Bode Plots & Gain/Phase Margins', 10],
  ['Tier 2', 'Control Systems', 'State Space Representations & Controllability', 10],
  ['Tier 2', 'Control Systems', 'Compensators, Controllers & Nyquist Stability', 10],
  ['Tier 2', 'Analog Circuits', 'Op-Amp Ideal Characteristics & Negative Feedback', 10],
  ['Tier 2', 'Analog Circuits', 'BJT & MOSFET Small-Signal Analysis', 10],
  ['Tier 2', 'Analog Circuits', 'Feedback Amplifiers & Stability Analysis', 10],
  ['Tier 2', 'Analog Circuits', 'Active Filters, Oscillators & Regulators', 10],
  ['Tier 2', 'Communications', 'Random Variables & Noise Distribution', 10],
  ['Tier 2', 'Communications', 'Random Processes & Power Spectral Density', 10],
  ['Tier 2', 'Communications', 'Amplitude Modulation (AM, DSB-SC, SSB)', 10],
  ['Tier 2', 'Communications', 'Digital Modulation: ASK, FSK, PSK, QAM & BER', 10],
  ['Tier 2', 'Communications', 'Information Theory & Error Correction Coding', 10],
  ['Tier 3', 'Electronic Devices', 'Semiconductor Energy Bands & Carrier Concentrations', 8],
  ['Tier 3', 'Electronic Devices', 'PN Junction Diode Physics & Depletion Width', 8],
  ['Tier 3', 'Electronic Devices', 'MOSFET I-V Characteristics & Capacitances', 8],
  ['Tier 3', 'Electronic Devices', 'BJT Physics & High-Frequency Models', 8],
  ['Tier 3', 'Digital Electronics', 'Boolean Algebra & K-Maps Simplification', 8],
  ['Tier 3', 'Digital Electronics', 'Combinational Circuits: Multiplexers & Decoders', 8],
  ['Tier 3', 'Digital Electronics', 'Sequential Logic: Flip-Flops & Finite State Machines', 8],
  ['Tier 3', 'Digital Electronics', 'Data Converters: ADC & DAC Architectures', 8],
  ['Tier 4', 'Electromagnetics', 'Maxwell Equations & Uniform Plane Waves', 8],
  ['Tier 4', 'Electromagnetics', 'Transmission Lines: Reflection Coeff & VSWR', 8],
  ['Tier 4', 'Electromagnetics', 'Waveguides & Radiation / Antenna Basics', 8],
  ['Tier 4', 'Computer Organisation and Architecture', 'Machine Instructions, Addressing Modes & ALU', 6],
  ['Tier 4', 'Computer Organisation and Architecture', 'Instruction Pipelining, Cache & Memory Hierarchy', 6],
];

export function createBlankSprint(): SprintTopic[] {
  return plan.map(([tier, subject, topic, total], index) => ({
    day: index + 1, tier, subject, topic, total,
    done: 0, att: 0, cor: 0, pp: false, r1: false, r2: false, r3: false,
    formula: 'Pending', status: 'Not Started', note: '',
  }));
}
