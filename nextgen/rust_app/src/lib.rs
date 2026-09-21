pub mod abi;
pub mod acquisition;
pub mod app;
pub mod astro;
pub mod astrometry;
pub mod bench;
pub mod bodies;
pub mod broker;
pub mod calibration;
pub mod campaign;
pub mod catalog;
pub mod config;
pub mod cosmology;
pub mod controller;
pub mod cpu;
pub mod deconvolution;
pub mod diagnostics;
pub mod enclosure;
pub mod ephemeris;
pub mod execution;
pub mod exoplanet;
pub mod exploitation;
pub mod fits;
pub mod focus;
pub mod geo;
pub mod guiding;
pub mod instrument;
pub mod iod;
pub mod jsonutil;
pub mod ledger;
pub mod lightcurve;
pub mod mosaic;
pub mod nbody;
pub mod observation;
pub mod optics;
pub mod orbit_elements;
pub mod orchestrator;
pub mod photometry_calib;
pub mod physics;
pub mod pipeline;
pub mod platesolve;
pub mod pointing;
pub mod ppm;
pub mod psf;
pub mod qc;
pub mod reporting;
pub mod runtime;
pub mod safety;
pub mod scheduler;
pub mod sequence;
pub mod service;
pub mod session;
pub mod skymap;
pub mod spectroscopy;
pub mod stacking;
pub mod starcatalog;
pub mod stellar;
pub mod tabular;
pub mod transient;
pub mod universe;

