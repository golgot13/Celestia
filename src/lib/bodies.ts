/**
 * Physical, rotational (IAU WGCCRE secular elements) and J2000 Keplerian orbital
 * catalogue of the solar system — ported faithfully from observatory_core/src/bodies.rs.
 */

import { degToRad, J2000_EPOCH_JD, J2000_MEAN_OBLIQUITY_DEG, remEuclid } from './geo';

export const ASTRONOMICAL_UNIT_KM = 149_597_870.7;
export const JULIAN_CENTURY_DAYS = 36_525.0;

export type BodyClass =
  | 'Star'
  | 'TerrestrialPlanet'
  | 'GasGiant'
  | 'IceGiant'
  | 'Satellite'
  | 'MinorPlanet';

export const BODY_CLASS_LABELS: Record<BodyClass, string> = {
  Star: 'Étoile',
  TerrestrialPlanet: 'Planète tellurique',
  GasGiant: 'Géante gazeuse',
  IceGiant: 'Géante de glaces',
  Satellite: 'Satellite naturel',
  MinorPlanet: 'Planète mineure',
};

export interface IauRotationElements {
  kind: 'Iau';
  poleRaDeg: number;
  poleRaRateDegPerCentury: number;
  poleDecDeg: number;
  poleDecRateDegPerCentury: number;
  primeMeridianDeg: number;
  rotationRateDegPerDay: number;
}

export interface MeasuredPeriodRotation {
  kind: 'MeasuredPeriodOnly';
  siderealPeriodDays: number;
}

export type RotationModel = IauRotationElements | MeasuredPeriodRotation;

export interface BodyOrientation {
  poleRaDeg: number;
  poleDecDeg: number;
  primeMeridianDeg: number;
  poleConstrained: boolean;
}

export interface RingGeometry {
  innerRadiusKm: number;
  outerRadiusKm: number;
  normalOpticalDepth: number;
}

export interface HeliocentricOrbit {
  kind: 'Heliocentric';
  semiMajorAxisAu: number;
  eccentricity: number;
  inclinationDeg: number;
  longitudeAscendingNodeDeg: number;
  longitudePerihelionDeg: number;
  meanLongitudeDeg: number;
  orbitalPeriodDays: number;
}

export interface SatelliteOrbit {
  kind: 'Satellite';
  parent: string;
  semiMajorAxisKm: number;
  eccentricity: number;
  inclinationDeg: number;
  referencePlane: 'Ecliptic' | 'ParentEquator';
  argumentOfPeriapsisDeg: number;
  longitudeAscendingNodeDeg: number;
  meanAnomalyAtJ2000Deg: number;
  siderealPeriodDays: number;
  epochPhaseConstrained: boolean;
}

export type OrbitModel = { kind: 'Fixed' } | HeliocentricOrbit | SatelliteOrbit;

export interface SolarSystemBody {
  name: string;
  frenchName: string;
  bodyClass: BodyClass;
  equatorialRadiusKm: number;
  flattening: number;
  geometricAlbedo: number;
  rotation: RotationModel;
  orbit: OrbitModel;
  ring: RingGeometry | null;
  texturePath: string | null;
  baseColor: [number, number, number];
  atmosphereColor: [number, number, number];
  atmosphereScaleHeightKm: number;
  equatorialZonalWindMPerS: number;
}

function iau(
  poleRaDeg: number,
  poleRaRateDegPerCentury: number,
  poleDecDeg: number,
  poleDecRateDegPerCentury: number,
  primeMeridianDeg: number,
  rotationRateDegPerDay: number,
): IauRotationElements {
  return {
    kind: 'Iau',
    poleRaDeg,
    poleRaRateDegPerCentury,
    poleDecDeg,
    poleDecRateDegPerCentury,
    primeMeridianDeg,
    rotationRateDegPerDay,
  };
}

export function siderealPeriodDays(rotation: RotationModel): number {
  if (rotation.kind === 'MeasuredPeriodOnly') return rotation.siderealPeriodDays;
  if (Math.abs(rotation.rotationRateDegPerDay) < 1e-12) return Number.POSITIVE_INFINITY;
  return 360.0 / rotation.rotationRateDegPerDay;
}

