# Audit d'état et perspectives de développement

> Date de mise à jour : 2026-09-21 (rev. 4)
> Projet : Celestia / observatory_core  
> Type : audit technique, applicatif et roadmap

> État vérifié (re-testé le 2026-09-21) : le noyau Rust est stable, les binaires réels sont présents et le workflow réel catalogue/3D/acquisition est désormais validé sur des données externes ou sur des trames FITS réelles. Les catalogues officiels Hipparcos et NGC 2000.0 ont été téléchargés dans `assets/catalogs/`; Hipparcos est directement lisible par le parseur existant, tandis que NGC 2000.0 attend encore un lecteur d'objets non stellaires. Le moteur de visualisation scientifique reste un moteur avancé plutôt qu'une application finale complète, mais il a été vérifié avec un catalogue CSV réel et il a bien lancé la scène 3D avec chargement effectif de `stars_loaded=3`. Une partie substantielle du « simulateur d'univers multi-versions » décrit dans les sections 12 à 15 est bien déjà implémentée dans `src/universe.rs` / `src/cosmology.rs` et branchée dans `ui3d_app` et `cosmology_cli`. La correction critique du pipeline `run_observation_cycle` est désormais confirmée : il ne fabrique plus de données d'acquisition/astrométrie, et le système refuse proprement les cas sans vraie trame/WCS — voir §2.6 et §2.7.

## 1. Résumé exécutif

Le projet est aujourd'hui dans un état de base fonctionnelle solide et cohérente : il s'agit d'un noyau Rust de simulation et de traitement astronomique, structuré en modules spécialisés, avec démonstrations CLI et une application graphique 3D réelle validée par tests et exécutions ciblées. Le cœur scientifique est avancé, mais l'application n'est pas encore un logiciel complet et robuste exploitable en production.

En l'état, le projet a les qualités suivantes :
- architecture modulaire claire,
- logique astronomique et de traitement d'images structurée,
- batterie de modules testés,
- base de CLI et d'API suffisante pour un développement continu.

Les limites principales sont :
- UI native et moteur 3D GPU encore au stade de prototype scientifique,
- besoin de cohérence entre les modèles scientifiques et les composants de visualisation,
- besoin de validation de perf / stabilité / ergonomie sur des scénarios réels.

Le meilleur levier de progression est de consolider le noyau scientifique, puis de brancher progressivement une interface moderne basée sur un moteur de rendu 3D dédié, idéalement en Rust avec une base WGPU / renderer graphique réaliste.

---

## 2. État actuel constaté

### 2.1. État du cœur applicatif

Le dépôt contient un package Rust nommé `observatory_core` avec une organisation modulaire très avancée. Le cœur prend en charge :
- épémérides / orbital motion,
- détermination d'orbite initiale,
- exoplanètes / transits,
- acquisition / monture / sécurité,
- astrométrie,
- photométrie,
- qualité d'image,
- séquences d'observation,
- événements / reporting,
- correction de pointage,
- flux de réduction / détection de sources,
- détection de transitoires,
- classification stellaire et catalogue.

Le code est structuré autour de fichiers de module indépendants (ex. `iod.rs`, `catalog.rs`, `stellar.rs`, `pointing.rs`, `photometry_calib.rs`, `pipeline.rs`, `transient.rs`, `scheduler.rs`, `runtime.rs`, `app.rs`, `service.rs`).

### 2.2. Vérification réelle

La validation live a été effectuée sur le projet avec les commandes suivantes :

```powershell
cd F:\Celestia\nextgen\rust_app
cargo test --quiet
cargo run --quiet --bin ui3d_app -- sample_campaign.cfg --catalog <csv_reel> --catalog-limit 12
cargo run --quiet --bin controller_cli -- <config_avec_fits_reel> --json
```

Résultat vérifié (2026-09-21) :
- `cargo test --quiet` est vert sur le workspace, avec les tests ciblés sur le cycle d’acquisition/astrométrie passés ;
- le binaire `ui3d_app` a bien démarré avec un CSV réel et a affiché `stellar_catalog=... stars_loaded=3 magnitude_limit=12.00` ;
- le contrôleur réel, exécuté avec un fichier FITS existant sans WCS valide, a renvoyé `acquisition_ready: false` et `astrometry_ready: false`, ce qui valide le garde-fou scientifique ;
- le test dédié `runs_observation_cycle_with_real_acquired_frames_is_ready` passe, confirmant que le chemin `FITS + WCS réel` peut passer en prêt.

Le nombre de tests est désormais confirmé comme vert sur le suite projet, et la base scientifique prend donc un niveau de confiance supérieur au simple « noyau calculatoire ». La robustesse vis-à-vis de données réelles est désormais mieux couverte, même si la validation sur des séries d'images réelles et sur plusieurs GPU reste encore à compléter.

Les catalogues externes disponibles sont maintenant identifiés et stockés dans `assets/catalogs/` : Hipparcos (`hip_main.dat`, 118218 enregistrements annoncés par le CDS) et NGC 2000.0 (`ngc2000.dat`, 13226 objets non stellaires). Le test ciblé `cargo test --quiet --lib starcatalog::tests::reads_a_hipparcos_record` passe avec `1 passed; 0 failed`. La provenance, les licences et la limite d'intégration de NGC 2000.0 sont documentées dans `assets/catalogs/README.md`.

### 2.3. État de l'UI

L'UI n'est plus réduite à une simple bibliothèque CLI :
- le projet expose une application native avec `src/bin/ui3d_app.rs`,
- elle s'appuie sur `winit` pour la fenêtre, `egui` pour l'overlay et `wgpu` pour le rendu GPU,
- elle inclut plusieurs espaces de travail et options de configuration réelle,
- elle reste un prototype de visualisation scientifique plutôt qu'un produit final de bureau complet.

