import React, { useMemo, useState } from 'react';
import { Camera, Crosshair, Play, Pause, RotateCcw } from 'lucide-react';
import {
  applyPointingCorrection,
  AtmosphericConditions,
  buildSkyChart,
  CampaignTarget,
  degToRad,
  eclipticVectorToEquatorial,
  formatDecDms,
  formatHoursHms,
  formatRaHms,
  GeographicCoord,
  PointingModelTerms,
  radToDeg,
  sampleDiurnalTrack,
  SchedulePlan,
  SiteLimits,
  SkyObjectPlacement,
  SkyObjectRequest,
} from '../lib/geo';
import { computeCataloguePositionsAu, SOLAR_SYSTEM_CATALOGUE } from '../lib/bodies';

interface SkyMapWorkspaceProps {
  site: GeographicCoord;
  limits: SiteLimits;
  targets: CampaignTarget[];
  julianDay: number;
  timeOffsetHours: number;
  onTimeOffsetChange: (hours: number) => void;
  liveClock: boolean;
  onToggleLiveClock: () => void;
  schedulePlan: SchedulePlan;
  selectedTargetName: string;
  onSelectTargetName: (name: string) => void;
  mountTarget: { name: string; raDeg: number; decDeg: number };
  onSlewMount: (target: { name: string; raDeg: number; decDeg: number }) => void;
  onAcquireFrame: (targetName: string, filter: string, exposureS: number) => void;
  pointingModel: PointingModelTerms;
  onPointingModelChange: (m: PointingModelTerms) => void;
  atmosphere: AtmosphericConditions;
  onAtmosphereChange: (a: AtmosphericConditions) => void;
  lastCaptureMessage: string | null;
}

const PLANET_NAMES_FOR_SKY = new Set([
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
]);

