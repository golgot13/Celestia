/**
 * Astrometry, horizontal dome projection, pointing model, atmospheric refraction,
 * merit-based observation scheduler, and NGC 2000.0 fixed-width catalog parser.
 * Ported directly from observatory_core (geo.rs, skymap.rs, pointing.rs, scheduler.rs).
 */

export const J2000_EPOCH_JD = 2451545.0;
export const UNIX_EPOCH_JD = 2440587.5;
export const J2000_MEAN_OBLIQUITY_DEG = 23.439279444444445;

export interface GeographicCoord {
  name: string;
  latitudeDeg: number;
  longitudeDeg: number;
  elevationM: number;
}

export interface SiteLimits {
  minAltitudeDeg: number;
  maxAirmass: number;
}

export interface HorizontalCoordinates {
  azimuthRad: number;
  altitudeRad: number;
}

export interface AtmosphericConditions {
  temperatureC: number;
  pressureHpa: number;
  relativeHumidityPct: number;
  wavelengthNm: number;
}

export interface PointingModelTerms {
  polarElevationErrorArcsec: number; // ME
  polarAzimuthErrorArcsec: number;   // MA
  nonPerpendicularityArcsec: number; // NP
  collimationConeErrorArcsec: number; // CH
  tubeFlexureArcsec: number;         // TF
}

export type SkyObjectClass = 'CampaignTarget' | 'SolarSystemBody' | 'MountPointing';

export interface CampaignTarget {
  id: string;
  name: string;
  raDeg: number;
  decDeg: number;
  priority: number;
  constellation?: string;
  objectType?: string;
  magnitude?: number | null;
}

export interface SkyObjectRequest {
  name: string;
  raDeg: number;
  decDeg: number;
  objectClass: SkyObjectClass;
  priority: number;
}

export interface SkyObjectPlacement {
  name: string;
  objectClass: SkyObjectClass;
  priority: number;
  raDeg: number;
  decDeg: number;
  hourAngleDeg: number;
  altitudeDeg: number;
  azimuthDeg: number;
  airmass: number;
  isAboveHorizon: boolean;
  isObservable: boolean;
  /** Azimuthal-equidistant coordinates on the unit disk: north up (+y), east left (-x). */
  chartX: number;
  chartY: number;
}

export interface SkyChart {
  julianDay: number;
  localSiderealTimeRad: number;
  localSiderealTimeHours: number;
  siteLatitudeDeg: number;
  siteLongitudeDeg: number;
  objects: SkyObjectPlacement[];
  aboveHorizonCount: number;
  observableCount: number;
}

export interface ScheduledObservation {
  rank: number;
  targetId: string;
  targetName: string;
  raDeg: number;
  decDeg: number;
  priority: number;
  altitudeDeg: number;
  azimuthDeg: number;
  airmass: number;
  meritScore: number;
  estimatedDurationS: number;
}

export interface SchedulePlan {
  siteLatitudeDeg: number;
  siteLongitudeDeg: number;
  totalTargets: number;
  observableTargets: number;
  totalEstimatedDurationS: number;
  queue: ScheduledObservation[];
}

export interface NgcCatalogEntry {
  id: string;
  objectType: string;
  raDeg: number;
  decDeg: number;
  constellation: string;
  sizeArcmin: number | null;
  magnitude: number | null;
  description: string;
}

export const DEFAULT_SITE: GeographicCoord = {
  name: 'Observatoire de Haute-Provence',
  latitudeDeg: 43.9308,
  longitudeDeg: 5.7133,
  elevationM: 650,
};

export const DEFAULT_SITE_LIMITS: SiteLimits = {
  minAltitudeDeg: 20.0,
  maxAirmass: 2.5,
};

export const DEFAULT_ATMOSPHERE: AtmosphericConditions = {
  temperatureC: 10.0,
  pressureHpa: 1013.25,
  relativeHumidityPct: 50.0,
  wavelengthNm: 550.0,
};

