import { BufferAttribute, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from "three";

import type { SharedUniforms } from "@/game/arena/surface";
import { COLOR } from "@/game/core/constants";
import { createRandom } from "@/game/core/random";
import type { GameContext } from "@/game/core/types";

const PIECES = { high: 3200, medium: 1800, low: 800 };
const STREAMERS = { high: 64, medium: 44, low: 24 };
/** Paper lands inside the front wall. */
const FLOOR = { halfX: 11.6, halfZ: 19.6 };
const STREAMER_STEPS = 22;
/** Seconds the paper from a go-ahead basket stays before it fades, so play can go on. */
const SHORT_STAY = 9;

const TINTS = [COLOR.orange, COLOR.blue, COLOR.orange, COLOR.blue, 0xffffff, 0x2f8fe0].map((hex) => new Color(hex));

/** Paper falls at a steady speed, so position is a formula of time and the GPU does all the work. */
const buildPieces = (count: number) => {
  const random = createRandom(19);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  const land = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    land.set([(random() * 2 - 1) * FLOOR.halfX, random() * 0.012, (random() * 2 - 1) * FLOOR.halfZ], i * 3);
    // Delay, speed, tumbling rate, phase.
    fall.set([random() ** 1.6 * 5, 1.7 + random() * 1.3, 2.5 + random() * 6, random() * 6.283], i * 4);
    TINTS[Math.floor(random() * TINTS.length)].toArray(tint, i * 3);
  }
  geometry.setAttribute("land", new InstancedBufferAttribute(land, 3));
  geometry.setAttribute("fall", new InstancedBufferAttribute(fall, 4));
  geometry.setAttribute("tint", new InstancedBufferAttribute(tint, 3));
  geometry.instanceCount = count;
  return geometry;
};

/** Long ribbons thrown from the four corners of the rafters. */
const buildStreamers = (count: number) => {
  const random = createRandom(23);
  const geometry = new InstancedBufferGeometry();
  const strip: number[] = [];
  for (let i = 0; i < STREAMER_STEPS; i++) {
    const [a, b] = [i / STREAMER_STEPS, (i + 1) / STREAMER_STEPS];
    strip.push(a, -0.5, 0, b, -0.5, 0, b, 0.5, 0, a, -0.5, 0, b, 0.5, 0, a, 0.5, 0);
  }
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(strip), 3));
  const land = new Float32Array(count * 3);
  const fall = new Float32Array(count * 4);
  const tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const side = [[-1, -1], [1, 1], [1, -1], [-1, 1]][i % 4];
    const [x, z] = [(random() * 1.5 - 0.5) * side[0] * 10.5, (random() * 1.5 - 0.5) * side[1] * 17];
    land.set([x, side[0], z], i * 3);
    fall.set([random() * 1.6, 3 + random() * 1.4, side[1], random() * 6.283], i * 4);
    TINTS[i % 5].toArray(tint, i * 3);
  }
  geometry.setAttribute("land", new InstancedBufferAttribute(land, 3));
  geometry.setAttribute("fall", new InstancedBufferAttribute(fall, 4));
  geometry.setAttribute("tint", new InstancedBufferAttribute(tint, 3));
  geometry.instanceCount = count;
  return geometry;
};

