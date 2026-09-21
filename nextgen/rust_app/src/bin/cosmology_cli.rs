use observatory_core::{
    rank_builtin_models, CosmologicalParameters, DistanceObservation, LinearPerturbationParameters,
    SimulationDomain, SimulationProfile, SpatialGeometry, UniverseModel,
};

fn main() {
    let mut model = UniverseModel::PlanckLambdaCdm;
    let mut redshift = 1.0_f64;
    let mut h0 = CosmologicalParameters::PLANCK_2018.h0_km_s_mpc;
    let mut omega_matter = CosmologicalParameters::PLANCK_2018.omega_matter;
    let mut omega_radiation = CosmologicalParameters::PLANCK_2018.omega_radiation;
    let mut omega_lambda = CosmologicalParameters::PLANCK_2018.omega_lambda;
    let mut custom_densities = false;
    let mut rank_file = None;

    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut index = 0;
    while index < args.len() {
        let option = args[index].as_str();
        let value = || {
            args.get(index + 1).unwrap_or_else(|| {
                eprintln!("valeur manquante apres {option}");
                std::process::exit(2);
            })
        };
        match option {
            "--model" => model = parse_model(value()),
            "--z" => redshift = parse(value(), "--z"),
            "--h0" => h0 = parse(value(), "--h0"),
            "--omega-m" => {
                omega_matter = parse(value(), "--omega-m");
                custom_densities = true;
            }
            "--omega-r" => {
                omega_radiation = parse(value(), "--omega-r");
                custom_densities = true;
            }
            "--omega-lambda" => {
                omega_lambda = parse(value(), "--omega-lambda");
                custom_densities = true;
            }
            "--rank-file" => rank_file = Some(value().to_string()),
            "--help" | "-h" => {
                print_usage();
                return;
            }
            unknown => {
                eprintln!("option inconnue: {unknown}");
                print_usage();
                std::process::exit(2);
            }
        }
        index += if option == "--help" || option == "-h" {
            1
        } else {
            2
        };
    }

    if let Some(path) = rank_file {
        let observations = read_distance_observations(&path);
        let profile = SimulationProfile {
            domain: SimulationDomain::ObservableUniverse,
            resolution: 64,
            time_steps: 8,
            observable_radius_mpc: 14_000.0,
            max_entities: 10_000,
        };
        let fits = rank_builtin_models(&observations, profile).unwrap_or_else(|error| {
            eprintln!("classement impossible: {error}");
            std::process::exit(1);
        });
        println!("{{");
        println!("  \"observation_file\": \"{}\",", json_string(&path));
        println!("  \"fits\": [");
        for (index, fit) in fits.iter().enumerate() {
            let comma = if index + 1 == fits.len() { "" } else { "," };
            println!(
                "    {{\"model\": \"{}\", \"chi_squared\": {:.8}, \"rms_residual_mpc\": {:.8}}}{comma}",
                json_string(fit.model.label()),
                fit.chi_squared,
                fit.rms_residual_mpc
            );
        }
        println!("  ]");
        println!("}}");
        return;
    }

    if !custom_densities {
        let preset = model.parameters();
        omega_matter = preset.omega_matter;
        omega_radiation = preset.omega_radiation;
        omega_lambda = preset.omega_lambda;
    }

    let cosmology = CosmologicalParameters {
        h0_km_s_mpc: h0,
        omega_matter,
        omega_radiation,
        omega_lambda,
    };
    let geometry = match cosmology.geometry() {
        SpatialGeometry::Open => "open",
        SpatialGeometry::Flat => "flat",
        SpatialGeometry::Closed => "closed",
    };
    let hubble = required(cosmology.hubble_at_redshift(redshift));
    let comoving = required(cosmology.comoving_distance_mpc(redshift));
    let luminosity = required(cosmology.luminosity_distance_mpc(redshift));
    let lookback = required(cosmology.lookback_time_gyr(redshift));
    let age = cosmology.age_gyr().ok();
    let scale_factor = 1.0 / (1.0 + redshift);
    let growth = required(cosmology.linear_growth_factor(scale_factor));
    let growth_rate = required(cosmology.linear_growth_rate(scale_factor));

    println!("{{");
    println!("  \"model\": \"{}\",", model.label());
    println!("  \"geometry\": \"{geometry}\",");
    println!("  \"h0_km_s_mpc\": {h0:.8},");
    println!("  \"omega_matter\": {omega_matter:.8},");
    println!("  \"omega_radiation\": {omega_radiation:.8},");
    println!("  \"omega_lambda\": {omega_lambda:.8},");
    println!("  \"omega_curvature\": {:.8},", cosmology.omega_curvature());
    println!("  \"redshift\": {redshift:.8},");
    println!("  \"hubble_km_s_mpc\": {hubble:.8},");
    println!("  \"comoving_distance_mpc\": {comoving:.8},");
    println!("  \"luminosity_distance_mpc\": {luminosity:.8},");
    println!("  \"lookback_time_gyr\": {lookback:.8},");
    println!("  \"growth_factor\": {growth:.8},");
    println!("  \"growth_rate\": {growth_rate:.8},");
    println!(
        "  \"sigma8\": {:.8},",
        LinearPerturbationParameters::PLANCK_2018.sigma8
    );
    println!(
        "  \"scalar_spectral_index\": {:.8},",
        LinearPerturbationParameters::PLANCK_2018.scalar_spectral_index
    );
    match age {
        Some(value) => println!("  \"age_gyr\": {value:.8}"),
        None => println!("  \"age_gyr\": null"),
    }
    println!("}}");
}