export function evaluateBodyOrientation(model: RotationModel, julianDay: number): BodyOrientation {
  const daysSinceEpoch = julianDay - J2000_EPOCH_JD;
  const centuriesSinceEpoch = daysSinceEpoch / JULIAN_CENTURY_DAYS;

  if (model.kind === 'Iau') {
    return {
      poleRaDeg: model.poleRaDeg + model.poleRaRateDegPerCentury * centuriesSinceEpoch,
      poleDecDeg: model.poleDecDeg + model.poleDecRateDegPerCentury * centuriesSinceEpoch,
      primeMeridianDeg: remEuclid(
        model.primeMeridianDeg + model.rotationRateDegPerDay * daysSinceEpoch,
        360.0,
      ),
      poleConstrained: true,
    };
  }

  const rate =
    Math.abs(model.siderealPeriodDays) < 1e-12 ? 0.0 : 360.0 / model.siderealPeriodDays;
  return {
    poleRaDeg: 270.0,
    poleDecDeg: 90.0 - J2000_MEAN_OBLIQUITY_DEG,
    primeMeridianDeg: remEuclid(rate * daysSinceEpoch, 360.0),
    poleConstrained: false,
  };
}

export const SOLAR_SYSTEM_CATALOGUE: SolarSystemBody[] = [
  {
    name: 'Sun',
    frenchName: 'Soleil',
    bodyClass: 'Star',
    equatorialRadiusKm: 696_000.0,
    flattening: 9.0e-6,
    geometricAlbedo: 0.0,
    rotation: iau(286.13, 0.0, 63.87, 0.0, 84.176, 14.1844),
    orbit: { kind: 'Fixed' },
    ring: null,
    texturePath: null,
    baseColor: [1.0, 0.94, 0.84],
    atmosphereColor: [1.0, 0.62, 0.26],
    atmosphereScaleHeightKm: 140.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Mercury',
    frenchName: 'Mercure',
    bodyClass: 'TerrestrialPlanet',
    equatorialRadiusKm: 2_439.7,
    flattening: 0.0009,
    geometricAlbedo: 0.142,
    rotation: iau(281.0103, -0.0328, 61.4155, -0.0049, 329.5988, 6.1385108),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 0.387098,
      eccentricity: 0.20563,
      inclinationDeg: 7.00487,
      longitudeAscendingNodeDeg: 48.33167,
      longitudePerihelionDeg: 77.45645,
      meanLongitudeDeg: 252.25084,
      orbitalPeriodDays: 87.9691,
    },
    ring: null,
    texturePath: '/textures/mercury.jpg',
    baseColor: [0.55, 0.5, 0.44],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Venus',
    frenchName: 'Vénus',
    bodyClass: 'TerrestrialPlanet',
    equatorialRadiusKm: 6_051.8,
    flattening: 0.0,
    geometricAlbedo: 0.689,
    rotation: iau(272.76, 0.0, 67.16, 0.0, 160.2, -1.4813688),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 0.723332,
      eccentricity: 0.006772,
      inclinationDeg: 3.39471,
      longitudeAscendingNodeDeg: 76.68069,
      longitudePerihelionDeg: 131.53298,
      meanLongitudeDeg: 181.97973,
      orbitalPeriodDays: 224.701,
    },
    ring: null,
    texturePath: '/textures/venus.jpg',
    baseColor: [0.86, 0.72, 0.48],
    atmosphereColor: [0.96, 0.82, 0.55],
    atmosphereScaleHeightKm: 15.9,
    equatorialZonalWindMPerS: 100.0,
  },
  {
    name: 'Earth',
    frenchName: 'Terre',
    bodyClass: 'TerrestrialPlanet',
    equatorialRadiusKm: 6_378.137,
    flattening: 0.0033528107,
    geometricAlbedo: 0.434,
    rotation: iau(0.0, -0.641, 90.0, -0.557, 190.147, 360.9856235),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 1.0,
      eccentricity: 0.01671,
      inclinationDeg: 0.00005,
      longitudeAscendingNodeDeg: -11.26064,
      longitudePerihelionDeg: 102.94719,
      meanLongitudeDeg: 100.46435,
      orbitalPeriodDays: 365.256363,
    },
    ring: null,
    texturePath: '/textures/earth.png',
    baseColor: [0.24, 0.36, 0.52],
    atmosphereColor: [0.42, 0.64, 1.0],
    atmosphereScaleHeightKm: 8.5,
    equatorialZonalWindMPerS: 10.0,
  },
  {
    name: 'Mars',
    frenchName: 'Mars',
    bodyClass: 'TerrestrialPlanet',
    equatorialRadiusKm: 3_396.19,
    flattening: 0.005886,
    geometricAlbedo: 0.17,
    rotation: iau(317.269, -0.1, 54.432, -0.0061, 176.049, 350.891982443297),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 1.523662,
      eccentricity: 0.093412,
      inclinationDeg: 1.85061,
      longitudeAscendingNodeDeg: 49.57854,
      longitudePerihelionDeg: 336.04084,
      meanLongitudeDeg: 355.45332,
      orbitalPeriodDays: 686.98,
    },
    ring: null,
    texturePath: '/textures/mars.jpg',
    baseColor: [0.62, 0.35, 0.22],
    atmosphereColor: [0.72, 0.52, 0.36],
    atmosphereScaleHeightKm: 11.1,
    equatorialZonalWindMPerS: 10.0,
  },
  {
    name: 'Jupiter',
    frenchName: 'Jupiter',
    bodyClass: 'GasGiant',
    equatorialRadiusKm: 71_492.0,
    flattening: 0.06487,
    geometricAlbedo: 0.538,
    rotation: iau(268.056595, -0.006499, 64.495303, 0.002413, 284.95, 870.536),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 5.203363,
      eccentricity: 0.048393,
      inclinationDeg: 1.3053,
      longitudeAscendingNodeDeg: 100.55615,
      longitudePerihelionDeg: 14.75385,
      meanLongitudeDeg: 34.40438,
      orbitalPeriodDays: 4332.589,
    },
    ring: {
      innerRadiusKm: 122_500.0,
      outerRadiusKm: 129_000.0,
      normalOpticalDepth: 0.04,
    },
    texturePath: '/textures/jupiter.jpg',
    baseColor: [0.78, 0.68, 0.56],
    atmosphereColor: [0.82, 0.72, 0.58],
    atmosphereScaleHeightKm: 27.0,
    equatorialZonalWindMPerS: 100.0,
  },
  {
    name: 'Saturn',
    frenchName: 'Saturne',
    bodyClass: 'GasGiant',
    equatorialRadiusKm: 60_268.0,
    flattening: 0.09796,
    geometricAlbedo: 0.499,
    rotation: iau(40.589, -0.036, 83.537, -0.004, 38.9, 810.7939024),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 9.53707,
      eccentricity: 0.054151,
      inclinationDeg: 2.48446,
      longitudeAscendingNodeDeg: 113.71504,
      longitudePerihelionDeg: 92.43194,
      meanLongitudeDeg: 49.94432,
      orbitalPeriodDays: 10759.22,
    },
    ring: {
      innerRadiusKm: 74_658.0,
      outerRadiusKm: 136_775.0,
      normalOpticalDepth: 0.72,
    },
    texturePath: '/textures/saturn.jpg',
    baseColor: [0.82, 0.74, 0.56],
    atmosphereColor: [0.86, 0.78, 0.6],
    atmosphereScaleHeightKm: 59.5,
    equatorialZonalWindMPerS: 400.0,
  },
  {
    name: 'Uranus',
    frenchName: 'Uranus',
    bodyClass: 'IceGiant',
    equatorialRadiusKm: 25_559.0,
    flattening: 0.02293,
    geometricAlbedo: 0.488,
    rotation: iau(257.311, 0.0, -15.175, 0.0, 203.81, -501.1600928),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 19.191264,
      eccentricity: 0.047168,
      inclinationDeg: 0.76986,
      longitudeAscendingNodeDeg: 74.22988,
      longitudePerihelionDeg: 170.96424,
      meanLongitudeDeg: 313.23218,
      orbitalPeriodDays: 30685.4,
    },
    ring: {
      innerRadiusKm: 41_837.0,
      outerRadiusKm: 51_149.0,
      normalOpticalDepth: 0.3,
    },
    texturePath: '/textures/uranus.jpg',
    baseColor: [0.52, 0.76, 0.8],
    atmosphereColor: [0.46, 0.74, 0.86],
    atmosphereScaleHeightKm: 27.7,
    equatorialZonalWindMPerS: 200.0,
  },
  {
    name: 'Neptune',
    frenchName: 'Neptune',
    bodyClass: 'IceGiant',
    equatorialRadiusKm: 24_764.0,
    flattening: 0.01708,
    geometricAlbedo: 0.442,
    rotation: iau(299.36, 0.0, 43.46, 0.0, 253.18, 536.3128492),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 30.068963,
      eccentricity: 0.008586,
      inclinationDeg: 1.76917,
      longitudeAscendingNodeDeg: 131.72169,
      longitudePerihelionDeg: 44.97135,
      meanLongitudeDeg: 304.88003,
      orbitalPeriodDays: 60190.0,
    },
    ring: {
      innerRadiusKm: 41_900.0,
      outerRadiusKm: 62_933.0,
      normalOpticalDepth: 0.08,
    },
    texturePath: '/textures/neptune.jpg',
    baseColor: [0.3, 0.44, 0.78],
    atmosphereColor: [0.28, 0.46, 0.88],
    atmosphereScaleHeightKm: 19.7,
    equatorialZonalWindMPerS: 400.0,
  },
  {
    name: 'Moon',
    frenchName: 'Lune',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 1_737.4,
    flattening: 0.0012,
    geometricAlbedo: 0.136,
    rotation: iau(269.9949, 0.0031, 66.5392, 0.013, 38.3213, 13.17635815),
    orbit: {
      kind: 'Satellite',
      parent: 'Earth',
      semiMajorAxisKm: 384_400.0,
      eccentricity: 0.0549,
      inclinationDeg: 5.145,
      referencePlane: 'Ecliptic',
      argumentOfPeriapsisDeg: 318.15,
      longitudeAscendingNodeDeg: 125.08,
      meanAnomalyAtJ2000Deg: 135.27,
      siderealPeriodDays: 27.321582,
      epochPhaseConstrained: true,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.64, 0.62, 0.59],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Io',
    frenchName: 'Io',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 1_821.6,
    flattening: 0.0,
    geometricAlbedo: 0.63,
    rotation: iau(268.05, -0.009, 64.5, 0.003, 200.39, 203.4889538),
    orbit: {
      kind: 'Satellite',
      parent: 'Jupiter',
      semiMajorAxisKm: 421_800.0,
      eccentricity: 0.0041,
      inclinationDeg: 0.036,
      referencePlane: 'ParentEquator',
      argumentOfPeriapsisDeg: 0.0,
      longitudeAscendingNodeDeg: 0.0,
      meanAnomalyAtJ2000Deg: 20.0,
      siderealPeriodDays: 1.769137786,
      epochPhaseConstrained: false,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.85, 0.74, 0.38],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Europa',
    frenchName: 'Europe',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 1_560.8,
    flattening: 0.0,
    geometricAlbedo: 0.67,
    rotation: iau(268.08, -0.009, 64.51, 0.003, 36.022, 101.3747235),
    orbit: {
      kind: 'Satellite',
      parent: 'Jupiter',
      semiMajorAxisKm: 671_100.0,
      eccentricity: 0.0094,
      inclinationDeg: 0.466,
      referencePlane: 'ParentEquator',
      argumentOfPeriapsisDeg: 0.0,
      longitudeAscendingNodeDeg: 0.0,
      meanAnomalyAtJ2000Deg: 115.0,
      siderealPeriodDays: 3.551181041,
      epochPhaseConstrained: false,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.78, 0.74, 0.68],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Ganymede',
    frenchName: 'Ganymède',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 2_634.1,
    flattening: 0.0,
    geometricAlbedo: 0.43,
    rotation: iau(268.2, -0.009, 64.57, 0.003, 44.064, 50.3176081),
    orbit: {
      kind: 'Satellite',
      parent: 'Jupiter',
      semiMajorAxisKm: 1_070_400.0,
      eccentricity: 0.0013,
      inclinationDeg: 0.177,
      referencePlane: 'ParentEquator',
      argumentOfPeriapsisDeg: 0.0,
      longitudeAscendingNodeDeg: 0.0,
      meanAnomalyAtJ2000Deg: 210.0,
      siderealPeriodDays: 7.15455296,
      epochPhaseConstrained: false,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.58, 0.54, 0.49],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Callisto',
    frenchName: 'Callisto',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 2_410.3,
    flattening: 0.0,
    geometricAlbedo: 0.22,
    rotation: iau(268.72, -0.009, 64.83, 0.003, 259.51, 21.5710715),
    orbit: {
      kind: 'Satellite',
      parent: 'Jupiter',
      semiMajorAxisKm: 1_882_700.0,
      eccentricity: 0.0074,
      inclinationDeg: 0.192,
      referencePlane: 'ParentEquator',
      argumentOfPeriapsisDeg: 0.0,
      longitudeAscendingNodeDeg: 0.0,
      meanAnomalyAtJ2000Deg: 300.0,
      siderealPeriodDays: 16.6890184,
      epochPhaseConstrained: false,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.42, 0.39, 0.35],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Titan',
    frenchName: 'Titan',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 2_574.7,
    flattening: 0.0,
    geometricAlbedo: 0.22,
    rotation: iau(39.4827, 0.0, 83.4279, 0.0, 186.5855, 22.5769768),
    orbit: {
      kind: 'Satellite',
      parent: 'Saturn',
      semiMajorAxisKm: 1_221_870.0,
      eccentricity: 0.0288,
      inclinationDeg: 0.348,
      referencePlane: 'ParentEquator',
      argumentOfPeriapsisDeg: 0.0,
      longitudeAscendingNodeDeg: 0.0,
      meanAnomalyAtJ2000Deg: 45.0,
      siderealPeriodDays: 15.945,
      epochPhaseConstrained: false,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.76, 0.56, 0.3],
    atmosphereColor: [0.88, 0.68, 0.34],
    atmosphereScaleHeightKm: 21.0,
    equatorialZonalWindMPerS: 60.0,
  },
  {
    name: 'Triton',
    frenchName: 'Triton',
    bodyClass: 'Satellite',
    equatorialRadiusKm: 1_353.4,
    flattening: 0.0,
    geometricAlbedo: 0.76,
    rotation: iau(299.36, 0.0, 41.17, 0.0, 296.53, -61.2572637),
    orbit: {
      kind: 'Satellite',
      parent: 'Neptune',
      semiMajorAxisKm: 354_759.0,
      eccentricity: 0.000016,
      inclinationDeg: 156.885,
      referencePlane: 'ParentEquator',
      argumentOfPeriapsisDeg: 0.0,
      longitudeAscendingNodeDeg: 0.0,
      meanAnomalyAtJ2000Deg: 80.0,
      siderealPeriodDays: -5.876854,
      epochPhaseConstrained: false,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.76, 0.72, 0.68],
    atmosphereColor: [0.7, 0.76, 0.82],
    atmosphereScaleHeightKm: 8.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Ceres',
    frenchName: 'Cérès',
    bodyClass: 'MinorPlanet',
    equatorialRadiusKm: 482.1,
    flattening: 0.0742,
    geometricAlbedo: 0.09,
    rotation: iau(291.418, 0.0, 66.764, 0.0, 170.65, 952.1532),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 2.7675,
      eccentricity: 0.0758,
      inclinationDeg: 10.59,
      longitudeAscendingNodeDeg: 80.3,
      longitudePerihelionDeg: 73.6,
      meanLongitudeDeg: 95.99,
      orbitalPeriodDays: 1680.0,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.46, 0.44, 0.41],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Vesta',
    frenchName: 'Vesta',
    bodyClass: 'MinorPlanet',
    equatorialRadiusKm: 285.0,
    flattening: 0.2,
    geometricAlbedo: 0.423,
    rotation: iau(309.031, 0.0, 42.235, 0.0, 285.39, 1617.3329428),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 2.3618,
      eccentricity: 0.0887,
      inclinationDeg: 7.14,
      longitudeAscendingNodeDeg: 103.85,
      longitudePerihelionDeg: 150.73,
      meanLongitudeDeg: 151.2,
      orbitalPeriodDays: 1325.8,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.58, 0.54, 0.48],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
  {
    name: 'Pallas',
    frenchName: 'Pallas',
    bodyClass: 'MinorPlanet',
    equatorialRadiusKm: 275.0,
    flattening: 0.18,
    geometricAlbedo: 0.155,
    rotation: iau(33.0, 0.0, -3.0, 0.0, 38.0, 1105.8036),
    orbit: {
      kind: 'Heliocentric',
      semiMajorAxisAu: 2.773,
      eccentricity: 0.231,
      inclinationDeg: 34.84,
      longitudeAscendingNodeDeg: 173.1,
      longitudePerihelionDeg: 310.17,
      meanLongitudeDeg: 33.22,
      orbitalPeriodDays: 1686.0,
    },
    ring: null,
    texturePath: null,
    baseColor: [0.48, 0.47, 0.45],
    atmosphereColor: [0, 0, 0],
    atmosphereScaleHeightKm: 0.0,
    equatorialZonalWindMPerS: 0.0,
  },
];

