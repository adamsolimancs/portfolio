const STEP = 1 / 480;

/** A damped spring that pulls `value` toward `target`. Kick it to make something rattle. */
export const createSpring = (hertz: number, looseDamping: number) => {
  const omega = hertz * Math.PI * 2;
  let leftover = 0;
  const spring = {
    value: 0,
    velocity: 0,
    target: 0,
    damping: looseDamping,
    kick(velocity: number) {
      spring.velocity += velocity;
    },
    /** Pulls the spring to `target` and keeps it there without bouncing, until `release`. */
    hold(target: number) {
      spring.target = target;
      spring.damping = 0.8;
    },
    release() {
      spring.target = 0;
      spring.damping = looseDamping;
    },
    /** `floor` is a hard stop: the spring bounces off it. */
    step(dt: number, floor = -Infinity) {
      leftover = Math.min(leftover + dt, 0.1);
      while (leftover >= STEP) {
        leftover -= STEP;
        const force = (spring.target - spring.value) * omega * omega - 2 * spring.damping * omega * spring.velocity;
        spring.velocity += force * STEP;
        spring.value += spring.velocity * STEP;
        if (spring.value < floor) {
          spring.value = floor;
          spring.velocity *= -0.4;
        }
      }
    },
    get resting() {
      return Math.abs(spring.value) + Math.abs(spring.target) < 1e-5 && Math.abs(spring.velocity) < 1e-4;
    },
  };
  return spring;
};