pub use abi::{
    AstroBatchHeader, AstroStatus, ASTRO_ABI_VERSION_MAJOR, ASTRO_ABI_VERSION_MINOR,
    ASTRO_REQUIRED_CPU_FEATURES_AVX2,
};
pub use app::{build_application, ObservatoryApplication};
pub use astro::{summarize_samples, MeasurementSummary};
pub use astrometry::{
    extract_wcs_from_header, pixel_to_world, solve_wcs_from_reference_points, world_to_pixel,
    PixelCoord, WcsTransform, WorldCoord,
};
pub use bench::{run_ephemeris_benchmark, BenchmarkReport};
pub use bodies::{
    compute_catalogue_positions_au, evaluate_body_orientation, heliocentric_position_au,
    orbital_plane_position, plane_basis_from_normal, pole_direction_ecliptic, satellite_offset_au,
    solar_system_catalogue, solve_eccentric_anomaly, BodyClass, BodyOrientation,
    HeliocentricOrbit, IauRotationElements, OrbitModel, ReferencePlane, RingGeometry,
    RotationModel, SatelliteOrbit, SolarSystemBody, ASTRONOMICAL_UNIT_KM, J2000_EPOCH_JD,
    JULIAN_CENTURY_DAYS,
};
pub use broker::{
    AlertMessage, AlertSeverity, AlertTopic, ObservatoryEventBroker,
};
pub use calibration::{
    aperture_photometry, calibrate_frame, calibrate_frame_2d, apply_flat_field, subtract_bias,
    AperturePhotometry, CalibrationFrame, ReducedFrame,
};
pub use catalog::{
    crossmatch_catalog, estimate_magnitude_limit_for_snr, propagate_catalog_position,
    CatalogMatch, CatalogStar,
};
pub use cpu::{detect_cpu_features, CpuFeatureFlags};
pub use deconvolution::{
    convolve_2d_separable, deconvolution_result_to_json, generate_gaussian_kernel_1d,
    richardson_lucy_deconvolve_2d, DeconvolutionMethod, DeconvolutionParams, DeconvolutionResult,
};
pub use diagnostics::{
    diagnostic_report_to_json, evaluate_astrometry_residuals, evaluate_calibration_snr,
    run_system_diagnostics, DiagnosticMetrics, SystemDiagnosticReport,
};
pub use enclosure::{
    compute_dew_point_c, compute_dome_azimuth_sync, enclosure_report_to_json,
    evaluate_weather_safety, DomeSlitGeometry, DomeSlitPosition, EnclosureSafetyReport,
    EnclosureState, WeatherLimits, WeatherSafetyStatus, WeatherTelemetry,
};
pub use ephemeris::{
    interpolate_ephemeris, interpolate_ephemeris_batch_avx2, mean_anomaly_from_jd,
    EphemerisSample, EphemerisState,
};
pub use acquisition::{
    initialize_mount, start_capture, CaptureResult, CaptureSession, MountState,
};
pub use campaign::{build_campaign, CampaignSummary, CampaignTarget};
pub use config::{config_to_targets, parse_campaign_config, CampaignConfig, CampaignTargetConfig};
pub use cosmology::{
    CosmologicalParameters, LinearPerturbationParameters, SpatialGeometry, UniverseModel,
};
pub use controller::{run_observation_cycle, ObservationControllerResult};
pub use execution::{execute_campaign, CampaignExecutionReport, ExecutionSummary};
pub use exoplanet::{
    compute_mandel_agol_flux, compute_projected_separation, compute_transit_parameters,
    fit_transit_depth_least_squares, generate_transit_light_curve, transit_parameters_to_json,
    ExoplanetSystem, TransitFitResult, TransitLightCurvePoint, TransitParameters,
};
pub use exploitation::{
    analyze_frame, compute_frame_statistics, detect_local_maxima, median_absolute_deviation_sigma,
    scan_frame_directory, stack_frame_files, DetectedStar, DetectionParams, FrameAnalysis,
    FrameFileEntry, FrameStatistics,
};
pub use fits::{
    create_astronomical_fits_image, parse_fits_image, read_fits_file, write_fits_binary,
    FitsBitPix, FitsHeader, FitsHeaderCard, FitsImage,
};
pub use focus::{
    compute_critical_focus_zone_steps, compute_half_flux_diameter, fit_parabolic_v_curve,
    focus_curve_fit_to_json, plan_autofocus_run, AutofocusPlan, FocusCurveFit, FocuserMeasurement,
};
pub use geo::{
    compute_airmass, deg_to_rad, equatorial_to_horizontal, normalize_angle, rad_to_deg,
    GeographicCoord, HorizontalCoordinates,
};
pub use guiding::{
    compute_dither_offset, compute_pid_pulse, compute_subpixel_centroid_1d, guider_summary_to_json,
    GuiderCorrection, GuiderLoop, GuiderSummary, PidAxisState, PidGains,
};
pub use instrument::{initialize_instrument, InstrumentConfig, InstrumentStatus};
pub use iod::{
    iod_result_to_json, solve_gauss_initial_orbit_determination,
    state_vector_to_keplerian_elements, AstrometricObservation, IODResult,
};
pub use jsonutil::escape_json_string;
pub use ledger::{LedgerEntry, LedgerEventType, SessionLedger};
pub use lightcurve::{
    analyze_light_curve, compute_differential_photometry, compute_lomb_scargle_periodogram,
    light_curve_analysis_to_json, DifferentialMeasurement, LightCurveAnalysis, PeriodogramPeak,
    PhotometricPoint,
};
pub use mosaic::{
    generate_mosaic_grid, mosaic_plan_to_json, MosaicGridConfig, MosaicPlan, MosaicTile,
};
pub use nbody::{
    compute_system_energy, nbody_report_to_json, propagate_nbody_system, step_nbody_symplectic_4th,
    CelestialBody, IntegratorMethod, NBodyPropagationReport, SystemEnergy, ASTRONOMICAL_UNIT_M,
    GRAVITATIONAL_CONSTANT, SPEED_OF_LIGHT,
};
pub use observation::{plan_observation, ObservationMeta, ObservationPlan};
pub use optics::{
    analyze_optical_wavefront, evaluate_zernike_wavefront_opd, optical_wavefront_summary_to_json,
    trace_pupil_spot_diagram, OpticalWavefrontSummary, SpotDiagramMetrics, SpotDiagramSample,
    WavefrontAberrations,
};
pub use orbit_elements::{
    compute_apparent_ephemeris, orbital_elements_to_heliocentric_equatorial, solve_kepler_equation,
    target_ephemeris_to_json, KeplerianElements, TargetEphemeris,
    GAUSSIAN_GRAVITATIONAL_CONSTANT_K, J2000_OBLIQUITY_RAD,
};
pub use orchestrator::{run_campaign, CampaignOutcome};
pub use photometry_calib::{
    calibrate_target_magnitude, calibration_result_to_json, compute_instrumental_magnitude,
    solve_zero_point_and_extinction, CalibratedStarMagnitude, ObservedStarPhotometry,
    StandardStar, ZeroPointCalibration,
};
pub use physics::{
    black_hole_observables, classical_pair_force, BlackHoleObservables, ChargedParticle,
    ForceVector, InteractionChannel, PhysicsScale,
};
pub use pipeline::{reduce_sequence, ReductionRequest, SequenceReductionResult};
pub use platesolve::{
    blind_solver_result_to_json, extract_triangles, solve_blind_astrometry, AstrometricMatch,
    BlindSolverResult, CatalogSource, DetectedSource, TriangleAsterism,
};
pub use pointing::{
    apply_pointing_correction, compute_true_atmospheric_refraction, pointing_model_to_json,
    solve_pointing_model_least_squares, AtmosphericConditions, PointingCalibrationStar,
    PointingModelTerms,
};
pub use ppm::{parse_ppm_rgb, read_ppm_file, PpmImage};
pub use psf::{
    assess_seeing_quality, fit_gaussian_profile_1d, fit_moffat_profile_1d, seeing_assessment_to_json,
    SeeingAssessment, StarProfileFit, StarProfileModel,
};
pub use qc::{
    evaluate_frame_quality, frame_quality_to_json, FrameQualitySummary, QcThresholds, QualityFlag,
    StarMeasurement,
};
pub use reporting::{
    build_campaign_report, campaign_report_to_json, write_campaign_report_json, CampaignReport,
};
pub use runtime::{run_application_runtime, AppRuntimeResult, RuntimeState};
pub use safety::{
    evaluate_meridian_safety, meridian_evaluation_to_json, plan_meridian_flip_sequence,
    MeridianFlipEvaluation, MeridianSide, MountSafetyLimits, MountSafetyStatus,
    PierFlipSequencePlan,
};
pub use scheduler::{
    compute_local_sidereal_time_rad, compute_target_visibility, schedule_observation_queue,
    schedule_plan_to_json, SchedulePlan, ScheduledObservation, SiteLimits, TargetVisibility,
};
pub use sequence::{build_sequence, SequencePlan, SequenceStep};
pub use service::{execute_service, ServiceExecution, ServicePhase};
pub use session::{
    build_session_summary, session_summary_to_json, write_session_summary_json, SessionSummary,
};
pub use skymap::{
    build_sky_chart, ecliptic_vector_to_equatorial, place_object,
    project_horizontal_to_unit_disk, sample_diurnal_track, SkyChart, SkyObjectClass,
    SkyObjectPlacement, SkyObjectRequest, J2000_MEAN_OBLIQUITY_DEG,
};
pub use spectroscopy::{
    compute_doppler_radial_velocity, evaluate_wavelength_at_pixel, extract_1d_spectrum_from_2d,
    radial_velocity_to_json, solve_dispersion_polynomial, DispersionSolution, ExtractedSpectrum,
    LampEmissionLine, RadialVelocityMeasurement, SpectralLine, H_ALPHA, H_BETA, NA_D1, NA_D2,
};
pub use stacking::{
    stack_frames_2d, stacked_result_to_json, StackedResult, StackingMethod, StackingParams,
};
pub use starcatalog::{
    absolute_magnitude, angular_separation_deg, apparent_magnitude, b_v_from_spectral_type,
    blackbody_srgb, distance_ly_from_parallax_mas, effective_temperature_from_b_v,
    equatorial_to_ecliptic_direction, load_star_catalog, parse_celestia_stars_dat,
    parse_hipparcos_main, read_celestia_stars_dat, read_delimited_catalog, read_hipparcos_main,
    CatalogFormat, Star, StarCatalog, LIGHT_YEAR_PER_PARSEC, PARSEC_PER_LIGHT_YEAR,
};
pub use stellar::{
    classify_star_by_color_index, compute_distance_modulus_and_pc, estimate_stellar_temperature_k,
    stellar_classification_to_json, PhotometricDistance, SpectralType, StellarClassification,
};
pub use tabular::Table;
pub use transient::{
    compute_difference_image_2d, estimate_scale_factor_2d, transient_result_to_json,
    SubtractionResult, TransientCandidate, TransientClassification,
};
pub use universe::{
    ComparisonMetric, CoordinateFrame, DistanceObservation, ObservablePoint, ObservableSlice,
    ModelFit, PhysicalLawSet, ScaleModel, ScenarioComparison, SimulationDomain,
    SimulationProfile, UniverseVersion, rank_builtin_models,
};