export function solveEccentricAnomaly(meanAnomalyRad: number, eccentricity: number): number {
  const meanAnomaly = remEuclid(meanAnomalyRad, 2 * Math.PI);
  let eccentricAnomaly = eccentricity < 0.8 ? meanAnomaly : Math.PI;

  for (let i = 0; i < 32; i++) {
    const numerator = eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly;
    const denominator = 1.0 - eccentricity * Math.cos(eccentricAnomaly);
    if (Math.abs(denominator) < 1e-15) break;
    const delta = numerator / denominator;
    eccentricAnomaly -= delta;
    if (Math.abs(delta) < 1e-14) break;
  }

  return eccentricAnomaly;
}

export function orbitalPlanePosition(
  semiMajorAxis: number,
  eccentricity: number,
  inclinationRad: number,
  ascendingNodeRad: number,
  argumentOfPeriapsisRad: number,
  meanAnomalyRad: number,
): [number, number, number] {
  const eccentricAnomaly = solveEccentricAnomaly(meanAnomalyRad, eccentricity);
  const cosE = Math.cos(eccentricAnomaly);
  const sinE = Math.sin(eccentricAnomaly);

  const radius = semiMajorAxis * (1.0 - eccentricity * cosE);
  const trueAnomaly = Math.atan2(
    Math.sqrt(Math.max(0, 1.0 - eccentricity * eccentricity)) * sinE,
    cosE - eccentricity,
  );

  const argument = argumentOfPeriapsisRad + trueAnomaly;
  const cosArg = Math.cos(argument);
  const sinArg = Math.sin(argument);
  const cosNode = Math.cos(ascendingNodeRad);
  const sinNode = Math.sin(ascendingNodeRad);
  const cosInc = Math.cos(inclinationRad);
  const sinInc = Math.sin(inclinationRad);

  return [
    radius * (cosNode * cosArg - sinNode * sinArg * cosInc),
    radius * (sinNode * cosArg + cosNode * sinArg * cosInc),
    radius * (sinArg * sinInc),
  ];
}

