import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Mesh, NoColorSpace, RepeatWrapping, ShaderMaterial, type Texture } from "three";

import { at, samplePath } from "@/game/arena/bowl";
import { LED } from "@/game/arena/led";
import { createCanvas, drawText, measureText } from "@/game/arena/lettering";
import { RIBBON } from "@/game/arena/mezzanine";
import { REGION, regionUv } from "@/game/arena/scoreboard/board";
import type { Show } from "@/game/arena/show";
import type { SharedUniforms } from "@/game/arena/surface";
import { COLOR, LAYER } from "@/game/core/constants";
import { arcLength } from "@/game/core/seating";
import type { GameContext } from "@/game/core/types";

const HEIGHT = RIBBON.top - RIBBON.bottom;
/** Rows of LEDs from the bottom to the top of the ribbon. */
const ROWS = 56;
const STRIP = { width: 4096, height: 64 };
/** The score is shown in the middle of every side, as wide as its picture needs. */
const PANEL_WIDTH = HEIGHT * (REGION.ribbon[2] / REGION.ribbon[3]);

const IDLE_LINE = ["MADISON SQUARE GARDEN", "NEW YORK KNICKS", "THE WORLD'S MOST FAMOUS ARENA", "LET'S GO KNICKS"];

/** White text on black, one line high, that repeats without a seam. */
const createStrip = () => {
  const g = createCanvas(STRIP.width, STRIP.height);
  const texture = new CanvasTexture(g.canvas);
  texture.colorSpace = NoColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 8;
  const size = 42;
  const top = (STRIP.height - size) / 2;

  const draw = (phrases: readonly string[], weight: number) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, STRIP.width, STRIP.height);
    const style = { size, weight, tracking: 0.75 };
    // As many whole copies as fit, spread evenly, each followed by a small square.
    const natural = phrases.reduce((sum, phrase) => sum + measureText(phrase, style) + 110, 0);
    const copies = Math.max(1, Math.floor(STRIP.width / natural));
    const extra = (STRIP.width / copies - natural) / phrases.length;
    let x = 0;
    for (let i = 0; i < copies * phrases.length; i++) {
      const phrase = phrases[i % phrases.length];
      const width = measureText(phrase, style);
      const gap = 110 + extra;
      drawText(g, phrase, { ...style, x: x + gap / 2, y: top, color: "#f00" });
      g.fillStyle = "#0f0";
      g.save();
      g.translate(x + width + gap, STRIP.height / 2);
      g.rotate(Math.PI / 4);
      g.fillRect(-9, -9, 18, 18);
      g.restore();
      x += width + gap;
    }
    texture.needsUpdate = true;
  };
  return { texture, draw };
};

/** Meters around the ring from u = 0. */
const travelTo = (u: number) => {
  let sum = 0;
  for (let segment = 0; segment < u; segment++) sum += arcLength(segment, Math.min(u, segment + 1), RIBBON.offset);
  return sum;
};
const AROUND = travelTo(8);
/** Meters one strip covers, stretched a little so a whole number of strips closes the ring. */
const STRIP_METERS = AROUND / Math.round(AROUND / ((STRIP.width / STRIP.height) * HEIGHT));