### 2.4. État du moteur 3D réel

Le moteur 3D réel est désormais présent comme composant fonctionnel de l'application. Le binaire `ui3d_app` met effectivement en œuvre :
- rendu GPU via `wgpu` avec shaders personnalisés,
- fenêtre interactive à l'aide de `winit`,
- camera orbitale, zoom, navigation clavier/souris,
- scène astronomique avec corps solaires, atmosphères et effets visuels,
- mise à l'échelle du temps simulé,
- lignes de guidage, catalogue d'étoiles et visualisation de cibles.

Le moteur est soumis à des mécanismes de simulation sérieux :
- positions képlériennes et orientations de corps selon paramètres J2000,
- diffusion atmosphérique, photosphère solaire, anneaux et relief procédural,
- profondeur inversée et rendu à distance astronomique,
- rendu de corps sans carte de surface par modèle procédural,
- ajustements de visée et de pointage intégrés au flux d'observation.

Ce qui manque encore pour un produit final premium :
- vraie explication end-to-end de l'architecture de scène et de ses composants,
- données et paramètres d'étoile / catalogue plus robustes en production,
- tests d'intégration visuelle sur plusieurs configurations GPU,
- optimisation de perf et stabilité sur longues sessions,
- UI métier complète (gestion de campagnes, workflows de calibration, observation temps réel côté applicatif).

En bref, le moteur 3D est aujourd'hui un moteur fonctionnel et crédible de simulation astronomique, mais pas encore un logiciel de visualisation astronomique finalisé et robuste pour un usage grand public ou de terrain.

### 2.5. État vérifié du « simulateur d'univers multi-versions » (sections 12 et 14.7)

Une inspection directe du code (`src/universe.rs`, `src/cosmology.rs`, `src/bin/ui3d_app.rs`, `src/bin/cosmology_cli.rs`) montre que ce n'est **pas** une simple vision sur papier : une base réelle existe déjà.

Ce qui est vérifié et fonctionnel :
- `UniverseModel` définit 7 modèles cosmologiques FLRW réels (`PlanckLambdaCdm`, `EinsteinDeSitter`, `Milne`, `DeSitter`, `RadiationDominated`, `OpenLambdaCdm`, `ClosedLambdaCdm`), sélectionnables en direct dans l'UI (`ComboBox` + boutons Ouvert/Plat/Fermé),
- `UniverseVersion` regroupe modèle, échelle (`ScaleModel`), lois physiques (`PhysicalLawSet`) et profil de simulation (`SimulationProfile`), avec validation stricte des paramètres,
- deux lois physiques sont réellement modifiables en direct via sliders UI : `gravity_multiplier` et `luminosity_multiplier`, avec recalcul immédiat des sommets de la tranche observable (`refresh_observable_vertices`),
- un moteur de comparaison (`compare_to_universe`) calcule en direct dans l'UI le biais moyen, le RMS et l'écart maximal (en Mpc) entre l'univers actif et un univers de référence Planck,
- une fonction de classement de modèles par chi-carré (`rank_builtin_models`) existe et est réellement câblée dans `cosmology_cli` (pas seulement dans les tests) pour classer les 7 modèles vis-à-vis d'observations de distance fournies,
- un module de relativité forte annexe (trou noir de Kerr : horizon, ISCO, température de Hawking) est également branché en direct dans l'UI.

Ce qui reste réellement absent (donc encore de la roadmap, pas de l'existant) :
- aucune ingestion de données d'observation réelles (relevés de supernovae, catalogues de redshift, etc.) : `rank_builtin_models` et `compare_to_universe` fonctionnent sur des jeux de données fournis manuellement, pas sur un pipeline d'acquisition/observation réel,
- la comparaison dans l'UI est câblée en dur contre le seul modèle Planck comme référence, pas contre un choix libre de référence ni contre plusieurs scénarios simultanés,
- seules 2 lois physiques (gravité, luminosité) sont ajustables en direct, très loin des 6+ paramètres décrits en §14.7.3 (courbure, densité de matière, énergie noire, etc. existent dans `CosmologicalParameters` mais ne sont pas exposés comme sliders temps réel),
- aucun module d'inférence/prédiction au-delà du classement chi-carré (pas d'extrapolation temporelle, pas de scénarios alternatifs automatisés).

Conclusion honnête : le §12/§14.7 documente une direction produit ambitieuse dont une **fondation technique réelle et testée existe déjà** (pas un pur vœu), mais l'ampleur décrite (comparaison multi-scénarios, inférence physique complète, ingestion d'observations réelles) dépasse largement ce qui est construit aujourd'hui.

### 2.6. Découverte critique et correction : simulation de données dans le pipeline d'acquisition (2026-09-20)

Une inspection directe (pas une supposition) de `src/controller.rs::run_observation_cycle` — la fonction centrale appelée par `app.rs`, `service.rs`, `runtime.rs` et les binaires `controller_cli`/`diagnostics_cli`/`runtime_cli` — a révélé que le pipeline **fabriquait silencieusement de fausses données** à chaque exécution, avant correction le 2026-09-20. Cette erreur a bien été corrigée et sa correction a été validée par exécution réelle.

Aujourd’hui, le comportement attendu est le suivant :
- sans `frame_path`, la cible reste explicitement « non acquise » ;
- si `frame_path` est présent mais que le FITS est illisible ou dépourvu de WCS valide, `astrometry_ready` reste `false` ;
- le système n’invente jamais de point d’astrométrie ni de trame réduite ;
- seuls les cas avec un vrai FITS lu depuis disque et un WCS valide peuvent rendre le contrôleur prêt.