fn parse(value: &str, option: &str) -> f64 {
    value.parse::<f64>().unwrap_or_else(|_| {
        eprintln!("valeur invalide pour {option}: {value}");
        std::process::exit(2);
    })
}

fn read_distance_observations(path: &str) -> Vec<DistanceObservation> {
    let content = std::fs::read_to_string(path).unwrap_or_else(|error| {
        eprintln!("lecture impossible de {path}: {error}");
        std::process::exit(1);
    });
    content
        .lines()
        .enumerate()
        .filter_map(|(line_number, line)| {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with("redshift") {
                return None;
            }
            let fields: Vec<&str> = trimmed.split(',').map(str::trim).collect();
            if fields.len() != 3 {
                eprintln!(
                    "ligne {} invalide dans {path}: trois colonnes attendues",
                    line_number + 1
                );
                std::process::exit(2);
            }
            Some(DistanceObservation {
                redshift: parse_field(fields[0], path, line_number),
                distance_mpc: parse_field(fields[1], path, line_number),
                uncertainty_mpc: parse_field(fields[2], path, line_number),
            })
        })
        .collect()
}

fn parse_field(value: &str, path: &str, line_number: usize) -> f64 {
    value.parse::<f64>().unwrap_or_else(|_| {
        eprintln!(
            "valeur invalide ligne {} dans {path}: {value}",
            line_number + 1
        );
        std::process::exit(2);
    })
}

fn json_string(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

fn parse_model(value: &str) -> UniverseModel {
    match value {
        "planck" | "planck2018" | "lcdm" => UniverseModel::PlanckLambdaCdm,
        "einstein-de-sitter" | "eds" => UniverseModel::EinsteinDeSitter,
        "milne" => UniverseModel::Milne,
        "de-sitter" | "desitter" => UniverseModel::DeSitter,
        "radiation" => UniverseModel::RadiationDominated,
        "open" => UniverseModel::OpenLambdaCdm,
        "flat" => UniverseModel::PlanckLambdaCdm,
        "closed" => UniverseModel::ClosedLambdaCdm,
        _ => {
            eprintln!("modele inconnu: {value}");
            print_usage();
            std::process::exit(2);
        }
    }
}

fn required<T>(result: Result<T, String>) -> T {
    result.unwrap_or_else(|error| {
        eprintln!("calcul cosmologique impossible: {error}");
        std::process::exit(1);
    })
}

fn print_usage() {
    println!("Usage: cosmology_cli [options]");
    println!("  --model <planck|eds|milne|desitter|radiation|open|flat|closed>");
    println!("  --z <redshift>              redshift (default: 1)");
    println!("  --h0 <km/s/Mpc>             constante de Hubble");
    println!("  --omega-m <value>           densite de matiere");
    println!("  --omega-r <value>           densite de rayonnement");
    println!("  --omega-lambda <value>      energie noire");
    println!("  --rank-file <path>          CSV: redshift,distance_mpc,uncertainty_mpc");
}