export const SkyMapWorkspace: React.FC<SkyMapWorkspaceProps> = ({
  site,
  limits,
  targets,
  julianDay,
  timeOffsetHours,
  onTimeOffsetChange,
  liveClock,
  onToggleLiveClock,
  schedulePlan,
  selectedTargetName,
  onSelectTargetName,
  mountTarget,
  onSlewMount,
  onAcquireFrame,
  pointingModel,
  onPointingModelChange,
  atmosphere,
  onAtmosphereChange,
  lastCaptureMessage,
}) => {
  const [captureFilter, setCaptureFilter] = useState('L');
  const [captureExposure, setCaptureExposure] = useState(60);

  const skyChart = useMemo(() => {
    const positions = computeCataloguePositionsAu(julianDay);
    const earth = positions.get('Earth') ?? [1, 0, 0];

    const requests: SkyObjectRequest[] = targets.map((t) => ({
      name: t.name,
      raDeg: t.raDeg,
      decDeg: t.decDeg,
      objectClass: 'CampaignTarget',
      priority: t.priority,
    }));

    for (const body of SOLAR_SYSTEM_CATALOGUE) {
      if (!PLANET_NAMES_FOR_SKY.has(body.name)) continue;
      const pos = positions.get(body.name);
      if (!pos) continue;
      const geo = eclipticVectorToEquatorial(
        pos[0] - earth[0],
        pos[1] - earth[1],
        pos[2] - earth[2],
      );
      requests.push({
        name: body.frenchName,
        raDeg: geo.raDeg,
        decDeg: geo.decDeg,
        objectClass: 'SolarSystemBody',
        priority: 2,
      });
    }

    requests.push({
      name: '__MOUNT__',
      raDeg: mountTarget.raDeg,
      decDeg: mountTarget.decDeg,
      objectClass: 'MountPointing',
      priority: 5,
    });

    return buildSkyChart(requests, site, limits, julianDay);
  }, [julianDay, targets, site, limits, mountTarget]);

  const selectedPlacement: SkyObjectPlacement | undefined = useMemo(() => {
    return (
      skyChart.objects.find((o) => o.name === selectedTargetName && o.objectClass !== 'MountPointing') ??
      skyChart.objects.find((o) => o.objectClass === 'CampaignTarget') ??
      skyChart.objects[0]
    );
  }, [skyChart, selectedTargetName]);

  const mountPlacement = useMemo(
    () => skyChart.objects.find((o) => o.objectClass === 'MountPointing'),
    [skyChart],
  );

  const diurnalTrack = useMemo(() => {
    if (!selectedPlacement) return [];
    return sampleDiurnalTrack(selectedPlacement.raDeg, selectedPlacement.decDeg, site, julianDay, 16, 65);
  }, [selectedPlacement, site, julianDay]);

  const pointingCorrection = useMemo(() => {
    if (!selectedPlacement) return null;
    return applyPointingCorrection(
      degToRad(selectedPlacement.raDeg),
      degToRad(selectedPlacement.decDeg),
      skyChart.localSiderealTimeRad,
      degToRad(site.latitudeDeg),
      pointingModel,
      atmosphere,
    );
  }, [selectedPlacement, skyChart.localSiderealTimeRad, site.latitudeDeg, pointingModel, atmosphere]);

  // SVG azimuthal dome projection helpers (radius = 210 centered at 250,250)
  const cx = 250;
  const cy = 250;
  const domeR = 210;
  const toSvg = (chartX: number, chartY: number) => ({
    x: cx + chartX * domeR,
    y: cy - chartY * domeR,
  });

  const minAltRadius = domeR * (1 - limits.minAltitudeDeg / 90);

  const trackPathD = useMemo(() => {
    const visiblePts = diurnalTrack.filter((p) => p.altitudeDeg >= -2);
    if (visiblePts.length < 2) return '';
    return visiblePts
      .map((pt, idx) => {
        const s = toSvg(pt.chartX, pt.chartY);
        return `${idx === 0 ? 'M' : 'L'} ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
      })
      .join(' ');
  }, [diurnalTrack]);

  return (
    <div className="h-full overflow-y-auto px-5 py-5 lg:px-6">
      <div className="mx-auto max-w-7xl grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Control & Pointing Column */}
        <div className="lg:col-span-4 space-y-4">
          {/* Sidereal Time & Temporal Scrubber */}
          <section className="border border-slate-800 bg-[#0D121D] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-500">
                  Temps sidéral local
                </div>
                <div className="font-mono text-2xl font-semibold tabular-nums text-slate-100">
                  {formatHoursHms(skyChart.localSiderealTimeHours)}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleLiveClock}
                  aria-label={liveClock ? 'Mettre en pause l’horloge' : 'Reprendre l’horloge'}
                  className="inline-flex items-center gap-1 border border-slate-700 bg-[#07090E] px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500 transition-colors"
                >
                  {liveClock ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {liveClock ? 'Pause' : 'Live'}
                </button>
                <button
                  type="button"
                  onClick={() => onTimeOffsetChange(0)}
                  aria-label="Revenir à l’heure actuelle"
                  className="border border-slate-700 bg-[#07090E] p-1.5 text-slate-300 hover:border-cyan-500 transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                <label htmlFor="sky-time-offset">Décalage horaire</label>
                <span>
                  {timeOffsetHours >= 0 ? '+' : ''}
                  {timeOffsetHours.toFixed(1)} h
                </span>
              </div>
              <input
                id="sky-time-offset"
                type="range"
                min={-12}
                max={12}
                step={0.25}
                value={timeOffsetHours}
                onChange={(e) => onTimeOffsetChange(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </div>

            <div className="text-xs font-mono text-slate-500 tabular-nums">
              {site.name} · {site.latitudeDeg.toFixed(2)}°N, {site.longitudeDeg.toFixed(2)}°E
            </div>
          </section>

          {/* Selected Target Telemetry & TPOINT Mount Correction */}
          {selectedPlacement && pointingCorrection && (
            <section className="border border-slate-800 bg-[#0D121D] p-4 space-y-4">
              <div className="flex items-start justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs uppercase tracking-wider text-slate-500">Cible active</div>
                  <h2 className="text-lg font-semibold text-slate-100">{selectedPlacement.name}</h2>
                  <div className="text-xs font-mono text-slate-400">
                    {selectedPlacement.isObservable
                      ? '● Observable'
                      : selectedPlacement.isAboveHorizon
                        ? '▲ Basse sur horizon'
                        : '✖ Sous l’horizon'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSlewMount({
                      name: selectedPlacement.name,
                      raDeg: selectedPlacement.raDeg,
                      decDeg: selectedPlacement.decDeg,
                    })
                  }
                  className="inline-flex items-center gap-1.5 bg-cyan-600 px-3 py-2 text-xs font-medium text-white hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Pointer la monture
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-slate-500">AD / Déc (J2000)</div>
                  <div className="text-slate-200">{formatRaHms(selectedPlacement.raDeg)}</div>
                  <div className="text-slate-300">{formatDecDms(selectedPlacement.decDeg)}</div>
                </div>
                <div>
                  <div className="text-slate-500">Hauteur / Azimut</div>
                  <div className="text-slate-200">{selectedPlacement.altitudeDeg.toFixed(2)}°</div>
                  <div className="text-slate-300">{selectedPlacement.azimuthDeg.toFixed(2)}°</div>
                </div>
                <div>
                  <div className="text-slate-500">Angle horaire</div>
                  <div className="text-slate-200">
                    {(selectedPlacement.hourAngleDeg / 15).toFixed(2)} h
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Masse d&apos;air</div>
                  <div className="text-slate-200">
                    {Number.isFinite(selectedPlacement.airmass)
                      ? selectedPlacement.airmass.toFixed(3)
                      : '∞'}
                  </div>
                </div>
              </div>

              {/* Pointing Correction Readout */}
              <div className="border-t border-slate-800 pt-3 space-y-2 text-xs font-mono tabular-nums">
                <div className="text-slate-400 font-sans font-medium">
                  Consigne monture (TPOINT + Bennett)
                </div>
                <div className="grid grid-cols-3 gap-2 bg-[#07090E] border border-slate-800/80 p-2.5">
                  <div>
                    <div className="text-[11px] text-slate-500">Réfraction</div>
                    <div className="text-cyan-400">
                      {pointingCorrection.refractionArcsec.toFixed(1)}&quot;
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">ΔAH</div>
                    <div className="text-slate-200">
                      {pointingCorrection.deltaHaArcsec >= 0 ? '+' : ''}
                      {pointingCorrection.deltaHaArcsec.toFixed(1)}&quot;
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">ΔDéc</div>
                    <div className="text-slate-200">
                      {pointingCorrection.deltaDecArcsec >= 0 ? '+' : ''}
                      {pointingCorrection.deltaDecArcsec.toFixed(1)}&quot;
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-400">
                  AH corrigé: {(radToDeg(pointingCorrection.correctedHaRad) / 15).toFixed(3)} h ·
                  Déc corrigée: {radToDeg(pointingCorrection.correctedDecRad).toFixed(4)}°
                </div>
              </div>

              {/* Acquisition Command */}
              <div className="border-t border-slate-800 pt-3 space-y-2.5">
                <div className="text-xs font-medium text-slate-300">Commande d&apos;acquisition</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs space-y-1">
                    <span className="text-slate-500">Filtre</span>
                    <select
                      value={captureFilter}
                      onChange={(e) => setCaptureFilter(e.target.value)}
                      className="w-full border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                    >
                      <option value="L">Luminance (L)</option>
                      <option value="R">Rouge (R)</option>
                      <option value="V">Visuel (V)</option>
                      <option value="B">Bleu (B)</option>
                      <option value="Ha">H-Alpha (656 nm)</option>
                    </select>
                  </label>
                  <label className="text-xs space-y-1">
                    <span className="text-slate-500">Pose (s)</span>
                    <input
                      type="number"
                      min={5}
                      max={600}
                      step={5}
                      value={captureExposure}
                      onChange={(e) => setCaptureExposure(Math.max(5, Number(e.target.value) || 60))}
                      className="w-full border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-100"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => onAcquireFrame(mountTarget.name, captureFilter, captureExposure)}
                  className="w-full inline-flex items-center justify-center gap-2 border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/25 transition-colors"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Acquérir une pose ({mountTarget.name})
                </button>
                {lastCaptureMessage && (
                  <p className="text-xs font-mono text-emerald-400">{lastCaptureMessage}</p>
                )}
              </div>
            </section>
          )}

          {/* Pointing Model & Atmosphere Accordion/Compact Controls */}
          <section className="border border-slate-800 bg-[#0D121D] p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Modèle de pointage &amp; atmosphère
            </h3>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">ME polaire (&quot;)</span>
                <input
                  type="number"
                  step="1"
                  value={pointingModel.polarElevationErrorArcsec}
                  onChange={(e) =>
                    onPointingModelChange({
                      ...pointingModel,
                      polarElevationErrorArcsec: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full border border-slate-700 bg-[#07090E] px-2 py-1 font-mono text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">MA polaire (&quot;)</span>
                <input
                  type="number"
                  step="1"
                  value={pointingModel.polarAzimuthErrorArcsec}
                  onChange={(e) =>
                    onPointingModelChange({
                      ...pointingModel,
                      polarAzimuthErrorArcsec: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full border border-slate-700 bg-[#07090E] px-2 py-1 font-mono text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Température (°C)</span>
                <input
                  type="number"
                  step="1"
                  value={atmosphere.temperatureC}
                  onChange={(e) =>
                    onAtmosphereChange({ ...atmosphere, temperatureC: Number(e.target.value) || 0 })
                  }
                  className="w-full border border-slate-700 bg-[#07090E] px-2 py-1 font-mono text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Pression (hPa)</span>
                <input
                  type="number"
                  step="1"
                  value={atmosphere.pressureHpa}
                  onChange={(e) =>
                    onAtmosphereChange({
                      ...atmosphere,
                      pressureHpa: Number(e.target.value) || 1013.25,
                    })
                  }
                  className="w-full border border-slate-700 bg-[#07090E] px-2 py-1 font-mono text-slate-100"
                />
              </label>
            </div>
          </section>
        </div>

        {/* Center/Right: Azimuthal Sky Dome + Merit Queue */}
        <div className="lg:col-span-8 space-y-5">
          {/* Interactive Azimuthal Dome */}
          <section className="border border-slate-800 bg-[#0D121D] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3 mb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Voûte azimutale équidistante
                </h2>
                <p className="text-xs text-slate-400">
                  Zénith au centre · Nord en haut · Est à gauche · Monture pointée sur{' '}
                  <span className="font-mono text-amber-400">{mountTarget.name}</span>
                </p>
              </div>
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                {skyChart.aboveHorizonCount} au-dessus horizon · {skyChart.observableCount} observables
              </div>
            </div>

            <div className="flex justify-center">
              <svg
                viewBox="0 0 500 500"
                className="w-full max-w-[490px] h-auto select-none"
                role="img"
                aria-label="Carte azimutale du ciel local"
              >
                <defs>
                  <radialGradient id="domeBg" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#060911" />
                  </radialGradient>
                </defs>

                {/* Horizon disk */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={domeR}
                  fill="url(#domeBg)"
                  stroke="#334155"
                  strokeWidth="1.5"
                />

                {/* Altitude circles: 30° and 60° */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={domeR * (2 / 3)}
                  fill="none"
                  stroke="#1e293b"
                  strokeDasharray="3 4"
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={domeR * (1 / 3)}
                  fill="none"
                  stroke="#1e293b"
                  strokeDasharray="3 4"
                />

                {/* Minimum observability altitude limit circle */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={minAltRadius}
                  fill="none"
                  stroke="#06b6d4"
                  strokeOpacity="0.35"
                  strokeDasharray="5 4"
                />

                {/* Cardinal meridian & prime vertical axes */}
                <line x1={cx} y1={cy - domeR} x2={cx} y2={cy + domeR} stroke="#1e293b" />
                <line x1={cx - domeR} y1={cy} x2={cx + domeR} y2={cy} stroke="#1e293b" />

                {/* Cardinal labels (North up, East left per astronomical sky chart convention) */}
                <text
                  x={cx}
                  y={cy - domeR - 12}
                  textAnchor="middle"
                  className="fill-slate-300 font-mono text-xs font-semibold"
                >
                  N (0°)
                </text>
                <text
                  x={cx}
                  y={cy + domeR + 20}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-xs"
                >
                  S (180°)
                </text>
                <text
                  x={cx - domeR - 18}
                  y={cy + 4}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-xs"
                >
                  E
                </text>
                <text
                  x={cx + domeR + 18}
                  y={cy + 4}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-xs"
                >
                  O
                </text>

                {/* Altitude labels */}
                <text
                  x={cx + 6}
                  y={cy - domeR * (2 / 3) + 12}
                  className="fill-slate-600 font-mono text-[10px]"
                >
                  30°
                </text>
                <text
                  x={cx + 6}
                  y={cy - domeR * (1 / 3) + 12}
                  className="fill-slate-600 font-mono text-[10px]"
                >
                  60°
                </text>

                {/* Diurnal track for active target */}
                {trackPathD && (
                  <path
                    d={trackPathD}
                    fill="none"
                    stroke="#06b6d4"
                    strokeWidth="1.4"
                    strokeOpacity="0.6"
                    strokeDasharray="4 3"
                  />
                )}

                {/* Sky objects above horizon */}
                {skyChart.objects
                  .filter((o) => o.objectClass !== 'MountPointing' && o.isAboveHorizon)
                  .map((obj) => {
                    const pt = toSvg(obj.chartX, obj.chartY);
                    const isSelected = selectedPlacement?.name === obj.name;
                    const isPlanet = obj.objectClass === 'SolarSystemBody';
                    const fill = isPlanet ? '#f59e0b' : obj.isObservable ? '#06b6d4' : '#64748b';
                    return (
                      <g
                        key={`${obj.objectClass}-${obj.name}`}
                        className="cursor-pointer"
                        onClick={() => onSelectTargetName(obj.name)}
                      >
                        {isSelected && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={11}
                            fill="none"
                            stroke="#06b6d4"
                            strokeWidth="1.5"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isPlanet ? 4.5 : 5}
                          fill={fill}
                          stroke="#07090e"
                          strokeWidth="1.2"
                        />
                        <text
                          x={pt.x + 8}
                          y={pt.y + 3}
                          className={`font-mono text-[11px] ${
                            isSelected ? 'fill-cyan-300 font-semibold' : 'fill-slate-300'
                          }`}
                        >
                          {obj.name}
                        </text>
                      </g>
                    );
                  })}

                {/* Mount pointing crosshair */}
                {mountPlacement && mountPlacement.isAboveHorizon && (() => {
                  const pt = toSvg(mountPlacement.chartX, mountPlacement.chartY);
                  return (
                    <g pointerEvents="none">
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={14}
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth="1.4"
                      />
                      <line x1={pt.x - 18} y1={pt.y} x2={pt.x - 8} y2={pt.y} stroke="#f59e0b" />
                      <line x1={pt.x + 8} y1={pt.y} x2={pt.x + 18} y2={pt.y} stroke="#f59e0b" />
                      <line x1={pt.x} y1={pt.y - 18} x2={pt.x} y2={pt.y - 8} stroke="#f59e0b" />
                      <line x1={pt.x} y1={pt.y + 8} x2={pt.x} y2={pt.y + 18} stroke="#f59e0b" />
                    </g>
                  );
                })()}
              </svg>
            </div>

            {/* Clean inline legend */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
              <span>
                <span className="text-cyan-400">●</span> Cible campagne observable
              </span>
              <span>
                <span className="text-amber-400">●</span> Corps du système solaire
              </span>
              <span>
                <span className="text-amber-400">⊕</span> Réticule monture
              </span>
              <span>
                <span className="text-cyan-400/70">---</span> Limite {limits.minAltitudeDeg}° / arc
                diurne
              </span>
            </div>
          </section>

          {/* Merit-based observation schedule table */}
          <section className="border border-slate-800 bg-[#0D121D] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                File d&apos;observation planifiée par mérite
              </h3>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                Durée estimée: {schedulePlan.totalEstimatedDurationS.toFixed(0)} s
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500 uppercase">
                    <th className="py-2 pr-3 font-medium">Rang</th>
                    <th className="py-2 pr-3 font-medium">Cible</th>
                    <th className="py-2 pr-3 font-medium text-right">Hauteur</th>
                    <th className="py-2 pr-3 font-medium text-right">Azimut</th>
                    <th className="py-2 pr-3 font-medium text-right">Masse d&apos;air</th>
                    <th className="py-2 pr-3 font-medium text-right">Mérite</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {schedulePlan.queue.map((item) => (
                    <tr
                      key={item.targetId}
                      className={`hover:bg-slate-900/60 ${
                        selectedPlacement?.name === item.targetName ? 'bg-cyan-950/30' : ''
                      }`}
                    >
                      <td className="py-2 pr-3 text-slate-400">#{item.rank}</td>
                      <td className="py-2 pr-3 font-sans font-medium text-slate-100">
                        {item.targetName}
                      </td>
                      <td className="py-2 pr-3 text-right text-slate-200">
                        {item.altitudeDeg.toFixed(1)}°
                      </td>
                      <td className="py-2 pr-3 text-right text-slate-300">
                        {item.azimuthDeg.toFixed(1)}°
                      </td>
                      <td className="py-2 pr-3 text-right text-slate-300">
                        {item.airmass.toFixed(3)}
                      </td>
                      <td className="py-2 pr-3 text-right text-cyan-400 font-semibold">
                        {item.meritScore.toFixed(1)}
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectTargetName(item.targetName);
                            onSlewMount({
                              name: item.targetName,
                              raDeg: item.raDeg,
                              decDeg: item.decDeg,
                            });
                          }}
                          className="font-sans text-cyan-400 hover:text-cyan-300 transition-colors"
                        >
                          Sélectionner
                        </button>
                      </td>
                    </tr>
                  ))}
                  {schedulePlan.queue.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-4 text-center font-sans text-slate-500">
                        Aucune cible de campagne au-dessus de {limits.minAltitudeDeg}° à cet instant.
                        Ajustez le décalage horaire pour inspecter la fenêtre de nuit.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