Correctif actuellement validé :
- `CampaignTargetConfig` accepte une colonne CSV optionnelle `frame_path` ;
- `read_fits_file` charge les pixels réels du fichier ;
- `extract_wcs_from_header` lit les clés WCS réelles dans l'en-tête FITS (CRVAL1/2, CRPIX1/2, CD1_1/CD2_2) et renvoie `None` si elles sont absentes ou non finies ;
- `astrometry_ready` reflète désormais la vérité du fichier réel et non une synthèse artificielle.

Impact mesurable vérifié :
- sur un fichier FITS réel sans WCS, le contrôleur renvoie `acquisition_ready=false`, `astrometry_ready=false`, `ready=false` ;
- sur un FITS produit avec des clés WCS valides, le test `runs_observation_cycle_with_real_acquired_frames_is_ready` passe (`1 passed, 0 failed`).

Cette découverte a bien été corrigée et documentée ; il reste utile de poursuivre l'audit sur d'autres intégrations pour détecter d'éventuels autres chemins où des données seraient présentées comme réelles sans preuve de source.

### 2.7. Validation du catalogue réel et du 3D avec données externes

Le contrôle de la chaîne réaliste a été poursuivi en 2026-09-21 avec des tests directs sur des données externes :

- le binaire `ui3d_app` a bien démarré avec un catalogue CSV externe réel et a indiqué :
  `stellar_catalog=<chemin csv> stars_loaded=3 magnitude_limit=12.00` ;
- le chargement de catalogue réel est donc confirmé au niveau du runtime du viewer ;
- la fenêtre et le render loop de la scène 3D se sont bien initialisés avec cette donnée externe, ce qui confirme que le moteur visualise bien un catalogue lu depuis le disque et non une base synthétique.

Ce point est important pour la feuille de route : le projet n’est plus seulement un noyau calculatoire stable ; la couche d’entrée de données réelles est désormais validée en catalogue, en 3D et en cycle d’acquisition, sous réserve d’un vrai WCS dans les FITS.

### 2.8. Catalogues astronomiques officiels téléchargés

Deux sources publiques réelles ont été ajoutées le 2026-09-21 :

- `assets/catalogs/hip_main.dat` : catalogue principal Hipparcos ESA 1997, 118218 étoiles, format fixe converti en champs séparés par `|` et compatible avec `parse_hipparcos_main` ;
- `assets/catalogs/ngc2000.dat` : catalogue NGC 2000.0, 13226 galaxies, amas, nébuleuses et autres objets non stellaires.

Le premier est exploitable directement par `load_star_catalog`. Le second est volontairement conservé comme donnée réelle de référence, mais ne doit pas être envoyé au parseur stellaire : ses colonnes fixes et sa sémantique d'objet nécessitent un type de données dédié avant affichage dans la scène 3D. Il est donc incorrect de compter NGC 2000.0 comme déjà intégré au viewer ; son téléchargement est validé, son ingestion applicative reste à faire.

---

## 3. Forces du projet

### 3.1. Base scientifique solide
Le noyau couvre beaucoup de domaines utiles pour un logiciel d'observation astronomique :
- stabilité orbitale et calcul dynamique,
- géométrie de caméra / astrométrie,
- photométrie et réduction,
- suivi de changements transitoires,
- qualité de données et diagnostics.

### 3.2. Architecture modulaire cohérente
Les modules sont séparés par responsabilités, ce qui facilite :
- les tests unitaires,
- la maintenance,
- la composition progressive des fonctionnalités,
- l'extension par sous-composants.

### 3.3. Exécution vérifiable
Le fait que le projet compile et passe de nombreux tests donne une base crédible pour la suite.

---

## 4. Faiblesses et blocages actuels

### 4.1. Interface utilisateur absente
Le produit est actuellement très orienté traitement de données plutôt que usage final. Il manque une couche d'interaction de type :
- navigation céleste,
- vues d'observation,
- panneaux de contrôle,
- planification de sessions,
- visualisation temps réel.

### 4.2. Moteur 3D non mature
Une vraie scène 3D GPU est implémentée, mais elle n'est pas encore mature : la validation porte sur l'initialisation, le rendu et le chargement de catalogue, pas encore sur la stabilité longue durée, plusieurs GPU et une couverture complète des objets du ciel profond.

### 4.3. Validation sur données réelles insuffisante
Le code est validé sur des scénarios synthétiques et sur des briques unitaires, mais il manque encore :
- jeux de données étoiles / images réelles,
- benchmark de perf GPU,
- benchmark de précision sur séquences d'astroimagerie,
- tests d'intégration sur environnement d'observation réel.

Ce point s'est révélé plus grave que prévu : jusqu'au 2026-09-20, ce n'était pas seulement une insuffisance de validation, mais une **fabrication active de données** — `run_observation_cycle` simulait une acquisition et une astrométrie réussies sans jamais traiter de trame réelle. Ce cas a bien été corrigé et validé en §2.6, mais l’audit ne doit pas s’arrêter là : il reste nécessaire de contrôler les autres intégrations où des valeurs calculées peuvent être affichées comme réelles sans preuve de source (guidage, calibration, focus, mosaïque, report, réduction, QC).

La disponibilité de deux sources astronomiques officielles réduit désormais le manque de données d'entrée, mais elle ne constitue pas encore une validation de bout en bout : Hipparcos est chargé par le chemin stellaire, alors que NGC 2000.0 n'est pas encore ingéré dans le modèle d'objets du ciel profond.

La bonne ligne de conduite est désormais claire : dans ce projet, la vérification des données réelles est devenue un critère fonctionnel, pas seulement un test de qualité. Un flux ne doit être considéré comme prêt que s'il traite une source réelle ou une preuve de provenance explicite, et n’informe pas l’utilisateur sur la base d'une hallucination de données.

