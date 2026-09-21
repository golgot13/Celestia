//! Versioned universe configurations shared by simulation and scientific rendering.

use crate::cosmology::{
    CosmologicalParameters, LinearPerturbationParameters, SpatialGeometry, UniverseModel,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CoordinateFrame {
    Comoving,
    Proper,
    ObserverCentred,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ScaleModel {
    pub coordinate_frame: CoordinateFrame,
    pub reference_distance_mpc: f64,
    pub scene_units_per_mpc: f64,
}

impl ScaleModel {
    pub fn validate(self) -> Result<Self, String> {
        if !self.reference_distance_mpc.is_finite() || self.reference_distance_mpc <= 0.0 {
            return Err(
                "la distance de reference doit etre finie et strictement positive".to_string(),
            );
        }
        if !self.scene_units_per_mpc.is_finite() || self.scene_units_per_mpc <= 0.0 {
            return Err("l'echelle de scene doit etre finie et strictement positive".to_string());
        }
        Ok(self)
    }
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct PhysicalLawSet {
    pub cosmology: CosmologicalParameters,
    pub perturbations: LinearPerturbationParameters,
    pub gravity_multiplier: f64,
    pub luminosity_multiplier: f64,
}

impl PhysicalLawSet {
    pub fn validate(self) -> Result<Self, String> {
        self.cosmology.validate()?;
        self.perturbations.validate(self.cosmology)?;
        if !self.gravity_multiplier.is_finite() || self.gravity_multiplier <= 0.0 {
            return Err(
                "le facteur gravitationnel doit etre fini et strictement positif".to_string(),
            );
        }
        if !self.luminosity_multiplier.is_finite() || self.luminosity_multiplier <= 0.0 {
            return Err(
                "le facteur de luminosite doit etre fini et strictement positif".to_string(),
            );
        }
        Ok(self)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SimulationDomain {
    ObservableUniverse,
    CosmologicalVolume,
    TargetedObservation,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct SimulationProfile {
    pub domain: SimulationDomain,
    pub resolution: usize,
    pub time_steps: usize,
    pub observable_radius_mpc: f64,
    pub max_entities: usize,
}

impl SimulationProfile {
    pub fn validate(self) -> Result<Self, String> {
        if self.resolution == 0 || self.time_steps == 0 || self.max_entities == 0 {
            return Err(
                "la resolution, les pas temporels et le nombre d'entites doivent etre non nuls"
                    .to_string(),
            );
        }
        if !self.observable_radius_mpc.is_finite() || self.observable_radius_mpc <= 0.0 {
            return Err("le rayon observable doit etre fini et strictement positif".to_string());
        }
        Ok(self)
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct UniverseVersion {
    pub id: String,
    pub name: String,
    pub model: UniverseModel,
    pub scale: ScaleModel,
    pub physical_laws: PhysicalLawSet,
    pub simulation: SimulationProfile,
}

impl UniverseVersion {
    pub fn validate(&self) -> Result<(), String> {
        if self.id.trim().is_empty() || self.name.trim().is_empty() {
            return Err("l'identifiant et le nom de l'univers sont obligatoires".to_string());
        }
        self.scale.validate()?;
        self.physical_laws.validate()?;
        self.simulation.validate()?;
        Ok(())
    }

    pub fn geometry(&self) -> SpatialGeometry {
        self.physical_laws.cosmology.geometry()
    }

    pub fn hubble_at_redshift(&self, redshift: f64) -> Result<f64, String> {
        self.validate()?;
        self.physical_laws.cosmology.hubble_at_redshift(redshift)
    }

    pub fn comoving_distance_mpc(&self, redshift: f64) -> Result<f64, String> {
        self.validate()?;
        self.physical_laws.cosmology.comoving_distance_mpc(redshift)
    }

    pub fn simulate_observable_slice(
        &self,
        redshift_min: f64,
        redshift_max: f64,
        samples: usize,
    ) -> Result<ObservableSlice, String> {
        self.validate()?;
        if !redshift_min.is_finite()
            || !redshift_max.is_finite()
            || redshift_min < 0.0
            || redshift_max <= redshift_min
        {
            return Err("les bornes de redshift sont invalides".to_string());
        }
        if samples < 2 {
            return Err(
                "la tranche observable doit contenir au moins deux echantillons".to_string(),
            );
        }

        let step = (redshift_max - redshift_min) / (samples - 1) as f64;
        let mut points = Vec::with_capacity(samples);
        for index in 0..samples {
            let redshift = redshift_min + index as f64 * step;
            points.push(ObservablePoint {
                redshift,
                comoving_distance_mpc: self.comoving_distance_mpc(redshift)?,
                hubble_km_s_mpc: self.hubble_at_redshift(redshift)?,
            });
        }
        Ok(ObservableSlice {
            universe_id: self.id.clone(),
            structure_scale: self.physical_laws.gravity_multiplier.sqrt(),
            luminosity_scale: self.physical_laws.luminosity_multiplier,
            points,
        })
    }

    pub fn compare_distances(
        &self,
        observations: &[DistanceObservation],
    ) -> Result<ComparisonMetric, String> {
        self.validate()?;
        if observations.is_empty() {
            return Err("au moins une observation est necessaire pour la comparaison".to_string());
        }

        let mut residuals = Vec::with_capacity(observations.len());
        let mut chi_squared = 0.0;
        for observation in observations {
            if !observation.redshift.is_finite()
                || observation.redshift < 0.0
                || !observation.distance_mpc.is_finite()
                || observation.distance_mpc <= 0.0
                || !observation.uncertainty_mpc.is_finite()
                || observation.uncertainty_mpc <= 0.0
            {
                return Err("une observation de distance est invalide".to_string());
            }
            let predicted = self.comoving_distance_mpc(observation.redshift)?;
            let residual = predicted - observation.distance_mpc;
            residuals.push(residual);
            chi_squared += (residual / observation.uncertainty_mpc).powi(2);
        }

        let bias = residuals.iter().sum::<f64>() / residuals.len() as f64;
        let variance = residuals
            .iter()
            .map(|residual| (residual - bias).powi(2))
            .sum::<f64>()
            / residuals.len() as f64;
        Ok(ComparisonMetric {
            sample_count: residuals.len(),
            bias_mpc: bias,
            rms_residual_mpc: (residuals
                .iter()
                .map(|residual| residual.powi(2))
                .sum::<f64>()
                / residuals.len() as f64)
                .sqrt(),
            variance_mpc2: variance,
            chi_squared,
        })
    }

    pub fn compare_to_universe(
        &self,
        reference: &UniverseVersion,
        redshift_min: f64,
        redshift_max: f64,
        samples: usize,
    ) -> Result<ScenarioComparison, String> {
        let active_slice = self.simulate_observable_slice(redshift_min, redshift_max, samples)?;
        let reference_slice =
            reference.simulate_observable_slice(redshift_min, redshift_max, samples)?;
        let residuals: Vec<f64> = active_slice
            .points
            .iter()
            .zip(reference_slice.points.iter())
            .map(|(active, baseline)| active.comoving_distance_mpc - baseline.comoving_distance_mpc)
            .collect();
        let mean_residual = residuals.iter().sum::<f64>() / residuals.len() as f64;
        let rms_residual = (residuals
            .iter()
            .map(|residual| residual.powi(2))
            .sum::<f64>()
            / residuals.len() as f64)
            .sqrt();
        Ok(ScenarioComparison {
            active_universe_id: self.id.clone(),
            reference_universe_id: reference.id.clone(),
            sample_count: residuals.len(),
            mean_comoving_distance_delta_mpc: mean_residual,
            rms_comoving_distance_delta_mpc: rms_residual,
            max_absolute_comoving_distance_delta_mpc: residuals
                .iter()
                .map(|residual| residual.abs())
                .fold(0.0, f64::max),
        })
    }
}

pub fn rank_builtin_models(
    observations: &[DistanceObservation],
    simulation: SimulationProfile,
) -> Result<Vec<ModelFit>, String> {
    if observations.is_empty() {
        return Err("au moins une observation est necessaire pour classer les modeles".to_string());
    }
    simulation.validate()?;

    let mut fits = UniverseModel::ALL
        .into_iter()
        .map(|model| {
            let universe = UniverseVersion::from_model(model, simulation);
            let metric = universe.compare_distances(observations)?;
            Ok(ModelFit {
                model,
                universe_id: universe.id,
                chi_squared: metric.chi_squared,
                rms_residual_mpc: metric.rms_residual_mpc,
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    fits.sort_by(|left, right| {
        left.chi_squared
            .partial_cmp(&right.chi_squared)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    Ok(fits)
}

#[derive(Clone, Debug, PartialEq)]
pub struct ObservablePoint {
    pub redshift: f64,
    pub comoving_distance_mpc: f64,
    pub hubble_km_s_mpc: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ObservableSlice {
    pub universe_id: String,
    pub structure_scale: f64,
    pub luminosity_scale: f64,
    pub points: Vec<ObservablePoint>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct DistanceObservation {
    pub redshift: f64,
    pub distance_mpc: f64,
    pub uncertainty_mpc: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ComparisonMetric {
    pub sample_count: usize,
    pub bias_mpc: f64,
    pub rms_residual_mpc: f64,
    pub variance_mpc2: f64,
    pub chi_squared: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ScenarioComparison {
    pub active_universe_id: String,
    pub reference_universe_id: String,
    pub sample_count: usize,
    pub mean_comoving_distance_delta_mpc: f64,
    pub rms_comoving_distance_delta_mpc: f64,
    pub max_absolute_comoving_distance_delta_mpc: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ModelFit {
    pub model: UniverseModel,
    pub universe_id: String,
    pub chi_squared: f64,
    pub rms_residual_mpc: f64,
}

impl UniverseVersion {
    pub fn from_model(model: UniverseModel, simulation: SimulationProfile) -> Self {
        let cosmology = model.parameters();
        let omega_baryon = LinearPerturbationParameters::PLANCK_2018
            .omega_baryon
            .min(cosmology.omega_matter);
        let omega_neutrino = LinearPerturbationParameters::PLANCK_2018
            .omega_neutrino
            .min((cosmology.omega_matter - omega_baryon).max(0.0));
        Self {
            id: format!("{:?}", model).to_lowercase(),
            name: model.label().to_string(),
            model,
            scale: ScaleModel {
                coordinate_frame: CoordinateFrame::Comoving,
                reference_distance_mpc: 1.0,
                scene_units_per_mpc: 1.0,
            },
            physical_laws: PhysicalLawSet {
                cosmology,
                perturbations: LinearPerturbationParameters {
                    omega_baryon,
                    omega_neutrino,
                    ..LinearPerturbationParameters::PLANCK_2018
                },
                gravity_multiplier: 1.0,
                luminosity_multiplier: 1.0,
            },
            simulation,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile() -> SimulationProfile {
        SimulationProfile {
            domain: SimulationDomain::ObservableUniverse,
            resolution: 64,
            time_steps: 8,
            observable_radius_mpc: 14_000.0,
            max_entities: 10_000,
        }
    }

    #[test]
    fn version_from_model_is_valid() {
        let universe = UniverseVersion::from_model(UniverseModel::PlanckLambdaCdm, profile());
        assert!(universe.validate().is_ok());
        assert_eq!(universe.geometry(), SpatialGeometry::Flat);
    }

    #[test]
    fn every_builtin_model_has_valid_default_perturbations() {
        for model in UniverseModel::ALL {
            assert!(
                UniverseVersion::from_model(model, profile())
                    .validate()
                    .is_ok(),
                "invalid default parameters for {model:?}"
            );
        }
    }

    #[test]
    fn invalid_scale_is_rejected() {
        let mut universe = UniverseVersion::from_model(UniverseModel::Milne, profile());
        universe.scale.scene_units_per_mpc = 0.0;
        assert!(universe.validate().is_err());
    }

    #[test]
    fn version_keeps_cosmology_calculations_authoritative() {
        let universe = UniverseVersion::from_model(UniverseModel::PlanckLambdaCdm, profile());
        let direct = universe
            .physical_laws
            .cosmology
            .hubble_at_redshift(1.0)
            .unwrap();
        assert_eq!(universe.hubble_at_redshift(1.0).unwrap(), direct);
    }

    #[test]
    fn observable_slice_uses_the_active_universe() {
        let universe = UniverseVersion::from_model(UniverseModel::PlanckLambdaCdm, profile());
        let slice = universe.simulate_observable_slice(0.0, 1.0, 5).unwrap();
        assert_eq!(slice.universe_id, universe.id);
        assert_eq!(slice.structure_scale, 1.0);
        assert_eq!(slice.luminosity_scale, 1.0);
        assert_eq!(slice.points.len(), 5);
        assert_eq!(slice.points[0].comoving_distance_mpc, 0.0);
        assert!(slice.points[4].comoving_distance_mpc > 0.0);
    }

    #[test]
    fn observable_slice_preserves_modified_law_scales() {
        let mut universe = UniverseVersion::from_model(UniverseModel::PlanckLambdaCdm, profile());
        universe.physical_laws.gravity_multiplier = 4.0;
        universe.physical_laws.luminosity_multiplier = 2.0;
        let slice = universe.simulate_observable_slice(0.0, 1.0, 3).unwrap();
        assert_eq!(slice.structure_scale, 2.0);
        assert_eq!(slice.luminosity_scale, 2.0);
    }

    #[test]
    fn comparison_reports_zero_residual_for_model_generated_observation() {
        let universe = UniverseVersion::from_model(UniverseModel::PlanckLambdaCdm, profile());
        let distance = universe.comoving_distance_mpc(0.5).unwrap();
        let metric = universe
            .compare_distances(&[DistanceObservation {
                redshift: 0.5,
                distance_mpc: distance,
                uncertainty_mpc: 1.0,
            }])
            .unwrap();
        assert_eq!(metric.sample_count, 1);
        assert!(metric.rms_residual_mpc.abs() < 1.0e-10);
        assert!(metric.chi_squared.abs() < 1.0e-20);
    }

    #[test]
    fn scenario_comparison_reports_model_distance_delta() {
        let planck = UniverseVersion::from_model(UniverseModel::PlanckLambdaCdm, profile());
        let open = UniverseVersion::from_model(UniverseModel::OpenLambdaCdm, profile());
        let comparison = open.compare_to_universe(&planck, 0.0, 1.0, 5).unwrap();
        assert_eq!(comparison.sample_count, 5);
        assert_eq!(comparison.active_universe_id, open.id);
        assert!(comparison.rms_comoving_distance_delta_mpc > 0.0);
    }

    #[test]
    fn model_ranking_prefers_the_model_that_generated_observations() {
        let simulation = profile();
        let reference = UniverseVersion::from_model(UniverseModel::Milne, simulation);
        let observations = [DistanceObservation {
            redshift: 0.5,
            distance_mpc: reference.comoving_distance_mpc(0.5).unwrap(),
            uncertainty_mpc: 1.0,
        }];
        let fits = rank_builtin_models(&observations, simulation).unwrap();
        assert_eq!(fits.first().unwrap().model, UniverseModel::Milne);
        assert!(fits.first().unwrap().chi_squared.abs() < 1.0e-20);
    }

    #[test]
    fn model_ranking_rejects_invalid_simulation_profile() {
        let mut simulation = profile();
        simulation.resolution = 0;
        let observations = [DistanceObservation {
            redshift: 0.5,
            distance_mpc: 1_000.0,
            uncertainty_mpc: 10.0,
        }];
        assert!(rank_builtin_models(&observations, simulation).is_err());
    }
}
