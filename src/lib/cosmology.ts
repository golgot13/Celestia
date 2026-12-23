/**
 * Homogeneous and isotropic FLRW cosmology engine — ported faithfully from
 * observatory_core/src/cosmology.rs.
 */

export const SPEED_OF_LIGHT_KM_S = 299_792.458;
export const MPC_KM = 3.085_677_581_491_367_3e19;
export const SECONDS_PER_GIGAYEAR = 31_557_600.0e9;

export type SpatialGeometry = 'Flat' | 'Open' | 'Closed';

export type UniverseModelId =
  | 'PlanckLambdaCdm'
  | 'EinsteinDeSitter'
  | 'Milne'
  | 'DeSitter'
  | 'RadiationDominated'
  | 'OpenLambdaCdm'
  | 'ClosedLambdaCdm';

export interface CosmologicalParameters {
  h0KmSMpc: number;
  omegaMatter: number;
  omegaRadiation: number;
  omegaLambda: number;
}

export interface UniverseModelPreset {
  id: UniverseModelId;
  label: string;
  parameters: CosmologicalParameters;
}

export const PLANCK_2018_PARAMS: CosmologicalParameters = {
  h0KmSMpc: 67.4,
  omegaMatter: 0.315,
  omegaRadiation: 9.0e-5,
  omegaLambda: 0.6849,
};

export const UNIVERSE_MODELS: UniverseModelPreset[] = [
  {
    id: 'PlanckLambdaCdm',
    label: 'Planck 2018 ΛCDM',
    parameters: PLANCK_2018_PARAMS,
  },
  {
    id: 'EinsteinDeSitter',
    label: 'Einstein–de Sitter',
    parameters: { h0KmSMpc: 67.4, omegaMatter: 1.0, omegaRadiation: 0.0, omegaLambda: 0.0 },
  },
  {
    id: 'Milne',
    label: 'Milne (vide, ouvert)',
    parameters: { h0KmSMpc: 67.4, omegaMatter: 0.0, omegaRadiation: 0.0, omegaLambda: 0.0 },
  },
  {
    id: 'DeSitter',
    label: 'de Sitter (Λ pur)',
    parameters: { h0KmSMpc: 67.4, omegaMatter: 0.0, omegaRadiation: 0.0, omegaLambda: 1.0 },
  },
  {
    id: 'RadiationDominated',
    label: 'Dominé par le rayonnement',
    parameters: { h0KmSMpc: 67.4, omegaMatter: 0.0, omegaRadiation: 1.0, omegaLambda: 0.0 },
  },
  {
    id: 'OpenLambdaCdm',
    label: 'ΛCDM ouvert',
    parameters: { h0KmSMpc: 67.4, omegaMatter: 0.3, omegaRadiation: 0.0, omegaLambda: 0.5 },
  },
  {
    id: 'ClosedLambdaCdm',
    label: 'ΛCDM fermé',
    parameters: { h0KmSMpc: 67.4, omegaMatter: 0.8, omegaRadiation: 0.0, omegaLambda: 0.5 },
  },
];

function integrateSimpson(
  fn: (x: number) => number,
  lower: number,
  upper: number,
  intervals: number,
): number {
  if (upper <= lower) return 0.0;
  const base = Math.max(2, intervals);
  const n = base + (base % 2);
  const step = (upper - lower) / n;
  let sum = fn(lower) + fn(upper);
  for (let i = 1; i < n; i++) {
    const weight = i % 2 === 0 ? 2.0 : 4.0;
    sum += weight * fn(lower + i * step);
  }
  return (sum * step) / 3.0;
}

export function omegaCurvature(p: CosmologicalParameters): number {
  return 1.0 - p.omegaMatter - p.omegaRadiation - p.omegaLambda;
}

export function spatialGeometry(p: CosmologicalParameters): SpatialGeometry {
  const k = omegaCurvature(p);
  if (k > 1e-3) return 'Open';
  if (k < -1e-3) return 'Closed';
  return 'Flat';
}

export function expansionRateAtScaleFactor(p: CosmologicalParameters, scaleFactor: number): number {
  const a = Math.max(scaleFactor, 1e-8);
  const e2 =
    p.omegaRadiation / a ** 4 +
    p.omegaMatter / a ** 3 +
    omegaCurvature(p) / a ** 2 +
    p.omegaLambda;
  return Math.sqrt(Math.max(0.0, e2));
}

export function hubbleAtRedshift(p: CosmologicalParameters, z: number): number {
  const onePlusZ = 1.0 + z;
  const e2 =
    p.omegaRadiation * onePlusZ ** 4 +
    p.omegaMatter * onePlusZ ** 3 +
    omegaCurvature(p) * onePlusZ ** 2 +
    p.omegaLambda;
  if (e2 <= 0 || !Number.isFinite(e2)) return Number.NaN;
  return p.h0KmSMpc * Math.sqrt(e2);
}

