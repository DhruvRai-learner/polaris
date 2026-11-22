import fs from 'fs';
import path from 'path';
import { calculateParMinutes } from '../src/domain/timer';
import type { Mission } from '../src/domain/types';

const syllabus = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'content/syllabus/gate-ece.json'), 'utf8')
);

const missionsDir = path.resolve(process.cwd(), 'content/missions/gate-ece');
fs.mkdirSync(missionsDir, { recursive: true });

const TOPIC_DETAILS: Record<string, { why: string; scopeIn: string[]; scopeOut: string[]; startHere: string; steps: { title: string; body: string; estimateMinutes: number }[]; outcome: string }> = {
  'networks-kcl-kvl-theorems': {
    why: 'Basic network theorems form the foundation of circuit analysis in GATE ECE, accounting for 3 to 5 marks directly or indirectly in every paper.',
    scopeIn: ['KCL and KVL in nodal and mesh analysis', 'Thevenin and Norton equivalent circuits', 'Dependent and independent source networks', 'Maximum power transfer theorem for DC and AC'],
    scopeOut: ['Three-phase unbalanced systems', 'Graph theory cutset matrices'],
    startHere: 'Review standard convention for dependent sources before solving loop equations.',
    steps: [
      { title: 'Source Transformation and Node Equations', body: 'Review dependent source handling with nodal analysis and supernodes.', estimateMinutes: 20 },
      { title: 'Thevenin and Norton Derivations', body: 'Calculate open-circuit voltage and find Norton short-circuit current across load terminals.', estimateMinutes: 25 },
      { title: 'Maximum Power Transfer Analysis', body: 'Derive load matching conditions for resistive and complex impedances.', estimateMinutes: 15 },
    ],
    outcome: 'Solve any linear circuit with dependent sources and determine equivalent models in under 4 minutes.'
  },
  'eng-math-linear-algebra': {
    why: 'Linear algebra carries 4 to 6 marks in GATE ECE and offers high return on study time with predictable question patterns.',
    scopeIn: ['Matrix rank and consistency of linear systems', 'Eigenvalues and eigenvectors', 'Cayley-Hamilton theorem and matrix powers', 'Vector spaces and basis dimensions'],
    scopeOut: ['Jordan canonical form beyond 3x3', 'Singular value decomposition details'],
    startHere: 'Start by writing characteristic polynomial using trace and determinant properties.',
    steps: [
      { title: 'Rank and System Consistency', body: 'Check rank conditions for unique, infinite, and zero solutions of Ax = b.', estimateMinutes: 20 },
      { title: 'Eigenvalues and Cayley-Hamilton', body: 'Use trace, determinant, and characteristic equation to compute high matrix powers.', estimateMinutes: 25 },
      { title: 'Diagonalization and Multiplicity', body: 'Evaluate geometric multiplicity versus algebraic multiplicity for defectiveness.', estimateMinutes: 20 },
    ],
    outcome: 'Determine system consistency, eigenvalues, and matrix polynomials accurately.'
  },
  'signals-fourier-series-transform': {
    why: 'Fourier analysis is essential for understanding frequency response, filtering, and communication system bandwidth.',
    scopeIn: ['Continuous-time Fourier series (trigonometric and exponential)', 'Dirichlet conditions and Gibbs phenomenon', 'Continuous-time Fourier transform properties', 'Duality and frequency shifting'],
    scopeOut: ['Wavelet transforms', 'Short-time Fourier transforms'],
    startHere: 'Write down duality and time-scaling formulas on your scratch pad first.',
    steps: [
      { title: 'Fourier Series Coefficients', body: 'Compute ak coefficients and evaluate symmetry simplifications (even, odd, half-wave).', estimateMinutes: 25 },
      { title: 'Transform Properties and Pairs', body: 'Apply duality, differentiation in time, and convolution theorem to solve signals.', estimateMinutes: 25 },
      { title: 'Parseval Energy Theorem', body: 'Calculate total signal energy across frequency bands using spectral density.', estimateMinutes: 20 },
    ],
    outcome: 'Calculate continuous Fourier transform and spectral content of arbitrary piecewise signals.'
  },
  'control-routh-hurwitz-root-locus': {
    why: 'Root locus and stability analysis are guaranteed questions in GATE Control Systems, testing system parameters and transient response.',
    scopeIn: ['Routh-Hurwitz stability criterion and special cases', 'Root locus construction rules', 'Asymptotes, centroid, and departure angles', 'Gain margin and imaginary axis crossovers'],
    scopeOut: ['Nonlinear system stability', 'Lyapunov stability analysis'],
    startHere: 'Identify open-loop poles and zeros to mark real-axis root locus branches.',
    steps: [
      { title: 'Routh Array and Row of Zeros', body: 'Form auxiliary polynomial when entire row vanishes to locate imaginary axis poles.', estimateMinutes: 25 },
      { title: 'Asymptotes and Breakaway Points', body: 'Calculate centroid, asymptote angles, and solve dK/ds = 0 for breakaway locations.', estimateMinutes: 25 },
      { title: 'Marginal Stability and Gain K Range', body: 'Determine the range of K for stable operation using Routh array sign changes.', estimateMinutes: 20 },
    ],
    outcome: 'Sketch root locus plots and evaluate stability margins for higher order systems.'
  },
  'analog-opamp-feedback': {
    why: 'Op-amp circuits appear in both 1-mark and 2-mark questions, testing virtual ground concepts and negative feedback amplifier analysis.',
    scopeIn: ['Ideal op-amp approximations (virtual short and open)', 'Inverting, non-inverting, and differential amplifiers', 'Integrators, differentiators, and instrumentation amplifiers', 'Slew rate and finite open-loop gain effects'],
    scopeOut: ['Transistor level internal layout of 741', 'Advanced CMOS op-amp frequency compensation'],
    startHere: 'Verify negative feedback connection before applying virtual short concept.',
    steps: [
      { title: 'Basic Inverting and Non-Inverting Configurations', body: 'Derive closed-loop gain with ideal virtual ground assumptions.', estimateMinutes: 20 },
      { title: 'Differential and Instrumentation Amps', body: 'Analyze common-mode rejection ratio and calculate differential voltage gain.', estimateMinutes: 25 },
      { title: 'Practical Limitations: Slew Rate and Bandwidth', body: 'Compute maximum undistorted frequency given output amplitude and slew rate.', estimateMinutes: 20 },
    ],
    outcome: 'Analyze linear and nonlinear operational amplifier circuits under ideal and practical limits.'
  },
  'digital-boolean-algebra-kmaps': {
    why: 'Boolean algebra and logic minimization provide rapid marks that require minimal calculation time during the exam.',
    scopeIn: ['Canonical SOP and POS forms', 'Boolean algebraic theorems and De Morgan laws', 'Karnaugh maps up to 4 variables', 'Don-care condition optimization'],
    scopeOut: ['Quine-McCluskey method for 6+ variables', 'Hazards and glitch elimination'],
    startHere: 'Plot minterms on a 4-variable Gray code grid.',
    steps: [
      { title: 'Algebraic Simplification and Duals', body: 'Apply absorption and consensus theorems to reduce Boolean expressions.', estimateMinutes: 20 },
      { title: 'K-Map Grouping and Prime Implicants', body: 'Form essential prime implicants and include don-care terms for maximum loop size.', estimateMinutes: 25 },
      { title: 'NAND and NOR Gate Implementation', body: 'Convert two-level SOP expressions into universal NAND-NAND and NOR-NOR structures.', estimateMinutes: 20 },
    ],
    outcome: 'Minimize complex logic functions into minimal hardware gate implementations.'
  },
  'general-aptitude-numerical-ability': {
    why: 'General aptitude contributes 15 full marks in Section 1 and sets the momentum for the entire GATE paper.',
    scopeIn: ['Percentages, profit and loss, and ratios', 'Time, speed, distance, and work rates', 'Data interpretation and basic probability', 'Number series and elementary geometry'],
    scopeOut: ['Advanced trigonometry', 'Higher coordinate geometry'],
    startHere: 'Focus on unit conversion and ratios before setting up algebraic variables.',
    steps: [
      { title: 'Ratios and Work Rate Formulas', body: 'Use inverse proportion rules for men, hours, and days completion problems.', estimateMinutes: 20 },
      { title: 'Percentages and Profit-Loss Calculations', body: 'Calculate successive percentage changes and effective discount rates.', estimateMinutes: 20 },
      { title: 'Speed, Distance, and Relative Motion', body: 'Solve train crossing, stream motion, and circular track pacing questions.', estimateMinutes: 20 },
    ],
    outcome: 'Solve Section 1 numerical aptitude questions quickly and cleanly with high accuracy.'
  }
};

