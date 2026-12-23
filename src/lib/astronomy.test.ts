import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAirmass,
  computeTrueAtmosphericRefractionRad,
  DEFAULT_ATMOSPHERE,
  DEFAULT_SITE,
  DEFAULT_SITE_LIMITS,
  degToRad,
  eclipticVectorToEquatorial,
  equatorialToHorizontal,
  J2000_EPOCH_JD,
  J2000_MEAN_OBLIQUITY_DEG,
  parseNgc2000Catalog,
  projectHorizontalToUnitDisk,
  radToDeg,
  scheduleObservationQueue,
} from './geo';
import {
  computeCataloguePositionsAu,
  SOLAR_SYSTEM_CATALOGUE,
  solveEccentricAnomaly,
} from './bodies';
import {
  angularDiameterDistanceMpc,
  decelerationParameter,
  distanceModulus,
  hubbleAtRedshift,
  jerkParameter,
  linearGrowthFactor,
  luminosityDistanceMpc,
  PLANCK_2018_PARAMS,
  spatialGeometry,
  UNIVERSE_MODELS,
  universeAgeGyr,
} from './cosmology';
import {
  analyzeFrame,
  createInitialObservatoryFrames,
  DEFAULT_CALIBRATION,
  DEFAULT_DETECTION_PARAMS,
  DEFAULT_QC_THRESHOLDS,
  stackFrames2d,
} from './exploitation';

test('geo: zenith altitude and airmass match reference values', () => {
  const zenith = equatorialToHorizontal(0, degToRad(48.8566), degToRad(48.8566));
  assert.ok(Math.abs(zenith.altitudeRad - Math.PI / 2) < 1e-7);
  assert.ok(Math.abs(computeAirmass(Math.PI / 2) - 1.0) < 1e-9);
  assert.ok(Math.abs(computeAirmass(Math.PI / 6) - 2.0) < 0.05);
});

test('skymap: azimuthal projection places zenith at center, north up, east left', () => {
  const [zx, zy] = projectHorizontalToUnitDisk(1.23, Math.PI / 2);
  assert.ok(Math.abs(zx) < 1e-12 && Math.abs(zy) < 1e-12);

  const [nx, ny] = projectHorizontalToUnitDisk(0, 0);
  assert.ok(Math.abs(nx) < 1e-12 && Math.abs(ny - 1.0) < 1e-12);

  const [ex, ey] = projectHorizontalToUnitDisk(Math.PI / 2, 0);
  assert.ok(Math.abs(ex + 1.0) < 1e-12 && Math.abs(ey) < 1e-12);

  const pole = eclipticVectorToEquatorial(0, 0, 1);
  assert.ok(Math.abs(pole.decDeg - (90 - J2000_MEAN_OBLIQUITY_DEG)) < 1e-9);
});

test('pointing: Bennett atmospheric refraction is ~0 at zenith and ~58 arcsec at 45 deg', () => {
  const refrZenith = radToDeg(computeTrueAtmosphericRefractionRad(Math.PI / 2, DEFAULT_ATMOSPHERE)) * 3600;
  assert.ok(refrZenith < 0.1);

  const refr45 = radToDeg(computeTrueAtmosphericRefractionRad(Math.PI / 4, DEFAULT_ATMOSPHERE)) * 3600;
  assert.ok(Math.abs(refr45 - 58.0) < 5.0);
});

test('bodies: Kepler solver and solar system ephemeris produce valid AU positions', () => {
  const e = 0.20563;
  const M = 1.234;
  const E = solveEccentricAnomaly(M, e);
  assert.ok(Math.abs(E - e * Math.sin(E) - M) < 1e-12);

  const positions = computeCataloguePositionsAu(J2000_EPOCH_JD);
  assert.equal(positions.size, SOLAR_SYSTEM_CATALOGUE.length);
  const earth = positions.get('Earth')!;
  const earthR = Math.hypot(earth[0], earth[1], earth[2]);
  assert.ok(Math.abs(earthR - 1.0) < 0.03);
});

test('cosmology: FLRW observables match Rust reference unit tests', () => {
  assert.equal(spatialGeometry(PLANCK_2018_PARAMS), 'Flat');
  const flat70 = { h0KmSMpc: 70.0, omegaMatter: 0.3, omegaRadiation: 0.0, omegaLambda: 0.7 };
  assert.ok(Math.abs(hubbleAtRedshift(flat70, 0) - 70.0) < 1e-12);
  assert.ok(Math.abs(hubbleAtRedshift(flat70, 1.0) - 123.2477) < 1e-3);

  const age = universeAgeGyr(PLANCK_2018_PARAMS)!;
  assert.ok(Math.abs(age - 13.8) < 0.2);
  assert.ok(luminosityDistanceMpc(PLANCK_2018_PARAMS, 1.0) > 6000);
  assert.ok(angularDiameterDistanceMpc(PLANCK_2018_PARAMS, 1.0) > 1000);
  assert.ok((distanceModulus(PLANCK_2018_PARAMS, 1.0) ?? 0) > 40);

  const deSitter = UNIVERSE_MODELS.find((m) => m.id === 'DeSitter')!.parameters;
  assert.ok(Math.abs(decelerationParameter(deSitter, 0) + 1.0) < 1e-12);
  assert.ok(Math.abs(jerkParameter(deSitter, 0) - 1.0) < 1e-12);

  assert.ok(Math.abs(linearGrowthFactor(PLANCK_2018_PARAMS, 1.0) - 1.0) < 1e-12);
  assert.ok(linearGrowthFactor(PLANCK_2018_PARAMS, 0.5) < 1.0);
});

test('exploitation: frame calibration, star detection, QC and stacking improve SNR', () => {
  const frames = createInitialObservatoryFrames();
  const analysis = analyzeFrame(
    frames[0].rawPixels,
    frames[0].width,
    frames[0].height,
    DEFAULT_CALIBRATION,
    DEFAULT_DETECTION_PARAMS,
    DEFAULT_QC_THRESHOLDS,
  );
  assert.ok(analysis.stars.length >= 10);
  assert.equal(analysis.quality.isAccepted, true);
  assert.equal(analysis.quality.qualityFlag, 'Nominal');

  const m31Frames = frames.slice(0, 3).map((f) => f.rawPixels);
  const stacked = stackFrames2d(m31Frames, frames[0].width, frames[0].height, 'sigma_clip');
  assert.equal(stacked.frameCount, 3);
  assert.ok(stacked.snrImprovementFactor > 1.3);
});

test('ngc2000 parser & scheduler: parses real fixed-width lines and ranks observable targets', () => {
  const sample = [
    ' 7802  Gx  0 01.1  +06 13 r  Psc        14. p vF, S, R, psbM                                    ',
    'I5370  Gx  0 00.1  +32 45 m  And   0.7  15. p pB, S, R, stell N                                 ',
  ].join('\n');
  const parsed = parseNgc2000Catalog(sample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].id, 'NGC 7802');
  assert.equal(parsed[1].id, 'IC 5370');
  assert.equal(parsed[1].constellation, 'And');

  const plan = scheduleObservationQueue(
    [
      { id: 'm31', name: 'M31', raDeg: 10.6847, decDeg: 41.2687, priority: 5 },
      { id: 'm45', name: 'M45', raDeg: 56.75, decDeg: 24.1167, priority: 3 },
    ],
    DEFAULT_SITE,
    DEFAULT_SITE_LIMITS,
    2461300.3,
    60,
    2,
  );
  assert.equal(plan.totalTargets, 2);
  assert.ok(plan.queue.length >= 1);
});
