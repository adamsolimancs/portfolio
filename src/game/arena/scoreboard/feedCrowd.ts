import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from "three";

import { at, eachBlock, samplePath, SEAT_PITCH } from "@/game/arena/bowl";
import { LAYER } from "@/game/core/constants";
import { arcLength, ROWS } from "@/game/core/seating";

/**
 * The audience in the television picture. The real crowd is too expensive to draw twice, and behind
 * a long lens it is only a blur of shirts and faces, so each row is one strip with people painted
 * on it. Only the feed camera sees it.
 */
export const createFeedCrowd = () => {
  const positions: number[] = [];
  const places: number[] = [];
  ROWS.forEach((row, index) => {
    if (row.tier !== "lower") return;
    const offset = row.offset + row.depth * 0.6;
    const [bottom, top] = [row.height + 0.3, row.height + 1.4];
    eachBlock(row, (from, to) => {
      const count = Math.floor(arcLength(from, to, offset) / SEAT_PITCH);
      if (count < 1) return;
      const columns = samplePath(from, to);
      for (let i = 1; i < columns.length; i++) {
        const [u0, u1] = [columns[i - 1], columns[i]];
        // Whole numbers are seats. Every row and block starts at another number, so no two look alike.
        const seat = (u: number) => ((u - from) / (to - from)) * count + index * 61 + Math.round(from * 16) * 7;
        const corners = [[u0, 0], [u1, 0], [u1, 1], [u0, 0], [u1, 1], [u0, 1]];
        for (const [u, up] of corners) {
          positions.push(...at(u, offset, up ? top : bottom));
          places.push(seat(u), up);
        }
      }
    });
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute("place", new BufferAttribute(new Float32Array(places), 2));
  const material = new ShaderMaterial({
    vertexShader: `
      attribute vec2 place;
      varying vec2 vPlace;
      void main() {
        vPlace = place;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vPlace;
      float random(float seat, float salt) { return fract(sin(seat * 12.9898 + salt) * 43758.5453); }
      void main() {
        float seat = floor(vPlace.x);
        // Meters from the middle of the seat, and up from the lap.
        vec2 p = vec2((fract(vPlace.x) - 0.5) * 0.55 + (random(seat, 1.0) - 0.5) * 0.07, vPlace.y * 1.1 - random(seat, 2.0) * 0.12);
        float head = length((p - vec2(0.0, 0.76)) / vec2(0.1, 0.13));
        float body = length(max(abs(p - vec2(0.0, 0.26)) - vec2(0.1, 0.22), 0.0)) / 0.12;
        if (min(head, body) > 1.0) discard;
        float pick = random(seat, 3.0);
        vec3 shirt = pick < 0.42 ? vec3(0.01, 0.1, 0.36) : pick < 0.62 ? vec3(0.55, 0.15, 0.02) : pick < 0.78 ? vec3(0.42) : vec3(0.05, 0.045, 0.05);
        vec3 skin = mix(vec3(0.13, 0.06, 0.03), vec3(0.5, 0.29, 0.19), random(seat, 4.0));
        vec3 color = head < 1.0 ? (p.y > 0.81 ? skin * 0.18 : skin) : shirt;
        gl_FragColor = vec4(color * 0.34, 1.0);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = "feed crowd";
  mesh.layers.set(LAYER.FEED);
  mesh.matrixAutoUpdate = false;
  return {
    object: mesh,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
};