let count = 0;
for (const topic of syllabus.topics) {
  const details = TOPIC_DETAILS[topic.id] ?? {
    why: `Mastering ${topic.name} is a key requirement for the GATE ECE examination.`,
    scopeIn: [`Core theoretical concepts of ${topic.name}`, 'Standard GATE ECE problem archetypes', 'Formula application and edge conditions'],
    scopeOut: ['Exotic derivations outside the official syllabus'],
    startHere: `Review key definitions and core relationships for ${topic.name}.`,
    steps: [
      { title: 'Core Concepts Review', body: `Study foundational theory and formulas for ${topic.name}.`, estimateMinutes: 25 },
      { title: 'Archetype Problem Solving', body: `Work through standard solved examples for ${topic.name}.`, estimateMinutes: 30 },
      { title: 'Formula Consolidation', body: `Summarize key equations into your topic formula sheet.`, estimateMinutes: 15 },
    ],
    outcome: `Recognize and solve standard questions on ${topic.name} within par time.`
  };

  const practice = {
    topicId: topic.id,
    questionCount: 5,
    secondsPerQuestion: 180,
  };

  const test = {
    questionCount: 3,
    secondsPerQuestion: 180,
    passPercent: 66,
  };

  const parMinutes = calculateParMinutes(details.steps, practice, test);

  const mission: Mission = {
    id: topic.id,
    topicId: topic.id,
    reviewStatus: 'draft',
    why: details.why,
    scope: {
      in: details.scopeIn,
      out: details.scopeOut,
    },
    startHere: details.startHere,
    studySteps: details.steps,
    practice,
    outcome: details.outcome,
    test,
    source: 'Polaris GATE ECE Curriculum Team',
    parMinutes,
  };

  const filePath = path.join(missionsDir, `${topic.id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(mission, null, 2) + '\n', 'utf8');
  count++;
}

console.log(`Generated ${count} mission cards in ${missionsDir}.`);