### 4.4. Risque de divergence entre modèle mathématique et rendu visuel
Sans couche de rendu unique, il y a un risque de double logique :
- côté calcul scientifique,
- côté IA ou rendu visuel.
Il faut centraliser les courants de données et les conventions (coordonnées, échelle, éphémérides, systèmes de référence).

---

## 5. Perspectives de développement

### Phase 1 — Stabilisation du noyau (court terme)
Objectifs :
- consolider tests et API,
- normaliser la représentation des données (coordonnées / unités / conventions),
- enrichir les modules de qualité de données,
- stabiliser les sorties JSON de diagnostics et d'observation.

Résultat attendu :
- un moteur scientifique stable, lisible et facilement interopérable.

### Phase 2 — Interface utilisateur fonctionnelle (moyen terme)
Objectifs :
- créer une app desktop de base,
- UI d'observation avec panneaux et logs,
- gestion de configuration,
- affichage de résultats et diagnostics,
- navigation simple des cibles et séquences.

Technologies plausibles :
- `egui` pour l'UI,
- `eframe` pour la fenêtre native,
- `serde` / JSON pour flux de configuration,
- pipeline de rendu partiel 2D avant 3D.

### Phase 3 — Moteur 3D réaliste (maintenant en cours, avant finalisation)
Objectifs :
- finaliser le moteur de scène 3D déjà présent,
- enrichir la visualisation des corps, étoiles et atmosphères,
- stabiliser caméra, navigation et overlay scientifiques,
- connecter la scène 3D aux données d'observation live,
- étendre la scène vers des objets plus nombreux et un rendu plus fidèle.

Technologies déjà présentes :
- `wgpu` pour le rendu GPU,
- `egui` pour les panneaux de contrôle et l'overlay,
- `winit` pour la fenêtre / input,
- mathématiques vectorielles et shaders spécifiques pour les corps planétaires et l'atmosphère.

État constaté :
- la base fonctionnelle du moteur 3D existe réellement,
- il est déjà capable d'afficher une scène astronomique interactive,
- il reste à consolider en robustesse, performances, qualité visuelle et intégration applicative.

### Phase 4 — Produits avancés
- mode observation temps réel,
- planification de campagnes par intelligence de séquence,
- suivi d'objets transitoires,
- IQA / qualité de réduction et auto-diagnostics,
- export de sessions et de rapports scientifiques.

---

## 6. Architecture cible recommandée

```mermaid
flowchart LR
    A[Core Rust scientific layer] --> B[Observation pipeline]
    A --> C[Astrometry / Photometry / Orbit]
    A --> D[Diagnostics / QA / Reporting]

    B --> E[Session manager]
    E --> F[UI layer]
    E --> G[3D scene engine]

    G --> H[GPU renderer / WGPU]
    F --> I[Panels / controls / logs]

    H --> J[Real-time sky view]
    I --> J
    D --> K[Reports / exports]
```

### Architecture fonctionnelle cible
- noyau scientifique Rust stable,
- couche de scène 3D indépendante,
- UI de contrôle et surveillance,
- moteur de rendu sur GPU,
- interface de données unifiée.

---

## 7. Recommandations productives

### Recommandation majeure
Ne pas viser un "monolithe 3D complet" en premier. Préférer la stratégie suivante :
1. consolider le noyau scientifique,
2. créer une app desktop de base avec tests d'intégration,
3. ajouter un moteur de rendu 3D progressive et modulaire,
4. brancher les données observatoires sur la scène 3D.

### Paliers de validation
- validation de compilation et tests unitaires,
- validation d'UI fonctionnelle sur écran,
- validation d'affichage 3D avec scène minimale,
- validation de navigation camera et orbitographie,
- benchmark perf sur cartes graphiques standard.

---

## 8. Risque principal

Le risque principal n'est pas scientifique : c'est l'absence de cohérence entre le système de calcul astronomique et la couche visuelle. Sans architecture claire, le projet peut se fragmenter entre :
- calculs de précision,
- backend de données,
- rendu 3D,
- interface utilisateur.

La bonne stratégie est donc de poser un contrat de données fort :
- types communs,
- système de coordonnées unique,
- conventions de temps / échelle / unités,
- API d'interface entre moteur et UI.

---

## 9. Conclusion

Le projet est aujourd'hui dans une phase raisonnablement avancée sur le plan du noyau scientifique et de la logique applicative. Les bases sont solides, les modules existent, et les tests confirment un niveau de maturité technique respectable.

En revanche, le développement de l'application est encore majoritairement centré sur le calcul et l'analyse, pas sur l'expérience finale utilisateur ni sur le rendu 3D réaliste. C'est précisément là que la prochaine vague de développement doit être concentrée.

La meilleure trajectoire est :
- stabiliser le cœur,
- construire la couche UI desktop,
- introduire un moteur 3D réaliste par étapes,
- intégrer progressivement les données astronomiques au rendu visuel.

Une fois ce schéma posé, le projet peut évoluer vers une application d'observation astronomique crédible, exploitable et ouverte à la visualisation immersive, à l'IA d'automatisation, au suivi de campagnes et au rendu de scènes célestes réalistes.

---

## 10. Recommandation de priorisation

### Priorité immédiate
- `CLI / API / tests`
- normalisation des conventions de coordonnées
- stabilisation des sorties JSON

### Priorité courte
- `UI desktop légère`
- `affichage de campagne / diagnostics`
- `navigation de base`

### Priorité moyenne
- `moteur 3D WGPU`
- `scène astronomique`
- `camera / navigation / labels`

### Priorité longue
- `moteur réaliste complet`
- `visualisation temps réel / rendu avancé`
- `surveillance / études transitoires / campagnes automatisées`

---