export const DEFAULT_POINTING_MODEL: PointingModelTerms = {
  polarElevationErrorArcsec: 18.4,
  polarAzimuthErrorArcsec: -12.6,
  nonPerpendicularityArcsec: 6.2,
  collimationConeErrorArcsec: -9.5,
  tubeFlexureArcsec: 14.0,
};

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

export function radToDeg(rad: number): number {
  return (rad * 180.0) / Math.PI;
}

export function remEuclid(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

export function normalizeAngle(angleRad: number): number {
  return remEuclid(angleRad, 2 * Math.PI);
}

export function unixMsToJulianDay(unixMs: number): number {
  return UNIX_EPOCH_JD + unixMs / 86400000.0;
}

export function julianDayToDate(jd: number): Date {
  return new Date((jd - UNIX_EPOCH_JD) * 86400000.0);
}

export function computeLocalSiderealTimeRad(jd: number, longitudeDeg: number): number {
  const d = jd - J2000_EPOCH_JD;
  const gmstHours = 18.697374558 + 24.06570982441908 * d;
  const gmstRad = remEuclid(gmstHours, 24.0) * (Math.PI / 12.0);
  return remEuclid(gmstRad + degToRad(longitudeDeg), 2 * Math.PI);
}

export function equatorialToHorizontal(
  hourAngleRad: number,
  declinationRad: number,
  latitudeRad: number,
): HorizontalCoordinates {
  const sinLat = Math.sin(latitudeRad);
  const cosLat = Math.cos(latitudeRad);
  const sinDec = Math.sin(declinationRad);
  const cosDec = Math.cos(declinationRad);
  const sinHa = Math.sin(hourAngleRad);
  const cosHa = Math.cos(hourAngleRad);

  const sinAlt = Math.max(-1, Math.min(1, sinLat * sinDec + cosLat * cosDec * cosHa));
  const altitudeRad = Math.asin(sinAlt);

  const x = cosHa * sinLat - Math.tan(declinationRad) * cosLat;
  const azimuthRad = normalizeAngle(Math.atan2(sinHa, x) + Math.PI);

  return { azimuthRad, altitudeRad };
}

export function computeAirmass(altitudeRad: number): number {
  if (altitudeRad >= Math.PI / 2 - 1e-12) return 1.0;
  if (altitudeRad <= 0.0) return Number.POSITIVE_INFINITY;
  const sinAlt = Math.sin(altitudeRad);
  if (sinAlt <= 1e-12) return Number.POSITIVE_INFINITY;
  const secZ = 1.0 / sinAlt;
  const delta = secZ - 1.0;
  const airmass =
    secZ - 0.0018167 * delta - 0.002875 * delta * delta - 0.0008083 * delta * delta * delta;
  return Math.max(1.0, airmass);
}

export function projectHorizontalToUnitDisk(
  azimuthRad: number,
  altitudeRad: number,
): [number, number] {
  const radius = Math.max(0.0, Math.min(2.0, 1.0 - altitudeRad / (Math.PI / 2)));
  const x = -radius * Math.sin(azimuthRad);
  const y = radius * Math.cos(azimuthRad);
  return [x, y];
}

export function eclipticVectorToEquatorial(
  xEcl: number,
  yEcl: number,
  zEcl: number,
): { raDeg: number; decDeg: number; range: number } {
  const obliquity = degToRad(J2000_MEAN_OBLIQUITY_DEG);
  const cosEps = Math.cos(obliquity);
  const sinEps = Math.sin(obliquity);

  const xEq = xEcl;
  const yEq = yEcl * cosEps - zEcl * sinEps;
  const zEq = yEcl * sinEps + zEcl * cosEps;

  const range = Math.hypot(xEq, yEq, zEq);
  if (range <= Number.EPSILON) {
    return { raDeg: 0, decDeg: 0, range: 0 };
  }

  const raDeg = radToDeg(remEuclid(Math.atan2(yEq, xEq), 2 * Math.PI));
  const decDeg = radToDeg(Math.asin(Math.max(-1, Math.min(1, zEq / range))));
  return { raDeg, decDeg, range };
}

export function placeSkyObject(
  request: SkyObjectRequest,
  site: GeographicCoord,
  limits: SiteLimits,
  lstRad: number,
): SkyObjectPlacement {
  const raRad = degToRad(request.raDeg);
  const decRad = degToRad(request.decDeg);
  const latRad = degToRad(site.latitudeDeg);

  const hourAngleRad = remEuclid(lstRad - raRad, 2 * Math.PI);
  const hourAngleSigned = hourAngleRad > Math.PI ? hourAngleRad - 2 * Math.PI : hourAngleRad;

  const horizontal = equatorialToHorizontal(hourAngleSigned, decRad, latRad);
  const altitudeDeg = radToDeg(horizontal.altitudeRad);
  const azimuthDeg = radToDeg(horizontal.azimuthRad);
  const airmass = computeAirmass(horizontal.altitudeRad);
  const isAboveHorizon = altitudeDeg > 0.0;
  const isObservable =
    altitudeDeg >= limits.minAltitudeDeg && Number.isFinite(airmass) && airmass <= limits.maxAirmass;

  const [chartX, chartY] = projectHorizontalToUnitDisk(horizontal.azimuthRad, horizontal.altitudeRad);

  return {
    name: request.name,
    objectClass: request.objectClass,
    priority: request.priority,
    raDeg: remEuclid(request.raDeg, 360.0),
    decDeg: request.decDeg,
    hourAngleDeg: radToDeg(hourAngleSigned),
    altitudeDeg,
    azimuthDeg,
    airmass,
    isAboveHorizon,
    isObservable,
    chartX,
    chartY,
  };
}

export function buildSkyChart(
  requests: SkyObjectRequest[],
  site: GeographicCoord,
  limits: SiteLimits,
  julianDay: number,
): SkyChart {
  const lstRad = computeLocalSiderealTimeRad(julianDay, site.longitudeDeg);
  const objects = requests.map((req) => placeSkyObject(req, site, limits, lstRad));
  return {
    julianDay,
    localSiderealTimeRad: lstRad,
    localSiderealTimeHours: (lstRad * 12.0) / Math.PI,
    siteLatitudeDeg: site.latitudeDeg,
    siteLongitudeDeg: site.longitudeDeg,
    objects,
    aboveHorizonCount: objects.filter((o) => o.isAboveHorizon).length,
    observableCount: objects.filter((o) => o.isObservable).length,
  };
}

export function sampleDiurnalTrack(
  raDeg: number,
  decDeg: number,
  site: GeographicCoord,
  julianDay: number,
  windowHours = 12,
  samples = 49,
): Array<{ chartX: number; chartY: number; altitudeDeg: number }> {
  if (samples < 2 || windowHours <= 0) return [];
  const latRad = degToRad(site.latitudeDeg);
  const decRad = degToRad(decDeg);
  const raRad = degToRad(raDeg);
  const track: Array<{ chartX: number; chartY: number; altitudeDeg: number }> = [];

  for (let i = 0; i < samples; i++) {
    const fraction = i / (samples - 1);
    const offsetHours = -windowHours / 2 + fraction * windowHours;
    const jd = julianDay + offsetHours / 24.0;
    const lstRad = computeLocalSiderealTimeRad(jd, site.longitudeDeg);
    const haRad = remEuclid(lstRad - raRad, 2 * Math.PI);
    const haSigned = haRad > Math.PI ? haRad - 2 * Math.PI : haRad;
    const horizontal = equatorialToHorizontal(haSigned, decRad, latRad);
    const [chartX, chartY] = projectHorizontalToUnitDisk(
      horizontal.azimuthRad,
      horizontal.altitudeRad,
    );
    track.push({ chartX, chartY, altitudeDeg: radToDeg(horizontal.altitudeRad) });
  }
  return track;
}

export function computeTrueAtmosphericRefractionRad(
  apparentAltitudeRad: number,
  conditions: AtmosphericConditions,
): number {
  const altDeg = radToDeg(apparentAltitudeRad);
  if (altDeg <= -0.5) return 0.0;

  const rStdArcmin = 1.0 / Math.tan(degToRad(altDeg + 7.31 / (altDeg + 4.4)));
  const pFactor = conditions.pressureHpa / 1010.0;
  const tFactor = 283.0 / (273.15 + conditions.temperatureC);
  const lambdaUm = conditions.wavelengthNm * 1e-3;
  const colorFactor = 0.965 + 0.0164 / (lambdaUm * lambdaUm);

  const refractionArcmin = rStdArcmin * pFactor * tFactor * colorFactor;
  return degToRad(refractionArcmin / 60.0);
}

export function applyPointingCorrection(
  catalogRaRad: number,
  catalogDecRad: number,
  lstRad: number,
  latRad: number,
  model: PointingModelTerms,
  conditions: AtmosphericConditions,
): {
  correctedHaRad: number;
  correctedDecRad: number;
  refractionArcsec: number;
  deltaHaArcsec: number;
  deltaDecArcsec: number;
} {
  const ha = remEuclid(lstRad - catalogRaRad, 2 * Math.PI);
  const haSigned = ha > Math.PI ? ha - 2 * Math.PI : ha;
  const dec = catalogDecRad;

  const arcsecToRad = Math.PI / (180.0 * 3600.0);
  const radToArcsec = (180.0 * 3600.0) / Math.PI;
  const me = model.polarElevationErrorArcsec * arcsecToRad;
  const ma = model.polarAzimuthErrorArcsec * arcsecToRad;
  const np = model.nonPerpendicularityArcsec * arcsecToRad;
  const ch = model.collimationConeErrorArcsec * arcsecToRad;
  const tf = model.tubeFlexureArcsec * arcsecToRad;

  const sinHa = Math.sin(haSigned);
  const cosHa = Math.cos(haSigned);
  const sinDec = Math.sin(dec);
  const cosDec = Math.cos(dec);
  const tanDec = Math.tan(dec);
  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const safeCosDec = Math.max(1e-6, cosDec);

  const deltaHa =
    -me * sinHa * tanDec -
    ma * cosHa * tanDec +
    np * tanDec +
    ch / safeCosDec -
    (tf * (cosLat * sinHa)) / safeCosDec;

  const deltaDec =
    -me * cosHa + ma * sinHa - tf * (sinLat * cosDec - cosLat * sinDec * cosHa);

  const sinAlt = Math.max(-1, Math.min(1, sinLat * sinDec + cosLat * cosDec * cosHa));
  const alt = Math.asin(sinAlt);
  const refr = computeTrueAtmosphericRefractionRad(alt, conditions);

  const cosAlt = Math.max(1e-6, Math.cos(alt));
  const sinQ = Math.max(-1, Math.min(1, (cosLat * sinHa) / cosAlt));
  const cosQ = Math.max(-1, Math.min(1, (sinLat - sinAlt * sinDec) / (cosAlt * safeCosDec)));

  const refrHa = (refr * sinQ) / safeCosDec;
  const refrDec = refr * cosQ;

  const correctedHaRad = remEuclid(haSigned + deltaHa - refrHa, 2 * Math.PI);
  const correctedDecRad = dec + deltaDec + refrDec;

  return {
    correctedHaRad,
    correctedDecRad,
    refractionArcsec: refr * radToArcsec,
    deltaHaArcsec: (deltaHa - refrHa) * radToArcsec,
    deltaDecArcsec: (deltaDec + refrDec) * radToArcsec,
  };
}

export function scheduleObservationQueue(
  targets: CampaignTarget[],
  site: GeographicCoord,
  limits: SiteLimits,
  julianDay: number,
  exposurePerTargetS: number,
  repeats: number,
): SchedulePlan {
  const lstRad = computeLocalSiderealTimeRad(julianDay, site.longitudeDeg);
  const durationPerTarget = exposurePerTargetS * repeats;

  const evaluated = targets.map((target) => {
    const placement = placeSkyObject(
      {
        name: target.name,
        raDeg: target.raDeg,
        decDeg: target.decDeg,
        objectClass: 'CampaignTarget',
        priority: target.priority,
      },
      site,
      limits,
      lstRad,
    );

    const airmassWeight =
      Number.isFinite(placement.airmass) && placement.airmass >= 1.0
        ? 1.0 / placement.airmass
        : 0.0;
    const meritScore = placement.isObservable ? target.priority * airmassWeight * 100.0 : 0.0;

    return { target, placement, meritScore };
  });

  evaluated.sort((a, b) => b.meritScore - a.meritScore);

  const queue: ScheduledObservation[] = [];
  let rank = 1;
  let totalDuration = 0;

  for (const item of evaluated) {
    if (item.placement.isObservable) {
      queue.push({
        rank,
        targetId: item.target.id,
        targetName: item.target.name,
        raDeg: item.target.raDeg,
        decDeg: item.target.decDeg,
        priority: item.target.priority,
        altitudeDeg: item.placement.altitudeDeg,
        azimuthDeg: item.placement.azimuthDeg,
        airmass: item.placement.airmass,
        meritScore: item.meritScore,
        estimatedDurationS: durationPerTarget,
      });
      totalDuration += durationPerTarget;
      rank += 1;
    }
  }

  return {
    siteLatitudeDeg: site.latitudeDeg,
    siteLongitudeDeg: site.longitudeDeg,
    totalTargets: targets.length,
    observableTargets: queue.length,
    totalEstimatedDurationS: totalDuration,
    queue,
  };
}

export function formatRaHms(raDeg: number): string {
  const totalSeconds = (remEuclid(raDeg, 360) / 15.0) * 3600.0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${seconds
    .toFixed(1)
    .padStart(4, '0')}s`;
}

export function formatDecDms(decDeg: number): string {
  const sign = decDeg < 0 ? '-' : '+';
  const abs = Math.abs(decDeg);
  const deg = Math.floor(abs);
  const remMin = (abs - deg) * 60;
  const min = Math.floor(remMin);
  const sec = (remMin - min) * 60;
  return `${sign}${String(deg).padStart(2, '0')}° ${String(min).padStart(2, '0')}' ${sec
    .toFixed(0)
    .padStart(2, '0')}"`;
}

