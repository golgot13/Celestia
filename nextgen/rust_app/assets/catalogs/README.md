# Catalogues astronomiques libres

Le viewer charge les catalogues stellaires locaux aux formats suivants:

- `stars.dat`: format binaire Celestia avec en-tete `CELSTARS`;
- `hip_main.dat`: catalogue Hipparcos de l'ESA, format texte delimite par `|`;
- CSV ou TSV avec au minimum `ra_deg`, `dec_deg` et `apparent_magnitude`.

## Sources gratuites

- Hipparcos: https://cdsarc.cds.unistra.fr/viz-bin/Cat?I/239
- Gaia Archive: https://gea.esac.esa.int/archive/

Telecharger un export public dans ce dossier, puis lancer:

```powershell
cargo run --release --bin ui3d_app -- sample_campaign.cfg --catalog assets/catalogs/hip_main.dat --catalog-limit 10
```

Le fichier peut aussi etre fourni par la variable d'environnement `CELESTIA_STAR_CATALOG`.
Sans option et sans variable, l'application recherche automatiquement:

1. `assets/catalogs/stars.dat`
2. `assets/catalogs/hip_main.dat`
3. `stars.dat`
4. `hip_main.dat`

Si aucun fichier n'est present, un champ synthetique de secours est affiche et le terminal
indique explicitement `stellar_catalog=synthetic_fallback`. Ce champ ne doit pas etre
utilise pour une analyse scientifique.

## Donnees telechargees

Les fichiers suivants proviennent du Centre de Donnees astronomiques de Strasbourg (CDS):

- `hip_main.dat`: catalogue principal Hipparcos ESA 1997, 118218 etoiles, lu directement
	par le parseur `HipparcosMain` du coeur Rust. Source: `https://cdsarc.cds.unistra.fr/ftp/cats/I/239/hip_main.dat`.
	La distribution CDS indique une licence CC-BY-NC-3.0 IGO; verifier les conditions avant
	tout usage commercial.
- `ngc2000.dat`: catalogue NGC 2000.0, 13226 objets non stellaires (galaxies, amas,
	nebuleuses et objets associes). Source: `https://cdsarc.cds.unistra.fr/ftp/cats/VII/118/ngc2000.dat`.
	Ce fichier est une source documentaire de donnees du ciel profond; son format fixe NGC
	2000.0 n'est pas encore branche sur `load_star_catalog`, qui attend un catalogue d'etoiles.
	Le CDS signale des restrictions d'usage non commercial liees a Sky Publishing.

Ces fichiers sont des donnees externes reelles, pas des donnees generees par l'application.

## Autres astres

Le systeme solaire est integre dans le coeur Rust via `solar_system_catalogue()`. Il
comprend le Soleil, les planetes, la Lune, plusieurs satellites naturels et les principaux
corps mineurs. Ces donnees orbitales et physiques sont distribuees avec l'application;
aucun abonnement n'est necessaire.
