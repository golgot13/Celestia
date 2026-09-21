use crate::{
    build_campaign, build_campaign_report, build_sequence, build_session_summary,
    config_to_targets, execute_campaign, extract_wcs_from_header, initialize_instrument,
    initialize_mount, parse_campaign_config, plan_observation, read_fits_file, reduce_sequence,
    start_capture, write_campaign_report_json, write_session_summary_json, CaptureSession,
    InstrumentConfig, ObservationMeta, SequenceStep,
};

#[derive(Clone, Debug, PartialEq)]
pub struct ObservationControllerResult {
    pub campaign_ready: bool,
    pub session_ready: bool,
    pub acquisition_ready: bool,
    pub astrometry_ready: bool,
    pub report_ready: bool,
    pub report_path: Option<String>,
    pub session_path: Option<String>,
    pub ready: bool,
}

pub fn run_observation_cycle(
    config_text: &str,
    filter: &str,
    exposure_s: f64,
    repeats: usize,
    output_dir: Option<&str>,
) -> Result<ObservationControllerResult, String> {
    let config = parse_campaign_config(config_text)?;
    let targets = config_to_targets(&config);
    if targets.is_empty() {
        return Err("no targets found in campaign config".to_string());
    }

    let campaign = build_campaign(&targets);
    let steps = targets
        .iter()
        .map(|target| SequenceStep {
            target: target.name,
            filter: Box::leak(filter.to_string().into_boxed_str()),
            exposure_s,
            repeat_count: repeats,
        })
        .collect::<Vec<_>>();
    let sequence = build_sequence(targets[0].name, Box::leak(filter.to_string().into_boxed_str()), &steps);
    let session = build_session_summary(&campaign, &sequence);

    let mount = initialize_mount();
    let instrument = initialize_instrument(InstrumentConfig {
        name: "MainCam",
        pixel_width: 4096,
        pixel_height: 4096,
        gain_e_per_adu: 1.2,
        read_noise_e: 6.5,
        temperature_c: -10.0,
        enabled: true,
    });

    let observations = targets
        .iter()
        .map(|target| {
            ObservationMeta {
                target_name: target.name,
                ra_deg: target.ra_deg,
                dec_deg: target.dec_deg,
                exposure_s,
                filter: Box::leak(filter.to_string().into_boxed_str()),
                gain_e_per_adu: 1.2,
                read_noise_e: 6.5,
                temperature_c: -10.0,
            }
        })
        .map(plan_observation)
        .collect::<Vec<_>>();

    let astrometry_points: Vec<bool> = config
        .targets
        .iter()
        .map(|target_config| {
            target_config
                .frame_path
                .as_deref()
                .and_then(|path| read_fits_file(path).ok())
                .map(|image| extract_wcs_from_header(&image.header).is_some())
                .unwrap_or(false)
        })
        .collect();
    // Astrometrie prouvee uniquement si CHAQUE cible a une trame reellement acquise
    // portant un WCS valide dans son en-tete: aucun point de reference n'est invente.
    let astrometry_ready = !astrometry_points.is_empty() && astrometry_points.iter().all(|&ready| ready);

    let acquisition_ready = mount.tracking && instrument.ready && instrument.exposure_ready && observations.iter().all(|obs| obs.usable) && astrometry_ready;

    let capture = start_capture(CaptureSession {
        target: targets[0].name,
        exposure_s,
        filter: Box::leak(filter.to_string().into_boxed_str()),
        count: repeats * targets.len(),
        enabled: acquisition_ready,
    });

    let reductions = config
        .targets
        .iter()
        .map(|target_config| {
            // Sans trame reellement acquise (frame_path absent ou illisible), on ne simule
            // aucune donnee: une requete vide fait echouer reduce_sequence proprement (valid=false).
            let (width, height, image) = target_config
                .frame_path
                .as_deref()
                .and_then(|path| read_fits_file(path).ok())
                .map(|frame| (frame.width, frame.height, frame.data))
                .unwrap_or((0, 0, Vec::new()));

            reduce_sequence(crate::ReductionRequest {
                width,
                height,
                image,
                bias: config.bias,
                dark_current: config.dark_current,
                flat_field: config.flat_field,
                threshold: config.threshold,
            })
        })
        .collect::<Vec<_>>();

    let execution = execute_campaign(&targets, &reductions);
    let report = build_campaign_report(&execution);

    let mut report_path = None;
    let mut session_path = None;
    if let Some(dir) = output_dir {
        let path = std::path::PathBuf::from(dir);
        std::fs::create_dir_all(&path)
            .map_err(|error| format!("failed to create output dir '{dir}': {error}"))?;

        let report_file = path.join("campaign_report.json");
        let session_file = path.join("session_summary.json");

        write_campaign_report_json(report_file.to_str().unwrap(), &report)
            .map_err(|error| error.to_string())?;
        write_session_summary_json(session_file.to_str().unwrap(), &session)
            .map_err(|error| error.to_string())?;

        report_path = Some(report_file.to_string_lossy().into_owned());
        session_path = Some(session_file.to_string_lossy().into_owned());
    }

    let result = ObservationControllerResult {
        campaign_ready: campaign.ready,
        session_ready: session.ready,
        acquisition_ready,
        astrometry_ready,
        report_ready: report.ready,
        report_path,
        session_path,
        ready: campaign.ready && session.ready && acquisition_ready && astrometry_ready && report.ready && capture.sync_ok,
    };

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::run_observation_cycle;

    #[test]
    fn runs_observation_cycle_without_frames_reports_not_ready() {
        let text = r#"
[campaign]
name=NGC_Example
bias=5.0
dark_current=1.0
flat_field=2.0
threshold=25.0

[target]
M31,10.6847,41.2687,5
M45,56.75,24.1167,3
"#;

        // Aucune trame reellement acquise (frame_path absent): pas de simulation de
        // donnees, acquisition/astrometrie doivent rester explicitement "non pretes".
        let result = run_observation_cycle(text, "R", 60.0, 2, Some(std::env::temp_dir().to_str().unwrap())).unwrap();
        assert!(result.campaign_ready);
        assert!(result.session_ready);
        assert!(!result.acquisition_ready);
        assert!(!result.astrometry_ready);
        assert!(!result.ready);
    }

    #[test]
    fn runs_observation_cycle_with_real_acquired_frames_is_ready() {
        use crate::{create_astronomical_fits_image, write_fits_binary};

        let dir = std::env::temp_dir().join(format!(
            "controller_test_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();

        let make_frame = |name: &str, ra: f64, dec: f64| {
            let width = 16usize;
            let height = 16usize;
            let data: Vec<f64> = (0..width * height)
                .map(|index| {
                    let x = (index % width) as f64 - 8.0;
                    let y = (index / width) as f64 - 8.0;
                    10.0 + 120.0 * (-((x * x + y * y) / (2.0 * 1.5 * 1.5))).exp()
                })
                .collect();
            let mut image = create_astronomical_fits_image(&data, width, height, name, "R", 60.0, 2459000.5);
            // WCS reellement embarque dans l'en-tete (simule ici une trame deja plate-solved).
            image.header.set_float("CRVAL1", ra, None);
            image.header.set_float("CRVAL2", dec, None);
            image.header.set_float("CRPIX1", 8.0, None);
            image.header.set_float("CRPIX2", 8.0, None);
            image.header.set_float("CD1_1", 0.0002, None);
            image.header.set_float("CD2_2", 0.0002, None);
            image
        };

        let m31_path = dir.join("m31.fits");
        write_fits_binary(&make_frame("M31", 10.6847, 41.2687), m31_path.to_str().unwrap()).unwrap();
        let m45_path = dir.join("m45.fits");
        write_fits_binary(&make_frame("M45", 56.75, 24.1167), m45_path.to_str().unwrap()).unwrap();

        let text = format!(
            "\n[campaign]\nname=NGC_Example\nbias=5.0\ndark_current=1.0\nflat_field=2.0\nthreshold=25.0\n\n[target]\nM31,10.6847,41.2687,5,{}\nM45,56.75,24.1167,3,{}\n",
            m31_path.to_str().unwrap(),
            m45_path.to_str().unwrap()
        );

        let result = run_observation_cycle(&text, "R", 60.0, 2, Some(dir.to_str().unwrap())).unwrap();
        assert!(result.campaign_ready);
        assert!(result.session_ready);
        assert!(result.astrometry_ready);
        assert!(result.acquisition_ready);
        assert!(result.ready);

        std::fs::remove_dir_all(&dir).ok();
    }
}