export function heliocentricPositionAu(
  orbit: HeliocentricOrbit,
  julianDay: number,
): [number, number, number] {
  const daysSinceEpoch = julianDay - J2000_EPOCH_JD;
  const meanAnomalyDeg =
    orbit.meanLongitudeDeg -
    orbit.longitudePerihelionDeg +
    (360.0 * daysSinceEpoch) / orbit.orbitalPeriodDays;
  const argPeriDeg = orbit.longitudePerihelionDeg - orbit.longitudeAscendingNodeDeg;

  return orbitalPlanePosition(
    orbit.semiMajorAxisAu,
    orbit.eccentricity,
    degToRad(orbit.inclinationDeg),
    degToRad(orbit.longitudeAscendingNodeDeg),
    degToRad(argPeriDeg),
    degToRad(meanAnomalyDeg),
  );
}

export function poleDirectionEcliptic(poleRaDeg: number, poleDecDeg: number): [number, number, number] {
  const ra = degToRad(poleRaDeg);
  const dec = degToRad(poleDecDeg);
  const xEq = Math.cos(dec) * Math.cos(ra);
  const yEq = Math.cos(dec) * Math.sin(ra);
  const zEq = Math.sin(dec);

  const eps = degToRad(J2000_MEAN_OBLIQUITY_DEG);
  const cosEps = Math.cos(eps);
  const sinEps = Math.sin(eps);

  const xEcl = xEq;
  const yEcl = yEq * cosEps + zEq * sinEps;
  const zEcl = -yEq * sinEps + zEq * cosEps;
  const len = Math.hypot(xEcl, yEcl, zEcl) || 1;
  return [xEcl / len, yEcl / len, zEcl / len];
}

