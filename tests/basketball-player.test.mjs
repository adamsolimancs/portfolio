import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import './game-alias.mjs';

const { Vector3 } = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { BALL_RADIUS } = await import('../src/game/core/constants.ts');
const { GameEvents } = await import('../src/game/core/events.ts');
const { createState } = await import('../src/game/core/state.ts');
const { Rig } = await import('../src/game/player/rig.ts');
const { Body } = await import('../src/game/player/skeleton.ts');

const DT = 1 / 60;
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
const file = readFileSync(new URL('../public/game/player/player.glb', import.meta.url));

/** The real model on the real rig, without a screen. */
const createPlayer = async () => {
  const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '');
  let skeleton;
  scene.traverse((node) => { skeleton ??= node.skeleton; });
  const { gait, tips } = scene.userData;
  const state = createState();
  const rig = new Rig({ state, events: new GameEvents() });
  rig.attach(new Body(skeleton, tips), gait);
  rig.root.add(scene);

  const bones = Object.fromEntries(skeleton.bones.map((bone) => [bone.name, bone]));
  // Every bone rests without a rotation, so a fingertip's offset from the last knuckle is a plain difference.
  const rest = (bone) => (bone?.isBone ? rest(bone.parent).add(bone.position) : new Vector3());
  const offsets = Object.fromEntries(Object.entries(tips).map(([name, tip]) => {
    const last = `${name.slice(0, -1)}3${name.at(-1)}`;
    return [name, { last, offset: new Vector3().fromArray(tip).sub(rest(bones[last])) }];
  }));

  return {
    state,
    bones,
    /** Runs the clock, moving at a steady velocity, and calls `look` after every frame. */
    run(seconds, [vx, vz] = [0, 0], look = () => {}) {
      const { player, ball } = state;
      for (let i = 0; i < Math.round(seconds / DT); i++) {
        state.time += DT;
        player.velocity.set(vx, 0, vz);
        player.position.addScaledVector(player.velocity, DT);
        if (vx || vz) player.heading = Math.atan2(-vx, -vz);
        rig.update(DT);
        rig.anchor(ball.position);
        rig.root.updateMatrixWorld(true);
        look();
      }
    },
    /** Position of a bone in the player's own frame: X right, Y up, −Z ahead. */
    at: (name) => rig.root.worldToLocal(bones[name].getWorldPosition(new Vector3())),
    tip: (name) => rig.root.worldToLocal(bones[offsets[name].last].localToWorld(offsets[name].offset.clone())),
    ball: () => rig.root.worldToLocal(state.ball.position.clone()),
  };
};

/** Middle of the palm, roughly: halfway between the wrist and the first knuckles. */
const palmOf = (player, side) => player.at(`hand${side}`).add(player.at(`middle1${side}`)).multiplyScalar(0.5);

/** Frames in which the ball sits in the right hand, right in the middle of a push. */
const contacts = async (velocity) => {
  const player = await createPlayer();
  const found = [];
  player.run(1, velocity);
  player.run(4, velocity, () => {
    const gap = palmOf(player, 'R').distanceTo(player.ball());
    if (gap > BALL_RADIUS + 0.045) return;
    found.push({
      thumbInside: player.at('pinky1R').x - player.at('thumb2R').x,
      palmAbove: palmOf(player, 'R').y - player.ball().y,
      tips: FINGERS.map((name) => player.tip(`${name}R`).distanceTo(player.ball()) - BALL_RADIUS),
    });
  });
  assert.ok(found.length >= 10, `the hand met the ball in only ${found.length} frames`);
  return found;
};

for (const [name, velocity] of [['standing', [0, 0]], ['jogging', [0, -3]], ['sprinting', [0, -7]]]) {
  test(`${name}, he dribbles with his palm and not the back of his hand`, async () => {
    for (const { thumbInside, palmAbove } of await contacts(velocity)) {
      // Palm down on a right hand puts the thumb on the body's side. Palm up puts it outside.
      assert.ok(palmAbove > 0, 'the hand is under the ball');
      assert.ok(thumbInside > 0.02, `thumb ${thumbInside.toFixed(3)} m toward the body`);
    }
  });

  test(`${name}, his fingers lie on the ball without a gap and without sinking in`, async () => {
    for (const { tips } of await contacts(velocity)) {
      tips.forEach((gap, i) => assert.ok(gap > -0.005 && gap < 0.035, `${FINGERS[i]} is ${(gap * 1000).toFixed(0)} mm from the ball`));
    }
  });
}

// Seen from behind, a forearm that points forward looks like an arm that ends at the elbow.
for (const [name, velocity, drop] of [['standing', [0, 0], 0.2], ['walking', [0, -2], 0.05]]) {
  test(`${name}, his free arm hangs beside him where it can be seen from behind`, async () => {
    const player = await createPlayer();
    player.run(2, velocity);
    player.run(2, velocity, () => {
      const [shoulder, elbow, wrist] = ['upperArmL', 'foreArmL', 'handL'].map(player.at);
      assert.ok(elbow.y - wrist.y > drop, `the hand is only ${(elbow.y - wrist.y).toFixed(2)} m below the elbow`);
      assert.ok(wrist.x < shoulder.x, 'the hand is hidden in front of the body');
    });
  });
}

test('the fingers of the free hand curl a little, and the little finger curls most', async () => {
  const player = await createPlayer();
  player.run(2);
  const curl = FINGERS.map((name) => {
    const [first, second, third] = [1, 2, 3].map((k) => player.at(`${name}${k}L`));
    return second.clone().sub(first).angleTo(player.tip(`${name}L`).sub(third));
  });
  assert.ok(curl.every((angle) => angle > 0.3 && angle < 1.8), `curls ${curl.map((angle) => angle.toFixed(2))}`);
  assert.ok(curl[3] > curl[0], 'all fingers bend alike');
});

test('no bone breaks or jumps while he starts, turns, sprints and stops', async () => {
  const player = await createPlayer();
  player.run(1);
  const last = {};
  let fastest = 0;
  const watch = () => {
    for (const [name, bone] of Object.entries(player.bones)) {
      assert.ok(bone.matrixWorld.elements.every(Number.isFinite), `${name} is not a number`);
    }
    for (const name of ['handL', 'handR']) {
      const now = player.at(name);
      if (last[name]) fastest = Math.max(fastest, now.distanceTo(last[name]) / DT);
      last[name] = now;
    }
  };
  for (const velocity of [[0, -3], [3, 0], [-3, 0], [0, -7], [0, 0], [0, 3], [0, 0]]) player.run(1, velocity, watch);
  assert.ok(fastest < 14, `a hand moved at ${fastest.toFixed(1)} m/s against the body`);
});