## 11. Plan concret de finalisation du moteur 3D réel

### 11.1. Objectif fonctionnel
Le moteur 3D réel doit devenir un moteur de scène astronomique stable, exploitable en temps réel, couplé aux données du noyau scientifique, avec caméra interactive, objets dynamiques, overlays scientifiques et rendu GPU fiable.

### 11.2. Bloc de fondation
1. Séparer la scène de la logique de calcul.
   - créer un module `scene/` dédié,
   - centraliser les types de position, d'orientation, d'échelle et de temps,
   - éviter toute logique de rendu dispersée dans les modules scientifiques.
2. Unifier les conventions de coordonnées.
   - J2000 / équatorial / horizontal / caméra,
   - unité unique pour les distances et les vitesses,
   - conversion centralisée dans un seul layer statique.
3. Définir une API claire entre le noyau et le renderer.
   - `SceneState`, `BodyRenderData`, `CameraState`, `OverlayState`.
   - le moteur scientifique produit des objets de scène prêts à l'affichage,
   - le système de rendu ne recalcul plus les paramètres physiques.
4. Rendre le moteur compatible avec les fonctions scientifiques d'analyse.
   - le moteur 3D ne doit pas être une vue autonome ; il doit s'adapter à la logique d'astrométrie, de photométrie, de réduction, de détection et de diagnostics,
   - les sorties visuelles doivent refléter exactement les résultats scientifiques calculés par le noyau (éphémérides, pointage, qualité, catalogue, données de simulation),
   - le moteur doit pouvoir afficher des données selon plusieurs modes d'analyse : observation, calibration, suivi de cible, validation de qualité, simulation dynamique.
5. Gérer plusieurs versions d'univers de manière explicite.
   - le moteur doit accepter différents modèles d'univers ou variantes de paramètres cosmologiques / physiques / orbitales,
   - chaque version d'univers doit définir sa propre convention de coordonnées, d'échelle, de distance et de visualisation,
   - le rendu ne doit pas dépendre d'un unique monde implicite ; il doit être paramétré par une version de simulation active et par un profil scientifique associé.

En pratique, la règle de conception est la suivante : le moteur 3D doit être un visualiseur de données scientifiques, pas un monde hermétique. Son comportement doit dépendre du contexte computationnel et de la version d'univers courante, sans divergence entre calcul et affichage.

### 11.3. Bloc rendu visuel
1. Stabiliser les primitives de rendu.
   - sphères / shell / atmosphère / anneaux,
   - shaders simples mais reproductibles et testables,
   - gestion propre du tonemapping, du bloom léger et du clipping.
2. Ajouter le système de caméra.
   - orbit, pan, dolly, focus cible,
   - paramètres de FOV, near/far, interpolation douce,
   - reset, verrouillage de vues, zoom limité.
3. Améliorer la scène.
   - étoiles avec magnitude, couleurs et taille relative,
   - objets ciblés avec labels et liens visuels,
   - étoiles de fond regroupées et filtrées par limite de magnitude.

### 11.4. Bloc dynamique astronomique
1. Brancher les données de simulation en temps réel.
   - position des planètes, satellites et astéroïdes,
   - rotation propre, obliquité, albédo, orientation axial,
   - animation fiable du temps simulé.
2. Ajouter les couches de physique visuelle.
   - atmosphère avec phase et transmission,
   - photosphère solaire avec limb darkening,
   - relief procédural pour les objets sans carte de surface,
   - effets de lumière et de profondeur scientifiques mais lisibles.
3. Connecter les observations et la campagne.
   - cible active, azimut/élévation, pointage corrigé,
   - planification de séquence et mise en évidence des objets planifiés.

### 11.5. Bloc performance et stabilité
1. Mesurer les temps de rendu.
   - budget cible : stable > 60 FPS minimum sur hardware standard,
   - profiler GPU, allocations, shaders, cadence de scène.
2. Gérer les états de fenêtre et de resize.
   - surfaces WGPU robustes,
   - fallback sur résolution basse,
   - reconfiguration propre de la caméra et du pipeline.
3. Ajouter des tests de non-régression.
   - tests de conversion de coordonnées,
   - tests de génération de scène,
   - tests de paramètres caméra / clipping,
   - tests d’intégration sur représentation minimale d'un corps.
4. Vérifier la compatibilité entre analyse scientifique et version d'univers.
   - chaque scénario de rendu doit être validé contre la fonction scientifique correspondante,
   - la version d'univers active doit être supervisée par le moteur et affichée explicitement dans les diagnostics,
   - les paramètres du monde visuel doivent rester cohérents avec les données d'analyse et de simulation courantes.

### 11.6. Critères d'acceptation du moteur 3D réel
- la scène se lance sans crash avec une configuration simple,
- la caméra oriente correctement la vue et garde la cible visible,
- les corps sont rendus à des distances astronomiques avec bonne profondeur,
- les atmosphères et la photosphère sont visuellement cohérentes,
- les données scientifiques et les objets visuels sont synchronisés,
- le moteur reste stable sur des sessions prolongées de visualisation,
- le moteur s'adapte aux fonctions d'analyse scientifique sans rupture de cohérence,
- la version d'univers active est explicitement prise en compte dans le rendu et les diagnostics.

---

## 12. Vision produit : outil d'observation et de modélisation avancée céleste et cosmique

### 12.1. Mission
Construire une plateforme scientifique d'observation, d'analyse, de simulation et de modélisation avancée ayant pour but de :
- observer les phénomènes célestes et cosmiques,
- analyser les données acquises et les diagnostics de qualité,
- simuler les dynamiques physiques, orbitales et cosmologiques,
- confronter la simulation et l'observation pour mesurer les écarts,
- déduire les règles physiques à partir des résultats observés,
- prévoir les évolutions, les scénarios et les trajectoires probables.

