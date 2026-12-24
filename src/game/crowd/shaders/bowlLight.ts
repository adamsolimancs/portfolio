/**
 * Light in the seating bowl, worked out per vertex. The court lamps do not reach past the first
 * rows, so this describes what does: the wash that spills off the court, the cool glow of the
 * screens, and a rim from the house lights that separates one head from the next.
 */
export const BOWL_LIGHT_GLSL = `
uniform vec3 uPulse;

vec3 bowlLight(vec3 p, vec3 n, vec3 toEye, float open) {
  vec2 past = max(abs(p.xz) - vec2(7.6, 14.3), 0.0);
  float away = length(past);

  // Lamps over the court, from in front of and above every seat.
  vec3 toLamps = normalize(vec3(p.x * 0.3, 18.0, p.z * 0.35) - p);
  float wash = 0.95 * exp(-max(away - 4.0, 0.0) / 5.4) + 0.085;
  vec3 light = vec3(1.0, 0.93, 0.82) * wash * max(0.0, dot(n, toLamps) * 0.8 + 0.2);

  // The bright hardwood shines back up into the faces.
  vec3 toFloor = normalize(vec3(clamp(p.x, -5.0, 5.0), 0.0, clamp(p.z, -11.0, 11.0)) - p);
  float bounce = 0.2 * exp(-max(away - 4.0, 0.0) / 10.0) + 0.015;
  light += vec3(1.0, 0.8, 0.56) * bounce * max(0.0, dot(n, toFloor) * 0.6 + 0.4);

  // Scoreboard and ribbon boards.
  vec3 toScreens = normalize(vec3(0.0, 13.0, 0.0) - p);
  float facingScreens = max(0.0, dot(n, toScreens) * 0.75 + 0.25);
  light += (vec3(0.05, 0.085, 0.16) + uPulse) * facingScreens;

  light += mix(vec3(0.012, 0.014, 0.022), vec3(0.03, 0.04, 0.07), n.y * 0.5 + 0.5);

  // Two unit vectors can have a dot product just above 1, and pow of a negative number is NaN.
  float rim = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 2.5) * max(0.0, n.y * 0.6 + 0.4);
  light += (vec3(0.1, 0.15, 0.3) + uPulse * 0.6) * rim;
  return light * open;
}
`;

/** Warm light reflected by the bright floor, for the people who sit right next to it. */
export const FLOOR_BOUNCE_GLSL = `
uniform vec3 uPulse;

vec3 courtBounce(vec3 p, vec3 n) {
  vec3 toFloor = normalize(vec3(clamp(p.x, -5.5, 5.5), 0.35, clamp(p.z, -11.5, 11.5)) - p);
  float facingFloor = max(0.0, dot(n, toFloor) * 0.7 + 0.3);
  vec3 toScreens = normalize(vec3(0.0, 13.0, 0.0) - p);
  return vec3(1.0, 0.82, 0.62) * 0.5 * facingFloor + uPulse * max(0.0, dot(n, toScreens));
}
`;
