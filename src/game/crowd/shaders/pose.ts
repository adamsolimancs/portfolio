import { MOOD_RATE, MOOD_STEPS } from "@/game/crowd/moodHistory";
import { RIG_GLSL } from "@/game/crowd/rig";

/**
 * Poses one vertex of one spectator, in the vertex shader.
 *
 * Nothing is keyframed. Each person reads the building's mood a moment late (their own delay plus
 * the distance from the basket), compares it with their own thresholds, and the result blends hand
 * and foot targets. Two-bone inverse kinematics then places elbows and knees, so any mix of poses
 * keeps its proportions.
 */
export const POSE_GLSL = `
${RIG_GLSL}

attribute vec4 aRig;
attribute float aPart;
/** Seat relative to the chunk, heading. */
attribute vec4 aSeat;
/** Height scale, frame (−1 slight to 1 broad), seed, position around the bowl. */
attribute vec4 aBody;
/** Each holds a color and one packed pair of indices. See people.ts. */
attribute vec4 aTop;
attribute vec4 aSecond;
attribute vec4 aLegs;
attribute vec4 aSkin;
attribute vec4 aHair;

uniform float uTime;
uniform vec3 uBall;
uniform vec3 uBallLate;
uniform sampler2D uMood;
uniform float uMoodNow;
/** Position of the stadium wave around the bowl, and its strength. */
uniform vec2 uWave;

struct Mood {
  float stand;
  float up;
  float clap;
  float jump;
  float groan;
  float slump;
  float tension;
  float freeze;
};

/** Set by posePerson for the surface code that runs after it. */
Mood gMood;
int gRole;
int gProp;

int packedLow(float value) { return int(value * 255.0 + 0.5) & 15; }
int packedHigh(float value) { return int(value * 255.0 + 0.5) >> 4; }

vec4 randomFor(float seed, float salt) {
  return fract((seed + salt) * vec4(91.731, 317.393, 733.137, 1193.917));
}

vec4 readMood(float row, float ago) {
  return textureLod(uMood, vec2(uMoodNow - ago * ${(MOOD_RATE / MOOD_STEPS).toFixed(6)}, row), 0.0);
}

Mood feel(vec3 seat, vec4 r, float around) {
  const float SOFT = 0.07;
  const vec3 BASKET = vec3(0.0, 3.0, -12.7);
  float ago = 0.03 + r.y * 0.2 + distance(seat, BASKET) * 0.0055;
  // How easily this person gets going, mostly the same for every kind of cheering.
  vec4 reserve = vec4(r.x, mix(r.x, r.z, 0.55), fract(r.x + r.w * 0.6), mix(r.x, r.w, 0.5));
  vec4 threshold = 0.08 + 0.85 * reserve;
  vec4 shares = vec4(0.0);
  vec4 feelings = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    float then = ago + float(i) * 0.075;
    shares += smoothstep(threshold - SOFT, threshold + SOFT, readMood(0.25, then));
    vec4 feeling = readMood(0.75, then);
    feeling.x = smoothstep(threshold.w - SOFT, threshold.w + SOFT, feeling.x);
    feeling.y = smoothstep(threshold.z - SOFT, threshold.z + SOFT, feeling.y);
    feelings += feeling;
  }
  shares /= 3.0;
  feelings /= 3.0;

  if (gRole == ROLE_FAN) {
    float gap = abs(mod(around + r.w * 0.1 - uWave.x + 4.0, 8.0) - 4.0);
    float crest = smoothstep(0.52, 0.08, gap) * uWave.y * step(0.07, r.z);
    shares.xy = max(shares.xy, vec2(crest));
  } else if (gRole == ROLE_COURTSIDE) {
    shares.w *= 0.5;
  } else if (gRole == ROLE_VISITOR) {
    feelings.x = shares.y * 0.8;
    feelings.y = max(feelings.y, shares.y * 0.6);
    shares *= vec4(0.12, 0.0, 0.0, 0.0);
  } else if (gRole == ROLE_OFFICIAL || gRole == ROLE_PHOTOGRAPHER) {
    shares = vec4(0.0);
    feelings.xyz *= vec3(0.0, 0.0, 0.3);
  }
  return Mood(shares.x, shares.y, shares.z, shares.w, feelings.x, feelings.y, feelings.z, feelings.w);
}

mat3 basisFrom(vec3 up, vec3 rightHint) {
  vec3 back = normalize(cross(rightHint, up));
  return mat3(cross(up, back), up, back);
}

/** Looks along \`forward\`, with the top toward \`upHint\`. */
mat3 facing(vec3 forward, vec3 upHint) {
  vec3 right = normalize(cross(forward, upHint));
  return mat3(right, cross(right, forward), -forward);
}

/** Direction a limb segment runs in becomes y, the normal of the bend becomes x. */
mat3 segmentBasis(vec3 along, vec3 bendNormal) {
  return mat3(bendNormal, along, cross(bendNormal, along));
}

struct Limb {
  vec3 root;
  vec3 joint;
  vec3 end;
  mat3 upper;
  mat3 lower;
};

/** Two-bone inverse kinematics. The joint bends toward \`pole\`. */
Limb solveLimb(vec3 root, vec3 target, float upperLength, float lowerLength, vec3 pole) {
  vec3 line = target - root;
  float reach = clamp(length(line), abs(upperLength - lowerLength) + 0.02, upperLength + lowerLength - 0.004);
  vec3 along = normalize(line);
  float before = (upperLength * upperLength - lowerLength * lowerLength + reach * reach) / (2.0 * reach);
  float height = sqrt(max(0.0, upperLength * upperLength - before * before));
  vec3 bend = normalize(pole - along * dot(pole, along));
  Limb limb;
  limb.root = root;
  limb.joint = root + along * before + bend * height;
  limb.end = root + along * reach;
  vec3 bendNormal = cross(along, bend);
  limb.upper = segmentBasis(normalize(limb.joint - root), bendNormal);
  limb.lower = segmentBasis(normalize(limb.end - limb.joint), bendNormal);
  return limb;
}

/** Places a vertex on a limb, sharing it between the two segments around the joint. */
void onLimb(Limb limb, bool lower, float upperLength, vec3 local, vec3 localNormal, float parentShare, out vec3 p, out vec3 n) {
  if (!lower) {
    p = limb.root + limb.upper * local;
    n = limb.upper * localNormal;
    return;
  }
  p = limb.joint + limb.lower * local;
  n = limb.lower * localNormal;
  if (parentShare > 0.0) {
    p = mix(p, limb.root + limb.upper * (local + vec3(0.0, upperLength, 0.0)), parentShare);
    n = normalize(mix(n, limb.upper * localNormal, parentShare));
  }
}

struct Reach { vec3 hand; vec3 pole; };

/** A point given relative to the hips, in chest space, so that resting hands stay put when the body leans. */
vec3 onLap(mat3 lap, float x, float y, float z) {
  return lap * vec3(x, y - BODY_WAIST, z);
}

void blendTo(inout Reach reach, vec3 hand, vec3 pole, float amount) {
  reach.hand = mix(reach.hand, hand, amount);
  reach.pole = mix(reach.pole, pole, amount);
}

/** Where one palm goes, in chest space with x pointing outward. \`lap\` turns body space into chest space. */
Reach reachFor(float side, vec4 r, vec4 q, mat3 lap, float beat) {
  bool right = side > 0.0;
  Mood m = gMood;
  float calm = 1.0 - m.freeze;

  Reach seated;
  if (gRole == ROLE_OFFICIAL) {
    seated = Reach(onLap(lap, 0.12, 0.2 + 0.015 * sin(uTime * (6.0 + 3.0 * r.y)) * step(0.55, fract(uTime * 0.07 + r.z)), -0.42), vec3(0.8, -0.8, 0.3));
  } else if (gRole == ROLE_PHOTOGRAPHER) {
    if (right) seated = Reach(vec3(0.05, 0.52, -0.2), vec3(0.8, -0.9, 0.1));
    else seated = Reach(vec3(-0.02, 0.47, -0.33), vec3(0.3, -1.0, 0.0));
  } else if (r.z < 0.34) {
    seated = Reach(onLap(lap, 0.11, 0.095, -0.33 + 0.05 * q.y), vec3(0.8, -0.35, 0.5));
  } else if (r.z < 0.56) {
    seated = Reach(onLap(lap, 0.022, 0.09, -0.36), vec3(0.9, -0.35, 0.4));
  } else if (r.z < 0.74) {
    seated = Reach(vec3(right ? -0.1 : -0.12, right ? 0.15 : 0.1, right ? -0.19 : -0.16), vec3(0.6, -0.7, 0.1));
  } else if (r.z < 0.88) {
    if (right) seated = Reach(vec3(0.035, 0.4, -0.16), vec3(0.3, -1.0, -0.1));
    else seated = Reach(onLap(lap, 0.02, 0.1, -0.24), vec3(0.8, -0.5, 0.4));
  } else {
    if (right) seated = Reach(onLap(lap, 0.12, 0.095, -0.3), vec3(0.8, -0.4, 0.5));
    else seated = Reach(onLap(lap, 0.3, 0.13, -0.16), vec3(0.9, -0.5, 0.3));
  }

  Reach standing;
  if (r.w < 0.45) standing = Reach(vec3(0.235, -0.2, -0.05), vec3(0.35, 0.0, 1.0));
  else if (r.w < 0.68) standing = Reach(vec3(right ? -0.1 : -0.12, right ? 0.15 : 0.1, right ? -0.19 : -0.16), vec3(0.6, -0.7, 0.1));
  else if (r.w < 0.85) standing = Reach(vec3(0.16, -0.02, -0.07), vec3(1.0, 0.1, 0.55));
  else standing = Reach(vec3(0.02, -0.02, -0.2), vec3(0.8, -0.4, 0.4));

  Reach reach = seated;
  blendTo(reach, standing.hand, standing.pole, m.stand);

  // Something is about to happen: hands come off the lap and start to rise.
  float expect = m.tension * (0.35 + 0.65 * r.y);
  if (q.x < 0.62) blendTo(reach, vec3(0.25, 0.36 + 0.16 * q.z, -0.24), vec3(0.8, -0.8, 0.2), expect * 0.85);
  else blendTo(reach, vec3(0.012, 0.37, -0.18), vec3(0.6, -0.9, 0.1), expect * 0.9);

  float open = abs(sin(uTime * (6.6 + 3.2 * r.x) + r.y * 6.28));
  blendTo(reach, vec3(0.022 + 0.13 * open, 0.24 + 0.16 * q.y, -0.29), vec3(0.75, -0.8, 0.2), m.clap * calm);

  vec3 cheer;
  vec3 cheerPole = vec3(1.0, -0.15, 0.25);
  float shake = sin(uTime * (7.0 + 4.0 * q.y) + side * q.z * 3.0) * calm;
  if (q.w < 0.4) cheer = vec3(0.36 + 0.14 * r.w + 0.05 * shake, 0.86 + 0.03 * beat, -0.08 + 0.05 * shake);
  else if (q.w < 0.62) {
    cheer = right ? vec3(0.16, 0.7 + 0.2 * max(0.0, shake), -0.16) : vec3(0.25, 0.46, -0.2);
    cheerPole = vec3(0.8, -0.9, 0.0);
  } else if (q.w < 0.8) cheer = right ? vec3(0.12 + 0.03 * shake, 0.95, -0.1) : vec3(0.26, 0.42 + 0.1 * shake, -0.2);
  else cheer = vec3(0.022 + 0.13 * open, 0.82, -0.12);
  blendTo(reach, cheer, cheerPole, m.up);

  if (q.y < 0.5) blendTo(reach, vec3(0.07, 0.69, 0.03), vec3(1.0, 0.0, -0.25), m.groan);
  else if (q.y < 0.72) blendTo(reach, vec3(0.03, 0.46, -0.165), vec3(0.8, -0.8, 0.1), m.groan);
  else blendTo(reach, vec3(0.36, 0.2, -0.3), vec3(0.6, -1.0, 0.2), m.groan);

  if (r.y < 0.5) blendTo(reach, mix(onLap(lap, 0.06, 0.12, -0.3), vec3(0.16, -0.02, -0.07), m.stand), vec3(0.9, -0.3, 0.5), m.slump);
  else blendTo(reach, vec3(0.05, 0.45, -0.15), vec3(0.5, -1.0, 0.0), m.slump * 0.95);

  if (gProp == PROP_TOWEL && right) {
    float turn = uTime * (8.5 + 2.0 * r.x) + r.y * 6.28;
    blendTo(reach, onLap(lap, 0.08, 0.1, -0.3), vec3(0.8, -0.4, 0.5), 1.0 - max(m.up, max(m.clap, m.stand)));
    blendTo(reach, vec3(0.2 + 0.07 * cos(turn) * calm, 0.93, -0.03 + 0.07 * sin(turn) * calm), vec3(1.0, -0.1, 0.2), max(m.up, m.clap * 0.9));
  } else if (gProp == PROP_FOAM && right) {
    blendTo(reach, onLap(lap, 0.16, 0.2, -0.3), vec3(0.7, -0.9, 0.3), 1.0 - max(m.up, m.stand));
    blendTo(reach, vec3(0.15 + 0.09 * shake, 0.93, -0.08), vec3(1.0, -0.1, 0.2), max(m.up, m.clap));
  } else if (gProp == PROP_PHONE) {
    float film = max(max(m.tension, m.up), m.clap * 0.7);
    blendTo(reach, right ? onLap(lap, 0.03, 0.27, -0.3) : onLap(lap, 0.03, 0.22, -0.28), vec3(0.6, -1.0, 0.2), 1.0 - film);
    blendTo(reach, right ? vec3(0.03, 0.62, -0.36) : vec3(0.02, 0.56, -0.34), vec3(0.8, -1.0, 0.0), film);
  } else if (gProp == PROP_CUP && right) {
    float sip = smoothstep(0.93, 0.96, sin(uTime * 0.31 + r.y * 40.0)) * (1.0 - m.tension) * (1.0 - m.up);
    blendTo(reach, mix(onLap(lap, 0.13, 0.18, -0.3), vec3(0.2, 0.2, -0.24), m.stand), vec3(0.7, -0.9, 0.3), 1.0);
    blendTo(reach, vec3(0.0, 0.53, -0.2), vec3(0.7, -0.8, 0.1), sip);
  } else if (gProp == PROP_SIGN) {
    float lift = max(max(m.stand, m.up), m.tension);
    blendTo(reach, vec3(0.3, mix(0.16, 0.84, lift) + 0.02 * shake, mix(-0.27, -0.12, lift)), vec3(0.8, -0.8, 0.1), 1.0);
  }
  return reach;
}

/** Local position (x around the head, y from crown to tip) to a point on this person's hairdo. */
void shapeHair(int style, vec2 grid, float seed, out vec3 p, out vec3 n) {
  // thickness, hairline in front, hairline at the back, length below the hairline
  vec4 cut = vec4(0.1, 0.98, 2.0, 0.0);
  float curtain = -0.35; // hair falls where cos(angle from the front) is below this
  float brim = 0.0;
  float puff = 0.0;
  if (style == HAIR_BUZZ) cut = vec4(0.03, 0.98, 1.95, 0.0);
  else if (style == HAIR_LONG) { cut = vec4(0.15, 0.86, 1.95, 0.19 + 0.09 * seed); curtain = 0.5; }
  else if (style == HAIR_BOB) { cut = vec4(0.18, 0.9, 1.9, 0.09); curtain = 0.5; }
  else if (style == HAIR_CURLY) { cut = vec4(0.42, 0.9, 2.05, 0.0); puff = 0.16; }
  else if (style == HAIR_CAP) { cut = vec4(0.12, 1.2, 1.5, 0.0); brim = 1.0; }
  else if (style == HAIR_CAPBACK) { cut = vec4(0.12, 1.08, 1.62, 0.0); brim = -1.0; }
  else if (style == HAIR_BEANIE) { cut = vec4(0.17, 1.1, 1.75, 0.0); puff = 0.12; }
  else if (style == HAIR_BALD) cut = vec4(-0.2, 0.9, 1.2, 0.0);
  else if (style == HAIR_PONYTAIL) { cut = vec4(0.09, 0.84, 1.95, 0.24); curtain = -0.9; }

  float facing = cos(grid.x);
  float crown = min(1.0, grid.y / 0.6);
  float tail = max(0.0, (grid.y - 0.6) / 0.4);
  float hairline = mix(cut.z, cut.y, smoothstep(-0.25, 0.72, facing));
  float polar = crown * hairline;
  vec3 around = vec3(sin(polar) * sin(grid.x), cos(polar), -sin(polar) * facing);
  float volume = 1.0 + cut.x * (0.35 + 0.65 * smoothstep(0.0, 0.5, crown) * (1.0 - 0.45 * smoothstep(0.75, 1.0, crown)));
  if (style == HAIR_CURLY) volume += 0.05 * sin(grid.x * 7.0) * sin(polar * 9.0);
  p = around * SKULL * volume;
  p.y += puff * SKULL.y * smoothstep(1.3, 0.0, polar);
  n = normalize(around / SKULL);

  float falls = smoothstep(curtain + 0.12, curtain - 0.12, facing) * cut.w;
  if (tail > 0.0) {
    vec3 tucked = around * SKULL * 0.94;
    vec3 hanging = p + vec3(0.0, -falls * tail, 0.0);
    hanging.xz *= curtain > 0.0 ? 1.0 + 0.22 * sin(tail * 2.8) : 1.0 - 0.4 * tail;
    hanging.z += 0.012 * tail;
    p = mix(mix(p, tucked, smoothstep(0.0, 0.6, tail)), hanging, step(0.03, falls));
    if (falls > 0.03) n = normalize(vec3(around.x, 0.1, around.z));
    float visor = smoothstep(0.45, 0.85, facing * brim) * abs(brim);
    if (visor > 0.0) {
      float out01 = sin(min(tail * 1.6, 1.0) * 1.57);
      p = mix(p, around * SKULL * volume + vec3(0.0, -0.018 * out01, -0.078 * brim * out01), visor);
      n = normalize(mix(n, vec3(0.0, 1.0, -0.2 * brim), visor * out01));
    }
  }
  p.y += BODY_HEADY;
}

/** Position in chunk space and normal in world directions. */
void posePerson(out vec3 outPosition, out vec3 outNormal) {
  int bone = int(aRig.x + 0.5);
  float side = aRig.y < 0.0 ? -1.0 : 1.0;
  float parentShare = aRig.z;
  float size = aBody.x;
  float build = aBody.y;
  float seed = aBody.z;
  vec4 r = randomFor(seed, 0.13);
  vec4 q = randomFor(seed, 0.71);
  gRole = packedHigh(aSecond.a);
  gProp = packedLow(aSecond.a);
  int legs = packedLow(aLegs.a);
  float chat = float(packedHigh(aLegs.a)) - 1.0;
  int hair = packedLow(aHair.a);
  float bulk = float(packedHigh(aSkin.a)) * 0.006;

  vec3 seat = aSeat.xyz + modelMatrix[3].xyz;
  gMood = feel(seat, r, aBody.w);
  Mood m = gMood;
  m.stand = m.stand * m.stand * (3.0 - 2.0 * m.stand);
  gMood.stand = m.stand;
  float calm = 1.0 - m.freeze;

  float beat = sin(uTime * (10.2 + 1.6 * r.y) + r.z * 6.28);
  float bounce = m.jump * m.stand * calm;
  float air = max(0.0, beat) * 0.2 * bounce;
  float crouch = max(0.0, -beat) * 0.09 * bounce;
  float rising = m.stand * (1.0 - m.stand) * 4.0;
  float idle = uTime * (0.35 + 0.3 * r.x) + seed * 90.0;
  float weight = sin(idle) * calm;

  // Legs: hips travel from the cushion to above the feet, which stay planted.
  float seatHip = gRole == ROLE_PHOTOGRAPHER ? 0.14 : BODY_SEAT / size + BODY_HIPONSEAT;
  vec3 hip = vec3(
    weight * 0.025 * m.stand,
    mix(seatHip, BODY_HIP - 0.012 - 0.03 * r.w, m.stand) + air - crouch - 0.03 * bounce,
    mix(0.05, -0.2, smoothstep(0.0, 0.7, m.stand))
  );

  float lean = mix(-0.1, 0.42, r.z < 0.34 ? r.y * 0.35 : (r.z < 0.56 ? 0.55 + 0.45 * r.y : (r.z < 0.74 ? 0.1 * r.y : (r.z < 0.88 ? 0.85 : 0.05))));
  if (gRole == ROLE_PHOTOGRAPHER) lean = 0.22;
  if (gRole == ROLE_OFFICIAL) lean = 0.2;
  lean = mix(lean, 0.03 + 0.05 * r.w, m.stand);
  lean += m.tension * 0.16 * (1.0 - m.up) + rising * 0.3 + m.slump * 0.22 - m.up * 0.08 + 0.02 * sin(idle * 1.7) * calm;
  lean += m.groan * (q.y < 0.5 ? -0.08 : 0.2);
  float roll = 0.05 * weight + (q.x - 0.5) * 0.12 + 0.06 * bounce * sin(uTime * 5.1 + seed * 60.0);
  float turn = (q.z - 0.5) * 0.3 + chat * 0.25 * (1.0 - max(m.stand, m.tension));
  mat3 chest = basisFrom(normalize(vec3(roll, 1.0, -lean)), normalize(vec3(1.0, 0.0, turn)));
  vec3 waist = hip + vec3(0.0, BODY_WAIST, 0.0);
  float breadth = 1.0 + 0.1 * build;

  vec3 p;
  vec3 n;
  vec3 local = position;
  vec3 localNormal = normal;

  if (bone == BONE_CHEST) {
    float along = local.y;
    float hips = smoothstep(0.1, -0.12, along);
    float belly = smoothstep(-0.16, 0.0, along) * smoothstep(0.24, 0.06, along);
    local.x *= mix(breadth, 1.0 - 0.04 * build, hips);
    local.z -= belly * max(0.0, build) * 0.05 * smoothstep(-0.02, -0.1, local.z);
    local += localNormal * bulk * smoothstep(0.44, 0.38, along);
    if (int(aPart + 0.5) == PART_COLLAR) {
      int garment = packedLow(aTop.a);
      if (garment == GARMENT_HOODIECITY || garment == GARMENT_HOODIETEAM) local += vec3(0.0, -0.012, 0.02 + 0.03 * max(0.0, local.z * 10.0));
      else if (garment == GARMENT_PUFFER || garment == GARMENT_WARMUP) local.xz *= 0.86;
      else local = vec3(0.0, 0.3, 0.0);
    }
    p = mix(waist + chest * local, waist + local, parentShare);
    n = normalize(mix(chest * localNormal, localNormal, parentShare));
  } else if (bone == BONE_HEAD) {
    vec3 neck = waist + chest * vec3(0.0, BODY_NECK, 0.004);
    float c = cos(aSeat.w);
    float s = sin(aSeat.w);
    vec3 ball = mix(uBall, uBallLate, r.x);
    vec3 toBall = ball - (seat + vec3(0.0, neck.y * size, 0.0));
    vec3 look = normalize(vec3(toBall.x * c - toBall.z * s, toBall.y, toBall.x * s + toBall.z * c));
    float wander = floor(uTime * (0.16 + 0.1 * r.y) + r.z * 9.0);
    vec4 glance = randomFor(seed, wander * 0.0137);
    float settle = smoothstep(0.0, 0.12, fract(uTime * (0.16 + 0.1 * r.y) + r.z * 9.0));
    float distracted = step(0.72, glance.x) * settle * (1.0 - max(max(m.tension, m.up), max(m.stand, m.groan)));
    vec3 aside = vec3(chat == 0.0 ? (glance.y - 0.5) * 1.5 : chat * 1.3, (glance.z - 0.45) * 0.5, -1.0);
    if (gProp == PROP_PHONE) { distracted = 1.0 - max(max(m.tension, m.up), m.clap); aside = vec3(0.08, -0.75, -1.0); }
    if (chat != 0.0) distracted = max(distracted, 0.8 * (1.0 - max(m.tension, max(m.up, m.clap))));
    look = normalize(mix(look, normalize(aside), distracted));
    look = normalize(mix(look, vec3(0.0, q.y < 0.5 ? 0.35 : -0.6, -0.9), m.groan * 0.75));
    look = normalize(mix(look, vec3((r.x - 0.5) * 0.5, -0.62, -0.8), m.slump * 0.85));
    if (gRole == ROLE_PHOTOGRAPHER) look = normalize(mix(look, vec3(0.0, 0.05, -1.0), 0.35));
    look = normalize(vec3(look.x + (q.x - 0.5) * 0.14, clamp(look.y, -0.7, 0.7), min(look.z, -0.42)));
    mat3 head = facing(look, vec3((q.z - 0.5) * 0.2 + 0.08 * bounce * beat, 1.0, 0.0));
    if (int(aPart + 0.5) == PART_HAIR) shapeHair(hair, position.xy, r.w, local, localNormal);
    // Children keep a head that is nearly full size.
    local *= mix(1.28, 1.0, smoothstep(0.62, 0.95, size)) * (1.0 + 0.03 * (r.y - 0.5));
    p = neck + head * local;
    n = head * localNormal;
    if (parentShare > 0.0) {
      p = mix(p, neck + chest * local, parentShare);
      n = normalize(mix(n, chest * localNormal, parentShare));
    }
  } else if (bone == BONE_THIGH || bone == BONE_SHIN || bone == BONE_FOOT) {
    float spread = 0.1 + 0.05 * r.w + 0.03 * max(0.0, build);
    // In the stands a step ends half a meter in front of the seat, so the feet go under the knees.
    vec3 planted = vec3(spread, BODY_ANKLE, (gRole == ROLE_FAN ? -0.2 : -0.4) - 0.05 * fract(r.y * 7.0 + side * 0.2));
    if (gRole == ROLE_PHOTOGRAPHER) planted = vec3(0.17, BODY_ANKLE, -0.5 - 0.06 * side);
    vec3 pole = vec3(0.12 + 0.25 * r.w * (1.0 - m.stand), 0.7 - 0.6 * m.stand, -1.0);
    bool crossed = gRole == ROLE_COURTSIDE && r.w > 0.62 && side > 0.0;
    if (crossed) {
      float over = 1.0 - smoothstep(0.0, 0.4, max(m.stand, m.tension));
      planted = mix(planted, vec3(-0.17, 0.4, -0.47), over);
      pole = mix(pole, vec3(0.1, 1.0, -0.5), over);
    }
    vec3 stance = vec3(0.1 + 0.05 * r.y, BODY_ANKLE, -0.2 + 0.05 * side * (q.y - 0.5));
    vec3 ankle = mix(planted, stance, smoothstep(0.0, 0.5, m.stand));
    ankle.y += air * 0.9;
    bool pair = aRig.y == 0.0;
    if (pair) { ankle.x = 0.0; pole.x = 0.0; }
    vec3 root = vec3(pair ? 0.0 : BODY_HIPX * mix(1.0, 1.06, -build), hip.y, hip.z);
    root.x += hip.x * side;
    Limb leg = solveLimb(root, ankle, BODY_THIGH, BODY_SHIN, pole);
    if (bone == BONE_FOOT) {
      float toe = crossed ? 0.35 * (1.0 - m.stand) : 0.0;
      float point = 2.0 * air + toe;
      mat3 foot = facing(normalize(vec3(0.22, -point, -1.0)), vec3(0.0, 1.0, 0.0));
      p = leg.end + foot * local;
      n = foot * localNormal;
    } else {
      float loose = legs == LEGS_SHORTS && bone == BONE_THIGH ? 0.012 : 0.0;
      local.xz *= 1.0 + 0.1 * build;
      local += localNormal * loose;
      onLimb(leg, bone == BONE_SHIN, BODY_THIGH, local, localNormal, parentShare, p, n);
    }
    p.x *= side;
    n.x *= side;
  } else {
    bool rightArm = bone == BONE_SIGN || bone == BONE_HELD || bone == BONE_CLOTH || side > 0.0;
    float armSide = rightArm ? 1.0 : -1.0;
    mat3 toChest = transpose(chest);
    mat3 mirror = mat3(armSide, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0);
    mat3 lap = mirror * toChest * mirror;
    Reach reach = reachFor(armSide, r, q, lap, beat);
    vec3 shoulder = vec3(BODY_SHOULDERX * breadth, BODY_SHOULDERY + 0.03 * m.up, 0.0);
    Limb arm = solveLimb(shoulder, reach.hand, BODY_UPPERARM, BODY_FOREARM, reach.pole);
    if (bone == BONE_UPPERARM || bone == BONE_FOREARM) {
      if (int(aPart + 0.5) == PART_ARM) local += localNormal * bulk;
      onLimb(arm, bone == BONE_FOREARM, BODY_UPPERARM, local, localNormal, parentShare, p, n);
    } else if (bone == BONE_HELD) {
      p = arm.end + lap * local;
      n = lap * localNormal;
    } else if (bone == BONE_SIGN) {
      p = vec3(0.0, arm.end.y, arm.end.z) + local;
      n = localNormal;
    } else {
      // The far end of the cloth trails behind the hand and flutters.
      float along = local.x;
      float turnNow = uTime * (8.5 + 2.0 * r.x) + r.y * 6.28 - along * 1.9;
      float wave = max(m.up, m.clap * 0.9) * calm;
      float flutter = sin(along * 9.0 - uTime * 17.0 + r.z * 6.0);
      vec3 outward = vec3(cos(turnNow), 0.0, sin(turnNow));
      vec3 swing = outward * 0.6 * along + vec3(0.0, (0.07 * flutter - 0.16) * along, 0.0);
      vec3 drape = lap * vec3(-0.3 * along, 0.055 - 0.05 * along * along, 0.0);
      p = arm.end + mix(drape, swing, wave);
      float gathered = mix(1.0, 0.18 + 0.82 * smoothstep(0.0, 0.45, along), wave);
      float twist = 0.7 * flutter + r.w * 2.0;
      vec3 across = mix(lap * vec3(0.0, 0.02, 0.26), vec3(0.0, 0.3 * cos(twist), 0.0) + outward.zyx * vec3(-1.0, 0.0, 1.0) * 0.3 * sin(twist), wave);
      p += across * local.y * gathered;
      n = mix(lap * vec3(0.0, 1.0, -0.1), normalize(vec3(sin(turnNow) + 0.4 * flutter, 0.45, -cos(turnNow))), wave);
      n = normalize(n) * sign(localNormal.z);
    }
    p.x *= armSide;
    n.x *= armSide;
    p = waist + chest * p;
    n = chest * n;
  }

  p *= size;
  float c = cos(aSeat.w);
  float s = sin(aSeat.w);
  outPosition = aSeat.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  outNormal = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
}
`;
