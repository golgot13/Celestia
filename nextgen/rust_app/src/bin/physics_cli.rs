use observatory_core::{black_hole_observables, physics::SOLAR_MASS_KG};

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mut mass_solar = 10.0_f64;
    let mut spin = 0.0_f64;
    let mut index = 0;
    while index < args.len() {
        let value = || args.get(index + 1).unwrap_or_else(|| {
            eprintln!("valeur manquante apres {}", args[index]);
            std::process::exit(2);
        });
        match args[index].as_str() {
            "--mass-solar" => mass_solar = parse(value(), "--mass-solar"),
            "--spin" => spin = parse(value(), "--spin"),
            "--help" | "-h" => {
                println!("Usage: physics_cli --mass-solar <M> --spin <-1..1>");
                return;
            }
            option => {
                eprintln!("option inconnue: {option}");
                std::process::exit(2);
            }
        }
        index += 2;
    }

    let values = black_hole_observables(mass_solar * SOLAR_MASS_KG, spin).unwrap_or_else(|error| {
        eprintln!("parametres invalides: {error}");
        std::process::exit(1);
    });
    println!("{{");
    println!("  \"mass_solar\": {mass_solar:.8},");
    println!("  \"dimensionless_spin\": {spin:.8},");
    println!("  \"schwarzschild_radius_m\": {:.8e},", values.schwarzschild_radius_m);
    println!("  \"kerr_outer_horizon_radius_m\": {:.8e},", values.kerr_outer_horizon_radius_m);
    println!("  \"isco_radius_m\": {:.8e},", values.innermost_stable_circular_orbit_m);
    println!("  \"hawking_temperature_k\": {:.8e},", values.hawking_temperature_k);
    println!("  \"evaporation_time_s\": {:.8}", values.evaporation_time_s);
    println!("}}");
}

fn parse(value: &str, option: &str) -> f64 {
    value.parse::<f64>().unwrap_or_else(|_| {
        eprintln!("valeur invalide pour {option}: {value}");
        std::process::exit(2);
    })
}