function cross(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize3(v: [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/**
 * Computes heliocentric ecliptic positions (in AU) for all solar system bodies at Julian Day.
 */
export function computeCataloguePositionsAu(julianDay: number): Map<string, [number, number, number]> {
  const positions = new Map<string, [number, number, number]>();
  const bodyByName = new Map<string, SolarSystemBody>();
  for (const body of SOLAR_SYSTEM_CATALOGUE) {
    bodyByName.set(body.name, body);
  }

  for (const body of SOLAR_SYSTEM_CATALOGUE) {
    if (body.orbit.kind === 'Fixed') {
      positions.set(body.name, [0, 0, 0]);
    } else if (body.orbit.kind === 'Heliocentric') {
      positions.set(body.name, heliocentricPositionAu(body.orbit, julianDay));
    }
  }

  for (const body of SOLAR_SYSTEM_CATALOGUE) {
    if (body.orbit.kind !== 'Satellite') continue;
    const sat = body.orbit;
    const parentPos = positions.get(sat.parent) ?? [0, 0, 0];
    const parentBody = bodyByName.get(sat.parent);
    const daysSinceEpoch = julianDay - J2000_EPOCH_JD;
    const meanAnomalyDeg =
      sat.meanAnomalyAtJ2000Deg + (360.0 * daysSinceEpoch) / sat.siderealPeriodDays;

    const localKm = orbitalPlanePosition(
      sat.semiMajorAxisKm,
      sat.eccentricity,
      degToRad(sat.inclinationDeg),
      degToRad(sat.longitudeAscendingNodeDeg),
      degToRad(sat.argumentOfPeriapsisDeg),
      degToRad(meanAnomalyDeg),
    );
    const localAu: [number, number, number] = [
      localKm[0] / ASTRONOMICAL_UNIT_KM,
      localKm[1] / ASTRONOMICAL_UNIT_KM,
      localKm[2] / ASTRONOMICAL_UNIT_KM,
    ];

    let offsetAu = localAu;
    if (sat.referencePlane === 'ParentEquator' && parentBody) {
      const ori = evaluateBodyOrientation(parentBody.rotation, julianDay);
      const pole = poleDirectionEcliptic(ori.poleRaDeg, ori.poleDecDeg);
      const ref: [number, number, number] = Math.abs(pole[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      const u = normalize3(cross(ref, pole));
      const v = normalize3(cross(pole, u));
      offsetAu = [
        u[0] * localAu[0] + v[0] * localAu[1] + pole[0] * localAu[2],
        u[1] * localAu[0] + v[1] * localAu[1] + pole[1] * localAu[2],
        u[2] * localAu[0] + v[2] * localAu[1] + pole[2] * localAu[2],
      ];
    }

    positions.set(body.name, [
      parentPos[0] + offsetAu[0],
      parentPos[1] + offsetAu[1],
      parentPos[2] + offsetAu[2],
    ]);
  }

  return positions;
}

/**
 * Samples a closed heliocentric orbit polyline (ecliptic coordinates in AU) for 3D guide rendering.
 */
export function sampleHeliocentricOrbitAu(
  orbit: HeliocentricOrbit,
  segments = 128,
): Array<[number, number, number]> {
  const argPeri = degToRad(orbit.longitudePerihelionDeg - orbit.longitudeAscendingNodeDeg);
  const inc = degToRad(orbit.inclinationDeg);
  const node = degToRad(orbit.longitudeAscendingNodeDeg);
  const points: Array<[number, number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const meanAnomaly = (i / segments) * 2 * Math.PI;
    points.push(
      orbitalPlanePosition(
        orbit.semiMajorAxisAu,
        orbit.eccentricity,
        inc,
        node,
        argPeri,
        meanAnomaly,
      ),
    );
  }
  return points;
}
