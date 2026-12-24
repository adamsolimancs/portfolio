# Player asset credits

Everything in `public/game/player/` was built from the sources below. The uniform, shoes, headband, sleeve, hair, cloth
shapes, ball, lettering and all actions other than the running cycles were made for this game.

## Body, skin and eyes: MakeHuman (CC0 1.0)

- Files: base mesh, body targets, default rig and weights; `young_darkskinned_male_diffuse.png`,
  `young_lightskinned_male_diffuse3.png`, `low-poly` eyes and `brown_eye.png` from the MakeHuman system assets pack
- Author: the MakeHuman team and community
- Source: https://github.com/makehumancommunity/makehuman and
  https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
- License: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/
- Used in: `player.glb`, `skin.webp`, `eye.webp`

## Jog, backpedal and side step: 100STYLE dataset (CC BY 4.0)

- Files: `Rushed_FR.bvh`, `Neutral_BR.bvh`, `Neutral_SR.bvh`
- Authors: Ian Mason, Sebastian Starke, Taku Komura. "Real-Time Style Modelling of Human Locomotion via Feature-Wise
  Transformations and Local Motion Phases", 2022, https://doi.org/10.1145/3522618
- Source: https://zenodo.org/records/8127870
- License: CC BY 4.0, https://creativecommons.org/licenses/by/4.0/
- Changes: averaged into single stride cycles, smoothed, made symmetric, and reduced to tables of foot, hip, chest and
  arm movement stored in `player.glb`

## Sprint: Universal Animation Library [Standard] (CC0 1.0)

- File: `Sprint_Loop` from `UAL1_Standard.glb`
- Author: Quaternius
- Source: https://quaternius.itch.io/universal-animation-library
- License: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/
- Changes: reduced to the same kind of table as above
