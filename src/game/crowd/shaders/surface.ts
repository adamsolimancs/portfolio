import { ATLAS_GLSL } from "@/game/crowd/atlas";

/** Picks colors and an atlas cell for the vertex. Runs after posePerson. */
export const SURFACE_VERTEX_GLSL = `
${ATLAS_GLSL}

flat varying vec3 vBase;
flat varying vec3 vSecond;
flat varying vec3 vThird;
/** Two atlas cells and how much of the second one shows. */
flat varying vec4 vCells;
flat varying vec3 vCellMix;
varying vec2 vCellUv;

/** Colors are stored as square roots to keep detail in the dark tones. */
vec3 unpackColor(vec4 stored) { return stored.rgb * stored.rgb; }

vec2 cellAt(int index) { return vec2(float(index % int(ATLAS_GRID.x)), float(index / int(ATLAS_GRID.x))); }

void dressPerson() {
  int part = int(aPart + 0.5);
  vec3 top = unpackColor(aTop);
  vec3 second = unpackColor(aSecond);
  vec3 skin = unpackColor(aSkin);
  int hair = packedLow(aHair.a);
  int garment = packedLow(aTop.a);

  vBase = top;
  vSecond = second;
  vThird = skin;
  vCellUv = uv;
  int cell = garment;
  int otherCell = 0;
  float other = 0.0;
  float printed = 1.0;
  float glow = 0.0;

  if (part == PART_ARM) {
    cell = CELL_SLEEVE + packedHigh(aTop.a);
  } else if (part == PART_FACE) {
    int face = packedLow(aSkin.a);
    cell = CELL_FACE + face;
    otherCell = CELL_CHEERING_FACE + face;
    other = clamp(max(gMood.up, max(gMood.groan * 0.7, gMood.clap * 0.45)) + gMood.tension * 0.25, 0.0, 1.0);
    bool hat = hair == HAIR_CAP || hair == HAIR_BEANIE || hair == HAIR_CAPBACK;
    vBase = skin;
    vSecond = hat ? vec3(0.02, 0.014, 0.01) : (hair == HAIR_BALD ? skin * 0.62 : unpackColor(aHair));
    vThird = vec3(0.4);
  } else if (part == PART_LEG) {
    cell = CELL_LEGS + packedLow(aLegs.a);
    vBase = unpackColor(aLegs);
  } else if (part == PART_SHOE) {
    float pick = fract(aBody.z * 57.31);
    cell = CELL_SHOE;
    vBase = pick < 0.36 ? vec3(0.5) : (pick < 0.74 ? vec3(0.03) : (pick < 0.88 ? vec3(0.16, 0.075, 0.035) : top));
    vThird = pick < 0.6 ? vec3(0.55) : vec3(0.02);
  } else if (part == PART_POSTER) {
    cell = CELL_SIGN + garment;
    vThird = unpackColor(aLegs);
  } else if (part != PART_TORSO) {
    printed = 0.0;
    if (part == PART_SKIN) vBase = skin;
    else if (part == PART_HAIR) vBase = unpackColor(aHair);
    else if (part == PART_TRIM) vBase = second;
    else if (part == PART_SCREEN) { vBase = vec3(0.0); glow = 1.0; }
  }
  vCells = vec4(cellAt(cell), cellAt(otherCell));
  vCellMix = vec3(other, printed, glow);
}
`;

export const SURFACE_FRAGMENT_GLSL = `
${ATLAS_GLSL}

uniform sampler2D uAtlas;
flat varying vec3 vBase;
flat varying vec3 vSecond;
flat varying vec3 vThird;
flat varying vec4 vCells;
flat varying vec3 vCellMix;
varying vec2 vCellUv;

vec3 readCell(vec2 cell) {
  vec2 inside = clamp(vCellUv, 0.004, 0.996);
  return texture2D(uAtlas, vec2(cell.x + inside.x, ATLAS_GRID.y - cell.y - 1.0 + inside.y) / ATLAS_GRID).rgb;
}

vec3 personColor() {
  vec3 mask = readCell(vCells.xy);
  if (vCellMix.x > 0.0) mask = mix(mask, readCell(vCells.zw), vCellMix.x);
  vec3 printed = mix(mix(vBase, vSecond, mask.r), vThird, mask.g) * mask.b * 2.0;
  return mix(vBase, printed, vCellMix.y);
}

/** Phone screens, bright enough to stand out in the dark. */
vec3 personGlow() {
  return vCellMix.z * mix(vec3(0.5, 0.75, 1.15), vec3(0.95, 0.9, 0.8), smoothstep(0.25, 0.75, vCellUv.y));
}
`;
