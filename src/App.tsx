import React, { useEffect, useMemo, useState } from 'react';
import {
  AtmosphericConditions,
  CampaignTarget,
  computeLocalSiderealTimeRad,
  DEFAULT_ATMOSPHERE,
  DEFAULT_POINTING_MODEL,
  DEFAULT_SITE,
  DEFAULT_SITE_LIMITS,
  GeographicCoord,
  NgcCatalogEntry,
  parseNgc2000Catalog,
  PointingModelTerms,
  scheduleObservationQueue,
  SiteLimits,
  unixMsToJulianDay,
} from './lib/geo';
import {
  createInitialObservatoryFrames,
  generateObservatoryFrame,
  ObservatoryFrameRecord,
} from './lib/exploitation';
import { OverviewWorkspace, WorkspaceId } from './components/OverviewWorkspace';
import { SkyMapWorkspace } from './components/SkyMapWorkspace';
import { ExploitationWorkspace } from './components/ExploitationWorkspace';
import { SpaceSimulatorWorkspace } from './components/SpaceSimulatorWorkspace';

const INITIAL_CAMPAIGN_TARGETS: CampaignTarget[] = [
  {
    id: 'm31',
    name: 'M31',
    raDeg: 10.6847,
    decDeg: 41.2687,
    priority: 5,
    constellation: 'And',
    objectType: 'Gx',
    magnitude: 3.4,
  },
  {
    id: 'm45',
    name: 'M45',
    raDeg: 56.75,
    decDeg: 24.1167,
    priority: 3,
    constellation: 'Tau',
    objectType: 'OC',
    magnitude: 1.6,
  },
  {
    id: 'm42',
    name: 'M42',
    raDeg: 83.8221,
    decDeg: -5.3911,
    priority: 4,
    constellation: 'Ori',
    objectType: 'Nb',
    magnitude: 4.0,
  },
  {
    id: 'ngc7000',
    name: 'NGC 7000',
    raDeg: 314.683,
    decDeg: 44.3167,
    priority: 4,
    constellation: 'Cyg',
    objectType: 'Nb',
    magnitude: 4.0,
  },
];

const NAV_ITEMS: Array<{ id: WorkspaceId; label: string; shortLabel: string }> = [
  { id: 'overview', label: 'Accueil', shortLabel: 'Accueil' },
  { id: 'skymap', label: 'Cartographie', shortLabel: 'Ciel' },
  { id: 'exploitation', label: 'Exploitation', shortLabel: 'FITS' },
  { id: 'simulator', label: 'Simulateur 3D', shortLabel: '3D' },
];

