import React, { useMemo, useState } from 'react';
import {
  Compass,
  Globe,
  Microscope,
  Plus,
  Search,
  Trash2,
  ArrowRight,
  MapPin,
} from 'lucide-react';
import {
  CampaignTarget,
  formatDecDms,
  formatHoursHms,
  formatRaHms,
  GeographicCoord,
  NgcCatalogEntry,
  SchedulePlan,
  SiteLimits,
} from '../lib/geo';
import { ObservatoryFrameRecord } from '../lib/exploitation';

export type WorkspaceId = 'overview' | 'skymap' | 'exploitation' | 'simulator';

interface OverviewWorkspaceProps {
  site: GeographicCoord;
  onSiteChange: (site: GeographicCoord) => void;
  limits: SiteLimits;
  onLimitsChange: (limits: SiteLimits) => void;
  targets: CampaignTarget[];
  onAddTarget: (target: CampaignTarget) => void;
  onRemoveTarget: (id: string) => void;
  schedulePlan: SchedulePlan;
  lstHours: number;
  julianDay: number;
  frames: ObservatoryFrameRecord[];
  ngcCatalog: NgcCatalogEntry[];
  ngcLoading: boolean;
  onNavigate: (workspace: WorkspaceId) => void;
  onSelectTargetAndOpenSky: (targetName: string) => void;
}

const SITE_PRESETS: GeographicCoord[] = [
  { name: 'Observatoire de Haute-Provence', latitudeDeg: 43.9308, longitudeDeg: 5.7133, elevationM: 650 },
  { name: 'Pic du Midi', latitudeDeg: 42.9369, longitudeDeg: 0.1422, elevationM: 2877 },
  { name: 'Paranal (ESO)', latitudeDeg: -24.6272, longitudeDeg: -70.4042, elevationM: 2635 },
  { name: 'Mauna Kea', latitudeDeg: 19.8207, longitudeDeg: -155.4681, elevationM: 4207 },
];