export function formatHoursHms(hours: number): string {
  const hNorm = remEuclid(hours, 24);
  const h = Math.floor(hNorm);
  const m = Math.floor((hNorm - h) * 60);
  const s = Math.floor(((hNorm - h) * 60 - m) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Parses CDS VII/118 fixed-width `ngc2000.dat` rows into structured deep-sky objects.
 */
export function parseNgc2000Catalog(rawText: string): NgcCatalogEntry[] {
  const lines = rawText.split(/\r?\n/);
  const entries: NgcCatalogEntry[] = [];

  for (const line of lines) {
    if (line.length < 36) continue;
    const rawId = line.slice(0, 5).trim();
    if (!rawId) continue;
    const id = rawId.startsWith('I') ? `IC ${rawId.slice(1).trim()}` : `NGC ${rawId}`;
    const objectType = line.slice(6, 9).trim() || 'Obj';

    const raHours = Number.parseFloat(line.slice(10, 12).trim());
    const raMinutes = Number.parseFloat(line.slice(13, 17).trim());
    const decSign = line.slice(19, 20) === '-' ? -1 : 1;
    const decDegPart = Number.parseFloat(line.slice(20, 22).trim());
    const decArcminPart = Number.parseFloat(line.slice(23, 25).trim());

    if (
      !Number.isFinite(raHours) ||
      !Number.isFinite(raMinutes) ||
      !Number.isFinite(decDegPart) ||
      !Number.isFinite(decArcminPart)
    ) {
      continue;
    }

    const raDeg = (raHours + raMinutes / 60.0) * 15.0;
    const decDeg = decSign * (decDegPart + decArcminPart / 60.0);
    const constellation = line.slice(29, 32).trim();
    const sizeRaw = Number.parseFloat(line.slice(33, 38).trim());
    const magRaw = Number.parseFloat(line.slice(40, 44).trim());
    const description = line.slice(46).trim();

    entries.push({
      id,
      objectType,
      raDeg,
      decDeg,
      constellation,
      sizeArcmin: Number.isFinite(sizeRaw) ? sizeRaw : null,
      magnitude: Number.isFinite(magRaw) ? magRaw : null,
      description,
    });
  }

  return entries;
}
