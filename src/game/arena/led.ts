/**
 * Makes a flat image look like it is shown on LEDs. Up close you see a grid of lit dots, and from
 * further away the grid fades out before it can shimmer.
 */
export const LED = `
  /** 1 when single LEDs are big enough on screen to show, 0 when they are not. */
  float ledNear(vec2 cell) {
    vec2 size = fwidth(cell);
    return 1.0 - smoothstep(0.08, 0.27, max(size.x, size.y));
  }
  vec4 ledSample(sampler2D image, vec2 uv, vec2 grid, float near) {
    vec2 snapped = (floor(uv * grid) + 0.5) / grid;
    return textureGrad(image, mix(uv, snapped, near), dFdx(uv), dFdy(uv));
  }
  /** The dark gaps between the dots. Brightness is kept the same on average. */
  float ledMask(vec2 cell, float near) {
    vec2 p = abs(fract(cell) - 0.5);
    float dot = 1.0 - smoothstep(0.3, 0.46, max(p.x, p.y));
    return mix(1.0, 0.2 + 1.2 * dot, near * 0.9);
  }`;