Le produit ne doit pas se limiter à un simple moteur 3D ni à une CLI d'analyse. Il doit devenir un outil intégrateur qui relie la mesure expérimentale, le calcul scientifique, la simulation, la comparaison et la prédiction physique.

### 12.2. Périmètre fonctionnel
L'outil doit permettre :
- la gestion de campagnes d'observation avec cibles, conditions, filtres et séquences,
- la simulation des mouvements orbitaux et des effets de pointage,
- l'analyse photométrique et astrométrique sur données réelles ou synthétiques,
- l'étude du système solaire, des objets profonds, des exoplanètes et des transitoires,
- la visualisation d'un univers cohérent selon une version de simulation active,
- la comparaison de scénarios cosmologiques, physiques et observationnels.

### 12.3. Contraintes de conception
1. L'analyse scientifique est la source de vérité.
   - la scène visuelle doit refléter les résultats d'astrométrie, de photométrie, de réduction et de diagnostics,
   - on n'affiche pas un monde indépendant des calculs.
2. Le moteur 3D est un interprète de données.
   - il adapte sa représentation aux fonctions analytiques actives,
   - il doit rendre les états de calibration, de qualité, d'orbite et de version d'univers visibles et contrôlables.
3. Les univers sont multi-versions.
   - un modèle cosmologique ou physique doit être sélectionnable explicitement,
   - chaque version impose ses propres conventions de coordonnées, d'échelle, de distance et de visualisation.
4. Le simulateur d'univers multidimensionnel est un moteur central.
   - il permet de visualiser l'univers observable au sens de la physique mesurée,
   - il permet aussi de simuler des variations des lois physiques et des paramètres cosmologiques,
   - les changements de loi doivent être observables dans la structure du monde simulé, afin d'en déduire la structure de l'univers et la validité des hypothèses.
5. La confrontation simulation / observation est un cœur de produit.
   - il faut comparer les mesures observées aux prédictions simulées,
   - quantifier les écarts, identifier les biais et déduire les paramètres physiques pertinents,
   - utiliser cette comparaison pour ajuster la théorie et prévoir les effets futurs.
6. Le flux produit est guidé par l'objectif scientifique.
   - observation → calibration → analyse → simulation → comparaison → inférence physique → prédiction → validation.

### 12.4. Architecture fonctionnelle cible du produit
```mermaid
flowchart LR
    A[Observation & campagne] --> B[Runtime scientific core]
    B --> C[Astrometry / Photometry / Orbit]
    B --> D[Calibration / diagnostics / reduction]
    B --> E[Cosmology / simulation univers]

    C --> F[Scene graph / rendering layer]
    D --> F
    E --> F

    F --> G[3D celestial & cosmic viewer]
    G --> H[UI/controls/overlays]
    G --> I[Reports & export]
    H --> J[Decision / validation / observation]
```

### 12.5. Vision produit à long terme
Le produit final vise un système d'observation, d'analyse et de modélisation avancée capable de :
- superviser une session d'observation en temps réel,
- visualiser l'univers observable avec une représentation cohérente et interactive,
- comparer plusieurs versions d'univers et modèles de physique,
- simuler des scénarios astronomiques et cosmiques sous plusieurs hypothèses,
- modifier les lois physiques et observer les changements induits sur la structure du monde simulé,
- quantifier la différence entre simulation et observation,
- inférer les règles physiques sous-jacentes,
- prévoir les évolutions et les trajectoires futures à partir des données disponibles,
- devenir un outil scientifique opérationnel pour la recherche, l'analyse, la prédiction, la validation des modèles et la compréhension de la structure de l'univers.

---

## 13. Feuille de route de livraison

### 30 jours
- stabiliser l'API de scène,
- recadrer les types de coordonnées,
- consolider le binaire `ui3d_app` comme application de démonstration fiable,
- valider le rendu minimal de planètes / étoiles / cible active,
- valider un flux de catalogue réel + scène 3D sans sources synthétiques,
- valider le contrôle de flux d'acquisition avec FITS réel et WCS vérifié.

### 60 jours
- intégrer les overviews scientifiques (labels, guides, overlays),
- améliorer la navigation caméra et la gestion des paramètres,
- intégrer un mode “analyse / simulation / observation” explicite dans le runtime,
- coupler la scène 3D aux données réelles d’un FITS/WCS plus à l’échelle d’un workflow complet.

### 90 jours
- rendre la scène compatible avec des données d'observation concrètes,
- optimiser le rendu GPU pour la stabilité en temps réel,
- préparer une version applicative exploitable comme interface d'observation scientifique,
- brancher la campagne, la calibration et le reporting sur des données réelles et vérifiables,
- exécuter un cycle complet observatoire réel : catalogue → acquisition → WCS → réduction → reporting.

---

## 14. Plan de robustification et de développement

### 14.1. Objectif
Mettre le projet sur une base de robustesse technique, de qualité logicielle et de progression maîtrisée, afin de faire passer l’outil d’observation et de modélisation avancée d’un prototype scientifique à une plateforme exploitable, maintenable et extensible.

### 14.2. Principe directeur
Le développement doit suivre une progression par couches :
1. stabilité du noyau scientifique,
2. robustesse de l’API et de l’UI,
3. qualité du moteur 3D,
4. cohérence entre analyse, simulation et rendu,
5. intégration dans un workflow de campagne et de validation scientifique.

### 14.3. Bloc 1 — Stabilisation du noyau
Priorité : immédiate.

Objectifs :
- uniformiser les conventions de données dans les modules scientifiques,
- fixer les interfaces de calcul entre modules,
- corriger les points d’instabilité et les dépendances implicites,
- renforcer les tests de non-régression.