export function universeAgeGyr(p: CosmologicalParameters): number | null {
  if (p.omegaMatter === 0 && p.omegaRadiation === 0 && p.omegaLambda > 0) {
    return null; // de Sitter has no finite Big Bang age
  }
  const integral = integrateSimpson(
    (a) => 1.0 / (a * expansionRateAtScaleFactor(p, a)),
    1e-8,
    1.0,
    2048,
  );
  return (integral * MPC_KM) / p.h0KmSMpc / SECONDS_PER_GIGAYEAR;
}

export function lookbackTimeGyr(p: CosmologicalParameters, z: number): number {
  if (z <= 0) return 0.0;
  const upper = 1.0 / (1.0 + z);
  const integral = integrateSimpson(
    (a) => 1.0 / (a * expansionRateAtScaleFactor(p, a)),
    upper,
    1.0,
    1024,
  );
  return (integral * MPC_KM) / p.h0KmSMpc / SECONDS_PER_GIGAYEAR;
}

export function comovingDistanceMpc(p: CosmologicalParameters, z: number): number {
  if (z <= 0) return 0.0;
  return integrateSimpson(
    (zi) => {
      const h = hubbleAtRedshift(p, zi);
      return Number.isFinite(h) && h > 0 ? SPEED_OF_LIGHT_KM_S / h : 0;
    },
    0.0,
    z,
    1024,
  );
}

export function transverseComovingDistanceMpc(p: CosmologicalParameters, z: number): number {
  const dc = comovingDistanceMpc(p, z);
  const ok = omegaCurvature(p);
  if (Math.abs(ok) < 1e-12) return dc;
  const scale = (Math.sqrt(Math.abs(ok)) * p.h0KmSMpc) / SPEED_OF_LIGHT_KM_S;
  const x = scale * dc;
  return ok > 0 ? Math.sinh(x) / scale : Math.sin(x) / scale;
}

export function luminosityDistanceMpc(p: CosmologicalParameters, z: number): number {
  return (1.0 + z) * transverseComovingDistanceMpc(p, z);
}

export function angularDiameterDistanceMpc(p: CosmologicalParameters, z: number): number {
  return transverseComovingDistanceMpc(p, z) / (1.0 + z);
}

export function distanceModulus(p: CosmologicalParameters, z: number): number | null {
  const dl = luminosityDistanceMpc(p, z);
  if (!Number.isFinite(dl) || dl <= 0) return null;
  return 5.0 * Math.log10(dl) + 25.0;
}

export function decelerationParameter(p: CosmologicalParameters, z: number): number {
  const onePlusZ = 1.0 + z;
  const h = hubbleAtRedshift(p, z);
  const e2 = (h / p.h0KmSMpc) ** 2;
  const num = 0.5 * p.omegaMatter * onePlusZ ** 3 + p.omegaRadiation * onePlusZ ** 4 - p.omegaLambda;
  return num / e2;
}

export function jerkParameter(p: CosmologicalParameters, z: number): number {
  const onePlusZ = 1.0 + z;
  const h = hubbleAtRedshift(p, z);
  const e2 = (h / p.h0KmSMpc) ** 2;
  const num = p.omegaMatter * onePlusZ ** 3 + 3.0 * p.omegaRadiation * onePlusZ ** 4 + p.omegaLambda;
  return num / e2;
}

function growthUnnormalized(p: CosmologicalParameters, scaleFactor: number): number {
  const a = Math.max(scaleFactor, 1e-6);
  const integral = integrateSimpson(
    (x) => 1.0 / (x ** 3 * expansionRateAtScaleFactor(p, x) ** 3),
    1e-6,
    a,
    512,
  );
  return 2.5 * p.omegaMatter * expansionRateAtScaleFactor(p, a) * integral;
}

export function linearGrowthFactor(p: CosmologicalParameters, scaleFactor: number): number {
  if (p.omegaMatter <= 0) return 0.0;
  const norm = growthUnnormalized(p, 1.0);
  if (norm <= 0) return 0.0;
  return growthUnnormalized(p, scaleFactor) / norm;
}

export interface CosmologyObservables {
  geometry: SpatialGeometry;
  omegaK: number;
  hubbleZ: number;
  scaleFactor: number;
  ageGyr: number | null;
  lookbackGyr: number;
  comovingMpc: number;
  luminosityMpc: number;
  angularDiameterMpc: number;
  distanceModulusMag: number | null;
  decelerationQ: number;
  jerkJ: number;
  growthFactor: number;
}

export function evaluateCosmology(p: CosmologicalParameters, z: number): CosmologyObservables {
  const a = 1.0 / (1.0 + z);
  return {
    geometry: spatialGeometry(p),
    omegaK: omegaCurvature(p),
    hubbleZ: hubbleAtRedshift(p, z),
    scaleFactor: a,
    ageGyr: universeAgeGyr(p),
    lookbackGyr: lookbackTimeGyr(p, z),
    comovingMpc: comovingDistanceMpc(p, z),
    luminosityMpc: luminosityDistanceMpc(p, z),
    angularDiameterMpc: angularDiameterDistanceMpc(p, z),
    distanceModulusMag: distanceModulus(p, z),
    decelerationQ: decelerationParameter(p, z),
    jerkJ: jerkParameter(p, z),
    growthFactor: linearGrowthFactor(p, a),
  };
}