/** `along` holds meters from the middle of the nearest side, and meters around the whole ring. */
const buildGeometry = () => {
  const positions: number[] = [];
  const along: number[] = [];
  const heights: number[] = [];
  const centers = [0.5, 2.5, 4.5, 6.5];
  const middles = centers.map(travelTo);
  const columns = samplePath(0, 8);
  for (let i = 1; i < columns.length; i++) {
    const [u0, u1] = [columns[i - 1], columns[i]];
    const [s0, s1] = [travelTo(u0), travelTo(u1)];
    // Distances are measured from one middle per quad, so they never jump inside a triangle.
    const center = (s0 + s1) / 2;
    const middle = middles.reduce((best, candidate) => {
      const wrap = (value: number) => Math.abs(((value + AROUND * 1.5) % AROUND) - AROUND / 2);
      return wrap(center - candidate) < wrap(center - best) ? candidate : best;
    });
    const shift = Math.round((center - middle) / AROUND) * AROUND;
    const corners: [number, number, number, number][] = [
      [u0, RIBBON.bottom, s0, 0],
      [u1, RIBBON.bottom, s1, 0],
      [u1, RIBBON.top, s1, 1],
      [u0, RIBBON.bottom, s0, 0],
      [u1, RIBBON.top, s1, 1],
      [u0, RIBBON.top, s0, 1],
    ];
    for (const [u, y, travel, v] of corners) {
      positions.push(...at(u, RIBBON.offset, y));
      along.push(travel - middle - shift, travel);
      heights.push(v);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("along", new BufferAttribute(new Float32Array(along), 2));
  geometry.setAttribute("height", new BufferAttribute(new Float32Array(heights), 1));
  return geometry;
};

/** The LED boards around the fascia between the tiers. Text and effects run in the shader. */
export const createRibbons = (ctx: GameContext, show: Show, shared: SharedUniforms, numbers: Texture) => {
  const idle = createStrip();
  const word = createStrip();
  idle.draw(IDLE_LINE, 1.25);
  word.draw(["LET'S GO KNICKS"], 1.6);

  const [left, bottom, width, height] = regionUv(REGION.ribbon);
  const material = new ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uPulse: shared.uPulse,
      uIdle: { value: idle.texture },
      uWord: { value: word.texture },
      uNumbers: { value: numbers },
      /** 0 calm scroll, 1 cue. */
      uCue: { value: 0 },
      uAge: { value: 0 },
      uEnergy: { value: 0 },
      uBack: { value: new Color(COLOR.blue) },
      uAccent: { value: new Color(COLOR.orange) },
      uStrobe: { value: ctx.reducedMotion ? 0 : 1 },
    },
    vertexShader: `
      attribute vec2 along;
      attribute float height;
      varying vec2 vAlong;
      varying float vHeight;
      void main() {
        vAlong = along;
        vHeight = height;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uPulse, uCue, uAge, uEnergy, uStrobe;
      uniform sampler2D uIdle, uWord, uNumbers;
      uniform vec3 uBack, uAccent;
      varying vec2 vAlong;
      varying float vHeight;
      ${LED}
      const float ROWS = ${ROWS.toFixed(1)};
      const float LEDS_PER_METER = ${(ROWS / HEIGHT).toFixed(3)};
      const float STRIP_METERS = ${STRIP_METERS.toFixed(4)};
      const float PANEL = ${(PANEL_WIDTH / 2).toFixed(3)};
      const vec3 BLUE = vec3(0.0, 0.105, 0.40);
      const vec3 ORANGE = vec3(1.0, 0.27, 0.03);

      vec2 strip(sampler2D image, float meters, float near) {
        return ledSample(image, vec2(meters / STRIP_METERS, vHeight), vec2(STRIP_METERS * LEDS_PER_METER, ROWS), near).rg;
      }

      void main() {
        vec2 cell = vec2(vAlong.x * LEDS_PER_METER, vHeight * ROWS);
        float near = ledNear(cell);
        float trim = step(0.93, vHeight) + step(vHeight, 0.07);

        vec2 text = strip(uIdle, vAlong.y - uTime * 2.2, near);
        vec3 calm = BLUE * (0.34 + 0.22 * vHeight);
        calm = mix(calm, vec3(1.0, 0.98, 0.95), text.r);
        calm = mix(calm, ORANGE, max(text.g, trim * 0.85));

        // Cue: blocks of light race away from the middle of every side, then the word holds.
        float away = abs(vAlong.x);
        float chase = fract(away / 9.0 - uAge * 2.6);
        float burst = exp(-uAge * 2.2) * uEnergy;
        vec2 shout = strip(uWord, vAlong.y - uAge * 1.2, near);
        vec3 loud = uBack * mix(0.35, 0.85, smoothstep(0.35, 1.0, chase) * uEnergy + 0.25);
        loud = mix(loud, uAccent, smoothstep(0.8, 0.82, chase) * smoothstep(0.98, 0.96, chase) * (0.3 + 0.7 * uEnergy));
        float strobe = uStrobe * burst * step(0.5, fract(uTime * 7.0 + floor(vAlong.y / 6.0) * 0.5));
        loud += vec3(1.0, 0.9, 0.75) * strobe * 0.8;
        loud = mix(loud, vec3(1.05), shout.r * smoothstep(0.1, 0.3, uAge));
        loud = mix(loud, uAccent, shout.g);

        // A cue spreads outward from the middle of each side.
        float spread = smoothstep(0.0, 1.0, uAge * 60.0 - away) * uCue;
        vec3 color = mix(calm, loud, max(spread, step(0.35, uAge) * uCue));

        if (away < PANEL + 0.12) {
          vec2 uv = vec2(vAlong.x / (PANEL * 2.0) + 0.5, vHeight);
          vec2 image = vec2(${left.toFixed(5)}, ${bottom.toFixed(5)}) + uv * vec2(${width.toFixed(5)}, ${height.toFixed(5)});
          vec3 score = ledSample(uNumbers, image, vec2(PANEL * 2.0 * LEDS_PER_METER, ROWS) / vec2(${width.toFixed(5)}, ${height.toFixed(5)}), near).rgb;
          color = away < PANEL ? score * (1.0 + uPulse * 0.4) : vec3(0.0);
        }
        gl_FragColor = vec4(color * ledMask(cell, near), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

  const mesh = new Mesh(buildGeometry(), material);
  mesh.name = "ribbon boards";
  mesh.matrixAutoUpdate = false;
  mesh.layers.enable(LAYER.REFLECT);
  mesh.layers.enable(LAYER.FEED);

  const { uCue, uAge, uEnergy, uBack, uAccent } = material.uniforms;
  let serial = show.serial;
  return {
    object: mesh,
    update(dt: number) {
      const { cue } = show;
      uAge.value += dt;
      if (cue && serial !== show.serial) {
        serial = show.serial;
        word.draw([cue.ribbon], 1.6);
        uAge.value = 0;
        uCue.value = 1;
        uEnergy.value = cue.energy;
        uBack.value.copy(cue.back);
        uAccent.value.copy(cue.accent);
      }
      if (!cue) uCue.value = Math.max(0, uCue.value - dt / 0.4);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
      idle.texture.dispose();
      word.texture.dispose();
    },
  };
};