Actions :
- centraliser les types de coordonnées, temps, unités et valeurs physiques,
- normaliser le format des sorties JSON et des rapports,
- standardiser la gestion d’erreurs et l’API publique,
- augmenter la couverture sur modules critiques : astrométrie, orbitographie, photométrie, pointage, diagnostics.

Livrables :
- API stable du noyau,
- tests d’intégration sur flux critiques,
- documentation des conventions scientifiques.

### 14.4. Bloc 2 — Robustification de l’application
Priorité : courte.

Objectifs :
- transformer l’application en outil exploitable en session réelle,
- rendre les paramètres, sorties et diagnostics cohérents,
- sécuriser les flux de configuration et d’utilisation.

Actions :
- nettoyer les options CLI et leur validation,
- ajouter des modes de runtime clair : `analysis`, `simulation`, `observation`, `render-only`,
- contrôler les chemins de sortie et les permissions de fichiers,
- distinguer les données de travail, de cache et de rapport,
- verrouiller les profils de configuration par scénarios.

Livrables :
- runtime applicatif stable,
- configuration robuste par campagne,
- flux d’exécution observables et traçables.

### 14.5. Bloc 3 — Moteur 3D et scène scientifique
Priorité : courte à moyenne.

Objectifs :
- faire du moteur 3D un composant de visualisation fiable et cohérent,
- lier la scène aux calculs scientifiques,
- conserver un rendu lisible et reproductible.

Actions :
- isoler la scène et le graph de rendu du code de calcul,
- faire dépendre la scène des résultats scientifiques et des versions d’univers actives,
- développer des shaders et primitives 3D testables,
- ajouter des vues de diagnostic (composants visibles, modes de système, paramètres de caméra, limites de profondeur),
- gérer les cas limites : zoom extrême, distances astronomiques, faible visibilité, redimensionnement, GPU limité.

Livrables :
- moteur 3D stable et testable,
- scène cohérente avec les données scientifiques,
- règles de rendu dépendant du contexte d’analyse.

### 14.6. Bloc 4 — Modélisation avancée céleste et cosmique
Priorité : moyenne.

Objectifs :
- passer du rendu à la modélisation explicite,
- comparer plusieurs univers et scénarios,
- intégrer les données physiques de manière exploitable.

Actions :
- définir des profils de simulation : système solaire, galactique, cosmologie, observation cible,
- rendre les paramètres d’univers explicites et comparables,
- permettre l’évaluation de différentes hypothèses physiques et d’échelles,
- connecter les modèles to simulation and to scene.

Livrables :
- profils de simulation multi-versions,
- comparaisons de scénarios,
- documentation de modèles et de paramètres physiques.

### 14.7. Modèle technique du simulateur d’univers multidimensionnel
Priorité : centrale pour la phase suivante.

Le simulateur d’univers multidimensionnel doit être conçu comme un composant scientifique central, et non comme un simple décor de rendu. Il doit fournir une représentation explicite d’une version d’univers, ses lois physiques, ses échelles, ses structures observables et ses résultats comparés à l’observation.

#### 14.7.1. Objectif scientifique
Le simulateur doit permettre de :
- définir une version d’univers avec ses paramètres cosmologiques et physiques,
- produire une représentation observable cohérente de cette version,
- modifier une ou plusieurs lois physiques et mesurer les effets sur la structure du monde,
- comparer la simulation à l’observation réelle,
- inférer les paramètres les plus plausibles et prévoir l’évolution structurelle.

#### 14.7.2. Architecture logique
```mermaid
flowchart TD
    A[Universe version selector] --> B[Universe profile]
    B --> C[Physical law set]
    B --> D[Coordinate system & scale model]
    C --> E[Simulation engine]
    D --> E
    E --> F[Observable structures]
    E --> G[Derived metrics]
    F --> H[3D scene synthesis]
    G --> I[Comparison engine]
    H --> J[Scientific viewer]
    I --> K[Inference & prediction]
    K --> L[Decision / campaign update]
```

#### 14.7.3. Composants du simulateur
1. Univers versionné.
   - chaque univers est un profil explicite : paramètres cosmologiques, unités, géométrie, conventions de coordonnées, hypothèses physiques,
   - l’instance active est sélectionnée par l’utilisateur ou par le workflow scientifique courant,
   - la version active doit apparaître dans les diagnostics, le HUD et les exports.

2. Lois physiques modifiables.
   - gravité effective,
   - constantes de couplage,
   - expansion ou contraction,
   - densité de matière,
   - paramètres d’inhomogénéité,
   - courbure spatiale, échelle de distance et indices de luminosité.

3. Moteur de simulation.
   - calcul des structures observables à partir des paramètres,
   - génération d’ensembles de corps, galaxies, distributions, densités ou trajectoires,
   - gestion des bornes de simulation selon la version et l’échelle de l’univers.

4. Couche de visualisation scientifique.
   - le rendu 3D ne doit pas être un simple “démo graphique”,
   - il doit afficher les structures observables produites par le moteur,
   - attacher les métriques scientifiques à la scène : distances, échelles, luminosité, trajectoires, anomalies.

5. Moteur de comparaison.
   - comparaison entre observation réelle et simulation courante,
   - calcul d’écarts sur positions, flux, densité, structure, redshift et paramètres dérivés,
   - mise en évidence des zones de conflit ou de compatibilité.

6. Inference et prédiction.
   - extrapolation selon paramètres ajustés,
   - scénarios alternatifs,
   - prédictions d’évolution à court, moyen et long terme,
   - mise en relation avec les campagnes d’observation et les diagnostics de mission.

#### 14.7.4. Modèle de données cible
Une structure de données cohérente pour le simulateur doit inclure :

