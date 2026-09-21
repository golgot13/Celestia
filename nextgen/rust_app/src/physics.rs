//! Physical interaction primitives spanning classical particles to compact objects.
//!
//! The exposed channels are restricted to laws with an explicit, testable domain of
//! validity. Quantum chromodynamics, electroweak field theory and bound-state QED are
//! intentionally not approximated here. Black-hole observables use analytic
//! Schwarzschild/Kerr results.

use crate::nbody::{GRAVITATIONAL_CONSTANT, SPEED_OF_LIGHT};

pub const COULOMB_CONSTANT_N_M2_C2: f64 = 8.987_551_792_3e9;
pub const REDUCED_PLANCK_CONSTANT_J_S: f64 = 1.054_571_817e-34;
pub const BOLTZMANN_CONSTANT_J_K: f64 = 1.380_649e-23;
pub const SOLAR_MASS_KG: f64 = 1.988_47e30;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PhysicsScale {
    Subatomic,
    Atomic,
    Macroscopic,
    Stellar,
    Cosmological,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InteractionChannel {
    Gravity,
    Electromagnetism,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ChargedParticle {
    pub mass_kg: f64,
    pub charge_c: f64,
    pub position_m: [f64; 3],
    pub velocity_m_s: [f64; 3],
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ForceVector {
    pub gravity_n: [f64; 3],
    pub electric_n: [f64; 3],
    pub magnetic_n: [f64; 3],
}

impl ForceVector {
    pub fn total(self) -> [f64; 3] {
        [
            self.gravity_n[0] + self.electric_n[0] + self.magnetic_n[0],
            self.gravity_n[1] + self.electric_n[1] + self.magnetic_n[1],
            self.gravity_n[2] + self.electric_n[2] + self.magnetic_n[2],
        ]
    }
}

pub fn classical_pair_force(
    first: ChargedParticle,
    second: ChargedParticle,
    magnetic_field_t: [f64; 3],
) -> Result<ForceVector, String> {
    validate_particle(first)?;
    validate_particle(second)?;
    if !magnetic_field_t.iter().all(|value| value.is_finite()) {
        return Err("le champ magnetique doit etre fini".to_string());
    }

    let displacement = subtract(second.position_m, first.position_m);
    let distance_sq = dot(displacement, displacement);
    if distance_sq <= f64::EPSILON {
        return Err("les particules doivent avoir des positions distinctes".to_string());
    }
    let distance = distance_sq.sqrt();
    let direction = scale(displacement, 1.0 / distance);

    let gravity = scale(direction, GRAVITATIONAL_CONSTANT * first.mass_kg * second.mass_kg / distance_sq);
    let electric = scale(direction, COULOMB_CONSTANT_N_M2_C2 * first.charge_c * second.charge_c / distance_sq);
    let relative_velocity = subtract(second.velocity_m_s, first.velocity_m_s);
    let magnetic = scale(
        cross(relative_velocity, magnetic_field_t),
        0.5 * (first.charge_c - second.charge_c),
    );

    Ok(ForceVector {
        gravity_n: gravity,
        electric_n: electric,
        magnetic_n: magnetic,
    })
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BlackHoleObservables {
    pub schwarzschild_radius_m: f64,
    pub kerr_outer_horizon_radius_m: f64,
    pub innermost_stable_circular_orbit_m: f64,
    pub hawking_temperature_k: f64,
    pub evaporation_time_s: f64,
}

pub fn black_hole_observables(mass_kg: f64, dimensionless_spin: f64) -> Result<BlackHoleObservables, String> {
    if !mass_kg.is_finite() || mass_kg <= 0.0 {
        return Err("la masse du trou noir doit etre strictement positive".to_string());
    }
    if !dimensionless_spin.is_finite() || dimensionless_spin.abs() > 1.0 {
        return Err("le spin de Kerr doit etre compris entre -1 et 1".to_string());
    }

    let gravitational_radius = GRAVITATIONAL_CONSTANT * mass_kg / SPEED_OF_LIGHT.powi(2);
    let spin_abs = dimensionless_spin.abs();
    let horizon = gravitational_radius * (1.0 + (1.0 - spin_abs * spin_abs).sqrt());
    let schwarzschild = 2.0 * gravitational_radius;
    let z1 = 1.0 + (1.0 - spin_abs * spin_abs).cbrt()
        * ((1.0 + spin_abs).cbrt() + (1.0 - spin_abs).cbrt());
    let z2 = (3.0 * spin_abs * spin_abs + z1 * z1).sqrt();
    let sign = if dimensionless_spin >= 0.0 { 1.0 } else { -1.0 };
    let risco = 3.0 + z2 - sign * ((3.0 - z1) * (3.0 + z1 + 2.0 * z2)).sqrt();
    let isco = gravitational_radius * risco;
    let hawking = REDUCED_PLANCK_CONSTANT_J_S * SPEED_OF_LIGHT.powi(3)
        / (8.0 * std::f64::consts::PI * GRAVITATIONAL_CONSTANT * BOLTZMANN_CONSTANT_J_K * mass_kg);
    let evaporation = 5120.0 * std::f64::consts::PI * GRAVITATIONAL_CONSTANT.powi(2)
        * mass_kg.powi(3)
        / (REDUCED_PLANCK_CONSTANT_J_S * SPEED_OF_LIGHT.powi(4));

    Ok(BlackHoleObservables {
        schwarzschild_radius_m: schwarzschild,
        kerr_outer_horizon_radius_m: horizon,
        innermost_stable_circular_orbit_m: isco,
        hawking_temperature_k: hawking,
        evaporation_time_s: evaporation,
    })
}

fn validate_particle(particle: ChargedParticle) -> Result<(), String> {
    if !particle.mass_kg.is_finite() || particle.mass_kg <= 0.0
        || !particle.charge_c.is_finite()
        || !particle.position_m.iter().all(|value| value.is_finite())
        || !particle.velocity_m_s.iter().all(|value| value.is_finite())
    {
        return Err("etat de particule invalide".to_string());
    }
    Ok(())
}

fn dot(first: [f64; 3], second: [f64; 3]) -> f64 {
    first[0] * second[0] + first[1] * second[1] + first[2] * second[2]
}

fn subtract(first: [f64; 3], second: [f64; 3]) -> [f64; 3] {
    [first[0] - second[0], first[1] - second[1], first[2] - second[2]]
}

fn scale(vector: [f64; 3], factor: f64) -> [f64; 3] {
    [vector[0] * factor, vector[1] * factor, vector[2] * factor]
}

fn cross(first: [f64; 3], second: [f64; 3]) -> [f64; 3] {
    [
        first[1] * second[2] - first[2] * second[1],
        first[2] * second[0] - first[0] * second[2],
        first[0] * second[1] - first[1] * second[0],
    ]
}

#[cfg(test)]
mod tests {
    use super::{black_hole_observables, classical_pair_force, ChargedParticle};

    #[test]
    fn coulomb_force_reverses_for_opposite_charges() {
        let positive = ChargedParticle {
            mass_kg: 1.0,
            charge_c: 1.0,
            position_m: [0.0, 0.0, 0.0],
            velocity_m_s: [0.0; 3],
        };
        let negative = ChargedParticle { charge_c: -1.0, position_m: [1.0, 0.0, 0.0], ..positive };
        let force = classical_pair_force(positive, negative, [0.0; 3]).unwrap();
        assert!(force.electric_n[0] < 0.0);
    }

    #[test]
    fn solar_mass_black_hole_has_expected_scale() {
        let observables = black_hole_observables(super::SOLAR_MASS_KG, 0.0).unwrap();
        assert!((observables.schwarzschild_radius_m - 2953.0).abs() < 5.0);
        assert!(observables.hawking_temperature_k > 0.0);
        assert!(observables.evaporation_time_s > 1.0e60);
    }

}
