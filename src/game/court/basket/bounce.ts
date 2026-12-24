import type { Material, WebGLProgramParametersWithUniforms } from "three";

/** Light that the bright maple throws back up, on a surface that faces straight down. */
const BOUNCE = "vec3(1.0, 0.9, 0.78) * 1.8";

/**
 * Adds the glow of the floor to a standard material. The arena's lamps hang overhead, so without
 * this everything on the basket that faces the shooter would be close to black.
 */
export const applyBounce = (shader: WebGLProgramParametersWithUniforms) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <lights_fragment_maps>",
    /* glsl */ `
#include <lights_fragment_maps>
float bounceDown = 0.5 - 0.5 * inverseTransformDirection(geometryNormal, viewMatrix).y;
irradiance += ${BOUNCE} * bounceDown;`,
  );
};

export const withBounce = <T extends Material>(material: T): T => {
  material.onBeforeCompile = applyBounce;
  return material;
};