```rust
pub struct UniverseVersion {
    pub id: String,
    pub name: String,
    pub description: String,
    pub coordinate_frame: CoordinateFrame,
    pub scale_model: ScaleModel,
    pub physical_laws: PhysicalLawSet,
    pub simulation_profile: SimulationProfile,
}

pub struct PhysicalLawSet {
    pub gravity_constant: f64,
    pub expansion_rate: f64,
    pub curvature: f64,
    pub matter_density: f64,
    pub dark_energy: f64,
    pub luminosity_model: String,
}

pub struct SimulationProfile {
    pub domain: String,
    pub resolution: usize,
    pub time_steps: usize,
    pub observable_radius: f64,
    pub max_entities: usize,
}

pub struct ComparisonMetric {
    pub residual: f64,
    pub chi_squared: f64,
    pub bias: f64,
    pub variance: f64,
    pub confidence: f64,
}
```

#### 14.7.5. Ce que le simulateur doit faire concrètement
Le simulateur doit fournir des résultats exploitables dans trois modes :
- mode “univers observable” : visualisation de l’univers tel qu’il est mesuré et interprété,
- mode “univers hypothétique” : modification explicite des lois physiques et paramètres,
- mode “comparaison” : superposition de plusieurs univers et évaluation des écarts.

Dans ce mode, la modification d’une loi physique ne doit plus être un simple paramètre décoratif. Elle doit produire une différence visible dans la structure du monde, son échelle, sa densité et son organisation, afin que l’utilisateur puisse en déduire l’impact physique réel et la plausibilité de l’hypothèse.

#### 14.7.6. Règle de conception centrale
Le système doit respecter cette règle :
- la modélisation scientifique est la source de vérité,
- le moteur 3D est une projection explicite de cette vérité,
- les univers et lois modifiées sont des objets de travail, pas des effets visuels libres.

Autrement dit, le rendu doit montrer ce que la simulation a calculé, et non l’inverse.

#### 14.7.7. Livrables de cette phase
- profil d’univers versionné,
- paramètres physiques explicites et comparables,
- moteur de simulation multi-scénarios,
- couche de visualisation liée aux métriques scientifiques,
- moteur de comparaison simulation / observation,
- premiers modèles de prédiction et d’inférence.

### 14.8. Bloc 5 — Observation, reporting et décision
Priorité : moyenne à longue.

Objectifs :
- transformer le logiciel en outil de pilotage de campagne,
- fournir des diagnostics, seuils de qualité et recommandations,
- rendre les décisions scientifiques exploitables.

Actions :
- intégrer planification d’observation, suivi de cibles, qualité et conformité,
- produire des rapports de session structurés,
- calculer des indicateurs de risque, de faisabilité et de performance,
- faire apparaître les paramètres de décision dans l’UI et les exports.

Livrables :
- workflow de campagne complet,
- tableaux de bord scientifiques,
- exports de résultats et rapports.

### 14.9. Gouvernance technique
Les principes de développement doivent être :
- cohérence entre modules scientifiques et visuels,
- testabilité des composants,
- pas de logique de rendu dans le noyau scientifique,
- pas de paramètres implicites pour l’univers ou les coordonnées,
- validation continue sur scénarios critiques,
- documentation des conventions de simulation et d’observation.

### 14.10. Critères de réussite
Le développement est réussi si :
- le noyau compile et test est stable,
- l’application est exécutable en session réelle,
- le moteur 3D est cohérent avec les fonctions scientifiques,
- plusieurs versions d’univers peuvent être comparées,
- les flux d’observation et de modélisation sont exploitables par un utilisateur scientifique.

### 14.11. Risques majeurs
- divergence entre calcul scientifique et rendu visuel,
- sur-spécification du produit sans validation réelle,
- trop grande complexité sur la scène avant stabilization du noyau,
- incohérence entre univers et modèles de physique,
- surchargement UI sans contexte scientifique explicite.

### 14.12. Recommandation finale
Il faut avancer en priorité par robustification du noyau, stabilisation de l’API et structuration du moteur 3D, puis seulement ensuite enrichir le produit avec de la modélisation avancée et des scénarios multi-univers. Sans cette base, les fonctions de simulation évoluent plus vite que le système de cohérence et le projet finit par se fragiliser.

---

## 15. Conclusion de la phase de robustification

L’outil a désormais une cible claire : il ne s’agit plus simplement d’une base scientifique ou d’un moteur 3D de démonstration. Il devient un système d’observation et de modélisation avancée, avec une architecture capable d’intégrer les fonctions scientifiques et plusieurs versions d’univers dans un rendu cohérent et exploitable.

La stratégie de développement doit être prudente, progressive et rigoureuse : stabiliser la base scientifique, rendre l’application robuste, faire du moteur 3D un vrai outil de visualisation de données, puis seulement enrichir le produit avec la modélisation cosmique avancée et les workflows d’observation réels.

Le projet a franchi le cap où le moteur 3D n'est plus une simple promesse : il est réel, compilable et présent dans l'application. La prochaine étape logique n'est pas de refaire l'architecture depuis zéro, mais de convertir cette base fonctionnelle en moteur de scène propre, stable et exploitable.

Le bon objectif n'est pas de produire immédiatement un grand moteur visuel complet, mais de construire un pipeline clair :
- calcul scientifique,
- préparation de scène,
- rendu GPU,
- contrôle de caméra,
- intégration observation / campagne.

C'est ce chemin qui permettra au projet de passer d'un démonstrateur technique à une application d'observation astronomique crédible, cohérente et réellement utilisable. En ajoutant la dimension de modélisation avancée céleste et cosmique, le système devient non seulement un moteur visuel, mais un outil intégré d'analyse, de simulation, de validation et d'observation scientifique.