export const OverviewWorkspace: React.FC<OverviewWorkspaceProps> = ({
  site,
  onSiteChange,
  limits,
  onLimitsChange,
  targets,
  onAddTarget,
  onRemoveTarget,
  schedulePlan,
  lstHours,
  julianDay,
  frames,
  ngcCatalog,
  ngcLoading,
  onNavigate,
  onSelectTargetAndOpenSky,
}) => {
  const [ngcQuery, setNgcQuery] = useState('');
  const [customName, setCustomName] = useState('');
  const [customRa, setCustomRa] = useState('');
  const [customDec, setCustomDec] = useState('');
  const [customPriority, setCustomPriority] = useState('4');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredNgc = useMemo(() => {
    const q = ngcQuery.trim().toLowerCase();
    if (!q) return ngcCatalog.slice(0, 8);
    return ngcCatalog
      .filter(
        (entry) =>
          entry.id.toLowerCase().includes(q) ||
          entry.constellation.toLowerCase().includes(q) ||
          entry.objectType.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [ngcCatalog, ngcQuery]);

  const handleAddCustomTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const ra = Number.parseFloat(customRa);
    const dec = Number.parseFloat(customDec);
    const prio = Number.parseInt(customPriority, 10);

    if (!name) {
      setFormError('Indiquez un nom de cible.');
      return;
    }
    if (!Number.isFinite(ra) || ra < 0 || ra >= 360) {
      setFormError('AD invalide (0 à 359.99°).');
      return;
    }
    if (!Number.isFinite(dec) || dec < -90 || dec > 90) {
      setFormError('Déclinaison invalide (-90° à +90°).');
      return;
    }

    onAddTarget({
      id: `custom-${Date.now()}`,
      name,
      raDeg: ra,
      decDeg: dec,
      priority: Number.isFinite(prio) ? Math.max(1, Math.min(5, prio)) : 3,
      objectType: 'Custom',
    });
    setCustomName('');
    setCustomRa('');
    setCustomDec('');
    setFormError(null);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Top campaign summary banner */}
        <section className="flex flex-col gap-6 border-b border-slate-800 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-mono tracking-wider uppercase text-cyan-400">
              Campagne NGC_Example · {site.name}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl [text-wrap:balance]">
              Station d&apos;observation, réduction FITS et simulation spatiale
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Cœur scientifique de pilotage astronomique : éphémérides képlériennes J2000, carte azimutale
              locale corrigée de la réfraction, photometrie d&apos;ouverture avec métrologie PSF et moteur
              solaire 3D couplé à la cosmologie FLRW.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 border-t border-slate-800 pt-4 lg:border-t-0 lg:pt-0">
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-500">Temps sidéral</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {formatHoursHms(lstHours)}
              </div>
              <div className="text-xs font-mono text-slate-500 tabular-nums">
                JJ {julianDay.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-500">Cibles observables</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-cyan-400">
                {schedulePlan.observableTargets}
                <span className="text-sm text-slate-500">/{schedulePlan.totalTargets}</span>
              </div>
              <div className="text-xs font-mono text-slate-500">
                Alt ≥ {limits.minAltitudeDeg}°
              </div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-500">Clichés FITS</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {frames.length}
              </div>
              <div className="text-xs font-mono text-slate-500">Prêts pour réduction</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-500">Catalogue NGC</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-100">
                {ngcLoading ? '…' : ngcCatalog.length.toLocaleString('fr-FR')}
              </div>
              <div className="text-xs font-mono text-slate-500">CDS VII/118</div>
            </div>
          </div>
        </section>

        {/* Three primary technical workspaces */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('skymap')}
            className="group flex flex-col justify-between border border-slate-800 bg-[#0D121D] p-5 text-left transition-colors hover:border-cyan-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-cyan-400">
                <Compass className="h-5 w-5" aria-hidden="true" />
                <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-1 group-hover:text-cyan-400" />
              </div>
              <h2 className="text-base font-semibold text-slate-100">Cartographie &amp; pilotage</h2>
              <p className="text-sm leading-relaxed text-slate-400">
                Projection azimutale du ciel local, trajectoires diurnes, correction TPOINT + réfraction de
                Bennett, file par mérite et acquisition.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs font-mono text-slate-400">
              {schedulePlan.observableTargets} cible(s) en fenêtre · Airmass ≤ {limits.maxAirmass.toFixed(1)}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('exploitation')}
            className="group flex flex-col justify-between border border-slate-800 bg-[#0D121D] p-5 text-left transition-colors hover:border-cyan-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-amber-400">
                <Microscope className="h-5 w-5" aria-hidden="true" />
                <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-1 group-hover:text-amber-400" />
              </div>
              <h2 className="text-base font-semibold text-slate-100">Exploitation scientifique</h2>
              <p className="text-sm leading-relaxed text-slate-400">
                Calibration offset/noir/flat, détection multi-sources MAD, photometrie d&apos;ouverture,
                profil PSF (FWHM, rondeur) et empilement sigma-clip.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs font-mono text-slate-400">
              {frames.length} trames indexées · Moyenne / Médiane / Sigma
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('simulator')}
            className="group flex flex-col justify-between border border-slate-800 bg-[#0D121D] p-5 text-left transition-colors hover:border-cyan-500/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between text-cyan-400">
                <Globe className="h-5 w-5" aria-hidden="true" />
                <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-1 group-hover:text-cyan-400" />
              </div>
              <h2 className="text-base font-semibold text-slate-100">Simulateur spatial 3D</h2>
              <p className="text-sm leading-relaxed text-slate-400">
                Système solaire 3D temps réel avec textures planétaires, rotations IAU WGCCRE, atmosphères,
                anneaux et calculateur cosmologique FLRW.
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs font-mono text-slate-400">
              19 corps képlériens · 7 modèles d&apos;univers FLRW
            </div>
          </button>
        </section>

        {/* Campaign Targets + Site Config + NGC 2000 Search */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Active Campaign Targets */}
          <section className="lg:col-span-7 border border-slate-800 bg-[#0D121D] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-100">Cibles de la campagne</h2>
                <p className="text-xs text-slate-400">
                  Configuration issue de sample_campaign.cfg et ajouts catalogue NGC 2000.0
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {targets.length} cible(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs font-mono uppercase text-slate-500">
                    <th className="py-2 pr-3 font-medium">Cible</th>
                    <th className="py-2 pr-3 font-medium">AD (J2000)</th>
                    <th className="py-2 pr-3 font-medium">Déc (J2000)</th>
                    <th className="py-2 pr-3 font-medium text-right">Priorité</th>
                    <th className="py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {targets.map((target) => (
                    <tr key={target.id} className="hover:bg-slate-900/50">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-100">{target.name}</div>
                        {(target.constellation || target.objectType) && (
                          <div className="text-xs text-slate-500">
                            {[target.objectType, target.constellation].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-slate-300">
                        {formatRaHms(target.raDeg)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs tabular-nums text-slate-300">
                        {formatDecDms(target.decDeg)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-cyan-400">
                        P{target.priority}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectTargetAndOpenSky(target.name)}
                          className="mr-3 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                        >
                          Carte du ciel
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveTarget(target.id)}
                          aria-label={`Supprimer ${target.name}`}
                          className="inline-flex items-center text-slate-500 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {targets.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-sm text-slate-500">
                        Aucune cible active. Ajoutez un objet depuis le catalogue NGC ou manuellement.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Add custom target */}
            <form
              onSubmit={handleAddCustomTarget}
              className="border-t border-slate-800 pt-4 space-y-3"
            >
              <div className="text-xs font-medium text-slate-300">Ajouter une cible manuelle (J2000)</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  aria-label="Nom de la cible"
                  placeholder="Nom (ex: M42)"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="sm:col-span-4 border border-slate-700 bg-[#07090E] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                />
                <input
                  type="number"
                  step="any"
                  aria-label="Ascension droite en degrés"
                  placeholder="AD (°)"
                  value={customRa}
                  onChange={(e) => setCustomRa(e.target.value)}
                  className="sm:col-span-3 border border-slate-700 bg-[#07090E] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                />
                <input
                  type="number"
                  step="any"
                  aria-label="Déclinaison en degrés"
                  placeholder="Déc (°)"
                  value={customDec}
                  onChange={(e) => setCustomDec(e.target.value)}
                  className="sm:col-span-3 border border-slate-700 bg-[#07090E] px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none"
                />
                <select
                  aria-label="Priorité"
                  value={customPriority}
                  onChange={(e) => setCustomPriority(e.target.value)}
                  className="sm:col-span-2 border border-slate-700 bg-[#07090E] px-2 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
                >
                  <option value="5">P5</option>
                  <option value="4">P4</option>
                  <option value="3">P3</option>
                  <option value="2">P2</option>
                  <option value="1">P1</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-4">
                {formError ? (
                  <p className="text-xs text-rose-400">{formError}</p>
                ) : (
                  <span className="text-xs text-slate-500">Coordonnées équatoriales en degrés décimaux</span>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 bg-cyan-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter la cible
                </button>
              </div>
            </form>
          </section>

          {/* Right Column: Site Parameters + NGC 2000 Search */}
          <div className="lg:col-span-5 space-y-6">
            {/* Observatory site */}
            <section className="border border-slate-800 bg-[#0D121D] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-slate-100">Site d&apos;observation</h2>
                </div>
                <select
                  aria-label="Préréglage du site d'observation"
                  value={site.name}
                  onChange={(e) => {
                    const preset = SITE_PRESETS.find((p) => p.name === e.target.value);
                    if (preset) onSiteChange(preset);
                  }}
                  className="border border-slate-700 bg-[#07090E] px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                >
                  {SITE_PRESETS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-slate-400">Latitude (°)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={site.latitudeDeg}
                    onChange={(e) =>
                      onSiteChange({ ...site, latitudeDeg: Number(e.target.value) || 0 })
                    }
                    className="w-full border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Longitude (°)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={site.longitudeDeg}
                    onChange={(e) =>
                      onSiteChange({ ...site, longitudeDeg: Number(e.target.value) || 0 })
                    }
                    className="w-full border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Altitude min (°)</span>
                  <input
                    type="number"
                    min="5"
                    max="60"
                    step="1"
                    value={limits.minAltitudeDeg}
                    onChange={(e) =>
                      onLimitsChange({
                        ...limits,
                        minAltitudeDeg: Math.max(0, Math.min(80, Number(e.target.value) || 20)),
                      })
                    }
                    className="w-full border border-slate-700 bg-[#07090E] px-2.5 py-1.5 font-mono tabular-nums text-slate-100 focus:border-cyan-500 focus:outline-none"
                  />
                </label>
              </div>
            </section>

            {/* NGC 2000.0 Catalog Explorer */}
            <section className="border border-slate-800 bg-[#0D121D] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-100">Catalogue NGC 2000.0</h2>
                <span className="font-mono text-xs text-slate-500">ngc2000.dat</span>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Rechercher dans le catalogue NGC 2000"
                  placeholder="Rechercher NGC 7802, And, Gx, Cl..."
                  value={ngcQuery}
                  onChange={(e) => setNgcQuery(e.target.value)}
                  className="w-full border border-slate-700 bg-[#07090E] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/70 border border-slate-800/80 bg-[#07090E]">
                {ngcLoading && (
                  <div className="p-4 text-center text-xs text-slate-500">
                    Chargement de ngc2000.dat (13 226 entrées)…
                  </div>
                )}
                {!ngcLoading && filteredNgc.length === 0 && (
                  <div className="p-4 text-center text-xs text-slate-500">
                    Aucun objet correspondant.
                  </div>
                )}
                {!ngcLoading &&
                  filteredNgc.map((entry) => {
                    const alreadyAdded = targets.some((t) => t.name === entry.id);
                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-slate-900/70"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-medium text-slate-200 truncate">
                            {entry.id}{' '}
                            <span className="text-slate-500 font-normal">
                              · {entry.objectType} · {entry.constellation || '—'}
                              {entry.magnitude !== null ? ` · mag ${entry.magnitude.toFixed(1)}` : ''}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 truncate">
                            {formatRaHms(entry.raDeg)} / {formatDecDms(entry.decDeg)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() =>
                            onAddTarget({
                              id: `ngc-${entry.id}`,
                              name: entry.id,
                              raDeg: entry.raDeg,
                              decDeg: entry.decDeg,
                              priority: 4,
                              constellation: entry.constellation,
                              objectType: entry.objectType,
                              magnitude: entry.magnitude,
                            })
                          }
                          aria-label={`Ajouter ${entry.id} à la campagne`}
                          className="shrink-0 border border-slate-700 px-2.5 py-1 text-xs font-medium text-cyan-400 hover:border-cyan-500 hover:bg-cyan-500/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          {alreadyAdded ? 'Ajouté' : 'Ajouter'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