export const App: React.FC = () => {
  const [workspace, setWorkspace] = useState<WorkspaceId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'skymap' || tab === 'exploitation' || tab === 'simulator') return tab;
    }
    return 'overview';
  });

  const [site, setSite] = useState<GeographicCoord>(DEFAULT_SITE);
  const [limits, setLimits] = useState<SiteLimits>(DEFAULT_SITE_LIMITS);
  const [targets, setTargets] = useState<CampaignTarget[]>(INITIAL_CAMPAIGN_TARGETS);
  const [pointingModel, setPointingModel] = useState<PointingModelTerms>(DEFAULT_POINTING_MODEL);
  const [atmosphere, setAtmosphere] = useState<AtmosphericConditions>(DEFAULT_ATMOSPHERE);

  const [baseUnixMs, setBaseUnixMs] = useState<number>(() => Date.now());
  const [timeOffsetHours, setTimeOffsetHours] = useState<number>(0);
  const [liveClock, setLiveClock] = useState<boolean>(true);

  const [selectedTargetName, setSelectedTargetName] = useState<string>('M31');
  const [mountTarget, setMountTarget] = useState<{ name: string; raDeg: number; decDeg: number }>({
    name: 'M31',
    raDeg: 10.6847,
    decDeg: 41.2687,
  });

  const [frames, setFrames] = useState<ObservatoryFrameRecord[]>(() =>
    createInitialObservatoryFrames(),
  );
  const [selectedFrameId, setSelectedFrameId] = useState<string>('m31-001');
  const [lastCaptureMessage, setLastCaptureMessage] = useState<string | null>(null);

  const [ngcCatalog, setNgcCatalog] = useState<NgcCatalogEntry[]>([]);
  const [ngcLoading, setNgcLoading] = useState<boolean>(true);

  // Live observatory clock (1 Hz tick)
  useEffect(() => {
    if (!liveClock) return;
    const timer = window.setInterval(() => {
      setBaseUnixMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [liveClock]);

  // Load real CDS NGC 2000.0 fixed-width catalog from /catalogs/ngc2000.dat
  useEffect(() => {
    let cancelled = false;
    fetch('/catalogs/ngc2000.dat')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!cancelled) {
          setNgcCatalog(parseNgc2000Catalog(text));
          setNgcLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setNgcLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const julianDay = useMemo(
    () => unixMsToJulianDay(baseUnixMs) + timeOffsetHours / 24.0,
    [baseUnixMs, timeOffsetHours],
  );

  const lstHours = useMemo(
    () => (computeLocalSiderealTimeRad(julianDay, site.longitudeDeg) * 12.0) / Math.PI,
    [julianDay, site.longitudeDeg],
  );

  const schedulePlan = useMemo(
    () => scheduleObservationQueue(targets, site, limits, julianDay, 60, 2),
    [targets, site, limits, julianDay],
  );

  const handleAddTarget = (target: CampaignTarget) => {
    setTargets((prev) => {
      if (prev.some((t) => t.name === target.name)) return prev;
      return [...prev, target];
    });
  };

  const handleRemoveTarget = (id: string) => {
    setTargets((prev) => prev.filter((t) => t.id !== id));
  };

  const handleAcquireFrame = (targetName: string, filter: string, exposureS: number) => {
    const cleanSlug = targetName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const seq = frames.length + 1;
    const newId = `acq-${seq}-${Date.now()}`;
    const fileName = `${cleanSlug}_${filter.toLowerCase()}_${String(seq).padStart(3, '0')}.fits`;
    const newFrame = generateObservatoryFrame({
      id: newId,
      fileName,
      targetName,
      filter,
      exposureS,
      seed: 3000 + seq * 17,
      seeingSigmaPx: 1.12 + (seq % 3) * 0.08,
      ellipticity: 0.94,
      starCount: 16,
      includeNebulaCore: targetName.toUpperCase() === 'M31' || targetName.toUpperCase() === 'M42',
    });

    setFrames((prev) => [newFrame, ...prev]);
    setSelectedFrameId(newId);
    setLastCaptureMessage(`Pose acquise : ${fileName} (${exposureS}s, filtre ${filter})`);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#07090E] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 sm:gap-6 lg:gap-8 border-b border-slate-800 bg-[#0A0E17] px-3 sm:px-5 lg:px-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setWorkspace('overview')}
          className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-cyan-300 transition-colors"
        >
          Celestia<span className="hidden sm:inline"> Observatory</span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Espaces de travail" className="flex items-center gap-3.5 sm:gap-6">
          {NAV_ITEMS.map((item) => {
            const active = workspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'text-cyan-400 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-cyan-400'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="hidden sm:flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setWorkspace(workspace === 'simulator' ? 'skymap' : 'simulator')}
            className="bg-cyan-600 px-4 py-2 text-xs font-medium text-white hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
          >
            {workspace === 'simulator' ? 'Carte du ciel' : 'Ouvrir le 3D'}
          </button>
        </div>
      </header>

      {/* Active Workspace Viewport */}
      <main className="min-h-0 flex-1 overflow-hidden">
        {workspace === 'overview' && (
          <OverviewWorkspace
            site={site}
            onSiteChange={setSite}
            limits={limits}
            onLimitsChange={setLimits}
            targets={targets}
            onAddTarget={handleAddTarget}
            onRemoveTarget={handleRemoveTarget}
            schedulePlan={schedulePlan}
            lstHours={lstHours}
            julianDay={julianDay}
            frames={frames}
            ngcCatalog={ngcCatalog}
            ngcLoading={ngcLoading}
            onNavigate={setWorkspace}
            onSelectTargetAndOpenSky={(name) => {
              setSelectedTargetName(name);
              setWorkspace('skymap');
            }}
          />
        )}

        {workspace === 'skymap' && (
          <SkyMapWorkspace
            site={site}
            limits={limits}
            targets={targets}
            julianDay={julianDay}
            timeOffsetHours={timeOffsetHours}
            onTimeOffsetChange={setTimeOffsetHours}
            liveClock={liveClock}
            onToggleLiveClock={() => setLiveClock((c) => !c)}
            schedulePlan={schedulePlan}
            selectedTargetName={selectedTargetName}
            onSelectTargetName={setSelectedTargetName}
            mountTarget={mountTarget}
            onSlewMount={setMountTarget}
            onAcquireFrame={handleAcquireFrame}
            pointingModel={pointingModel}
            onPointingModelChange={setPointingModel}
            atmosphere={atmosphere}
            onAtmosphereChange={setAtmosphere}
            lastCaptureMessage={lastCaptureMessage}
          />
        )}

        {workspace === 'exploitation' && (
          <ExploitationWorkspace
            frames={frames}
            selectedFrameId={selectedFrameId}
            onSelectFrameId={setSelectedFrameId}
          />
        )}

        {workspace === 'simulator' && <SpaceSimulatorWorkspace initialJulianDay={julianDay} />}
      </main>
    </div>
  );
};

export default App;