/** Paper under the court lights: bright near the floor, darker up in the rafters. */
const FRAGMENT = `
  uniform float uFade;
  varying vec3 vTint;
  varying float vLight;
  void main() {
    if (uFade < 0.01) discard;
    gl_FragColor = vec4(vTint * vLight, uFade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const createConfetti = (ctx: GameContext, shared: SharedUniforms) => {
  const { events, quality, state } = ctx;
  const uniforms = {
    /** Seconds since the cannons fired. */
    uAge: { value: 0 },
    uFade: { value: 1 },
    uTime: shared.uTime,
  };
  const make = (vertexShader: string) =>
    new ShaderMaterial({ side: DoubleSide, transparent: true, uniforms, vertexShader, fragmentShader: FRAGMENT });

  const pieceMaterial = make(`
    uniform float uAge;
    attribute vec3 land, tint;
    attribute vec4 fall;
    varying vec3 vTint;
    varying float vLight;
    void main() {
      float age = uAge - fall.x;
      float start = 19.0 + fall.w * 0.25;
      float height = start - age * fall.y;
      float air = step(0.02, height);
      height = max(height, 0.006 + land.y);
      // Flutter fades out as a piece settles, so it does not slide on the floor.
      float loose = smoothstep(0.0, 3.0, height);
      vec3 center = vec3(land.x, height, land.z);
      center.x += sin(age * 1.7 + fall.w) * 0.55 * loose;
      center.z += cos(age * 1.3 + fall.w * 2.0) * 0.55 * loose;

      float turn = fall.w * 3.0 + age * fall.z * air * 0.35;
      float flip = air * age * fall.z;
      vec3 side = vec3(cos(turn), 0.0, sin(turn));
      vec3 up = normalize(vec3(-sin(turn) * cos(flip), sin(flip), cos(turn) * cos(flip)));
      vec3 world = center + (side * position.x * 0.085 + up * position.y * 0.055) * step(0.0, age);
      vec3 normal = cross(side, up);
      vTint = tint;
      vLight = mix(0.16, 0.62, smoothstep(17.0, 3.0, height)) * (0.45 + 0.75 * abs(normal.y));
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    }`);

  const streamerMaterial = make(`
    uniform float uAge;
    attribute vec3 land, tint;
    attribute vec4 fall;
    varying vec3 vTint;
    varying float vLight;
    /** Path of one point of the ribbon: out of the cannon in an arc, down, then laid out on the floor. */
    vec3 path(float age, float s) {
      // Where it touches down, the point stops for good.
      float t = clamp(age, 0.0, 0.35 + 19.2 / fall.y);
      vec3 origin = vec3(land.y * 13.0, 15.0, fall.z * 18.0);
      float out_ = 1.0 - exp(-t * 1.5);
      vec3 p = mix(origin, vec3(land.x, 0.0, land.z), out_);
      p.y = 15.0 + 4.2 * (1.0 - exp(-t * 3.0)) - max(0.0, t - 0.35) * fall.y;
      float down = 1.0 - smoothstep(0.0, 2.5, p.y);
      float curl = mix(0.28, 0.1, down) * out_;
      p.x += sin(s * 19.0 + fall.w + t * 2.2) * curl;
      p.z += cos(s * 16.0 + fall.w * 2.0 + t * 1.9) * curl;
      p.xz += vec2(cos(fall.w), sin(fall.w)) * (s - 0.5) * 2.4 * down;
      p.y = max(p.y, 0.012 + 0.02 * fract(s * 7.0 + fall.w));
      return p;
    }
    void main() {
      float s = position.x;
      float age = uAge - fall.x;
      // The tail trails behind the head.
      vec3 here = path(age - s * 0.8, s);
      vec3 ahead = path(age - (s + 0.02) * 0.8, s + 0.02);
      vec3 along = normalize(ahead - here + vec3(0.0001));
      vec3 wide = normalize(cross(along, vec3(sin(s * 24.0 + fall.w), 0.35, cos(s * 24.0 + fall.w))));
      vec3 world = here + wide * position.y * 0.055 * step(0.0, age - s * 0.8);
      vTint = tint;
      vLight = mix(0.2, 0.6, smoothstep(17.0, 3.0, here.y)) * (0.6 + 0.5 * abs(wide.x));
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    }`);

  const pieces = new Mesh(buildPieces(PIECES[quality.tier]), pieceMaterial);
  const streamers = new Mesh(buildStreamers(STREAMERS[quality.tier]), streamerMaterial);
  const object = new Group();
  object.name = "confetti";
  object.visible = false;
  for (const mesh of [pieces, streamers]) {
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    object.add(mesh);
  }

  let stays = false;
  const clear = () => {
    object.visible = false;
  };
  const fire = (full: boolean) => {
    // A second burst while paper is in the air would make the first one jump.
    if (object.visible && !full) return;
    if (object.visible && full && uniforms.uAge.value < 6 && pieces.visible) {
      stays = true;
      uniforms.uFade.value = 1;
      return;
    }
    object.visible = true;
    pieces.visible = full;
    stays = full;
    uniforms.uAge.value = 0;
    uniforms.uFade.value = 1;
  };

  const offs = [
    events.on("game:start", clear),
    events.on("shot:made", ({ takesLead, buzzerBeater }) => {
      if (buzzerBeater) fire(true);
      else if (takesLead) fire(false);
    }),
    events.on("game:buzzer", ({ won }) => {
      if (won) fire(true);
    }),
  ];

  return {
    object,
    update(dt: number) {
      if (!object.visible) return;
      if (state.phase === "menu") return clear();
      uniforms.uAge.value += dt;
      if (stays) return;
      const left = SHORT_STAY - uniforms.uAge.value;
      uniforms.uFade.value = Math.min(1, left);
      if (left <= 0) clear();
    },
    dispose() {
      offs.forEach((off) => off());
      pieces.geometry.dispose();
      streamers.geometry.dispose();
      pieceMaterial.dispose();
      streamerMaterial.dispose();
    },
  };
};
