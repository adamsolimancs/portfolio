import assert from 'node:assert/strict';
import test from 'node:test';
import './game-alias.mjs';

const { Vector3 } = await import('three');
const { BALL_RADIUS, HOOP, COURT } = await import('../src/game/core/constants.ts');
const { GameEvents } = await import('../src/game/core/events.ts');
const { createRandom } = await import('../src/game/core/random.ts');
const { BallPhysics } = await import('../src/game/play/physics.ts');
const { RIM_CENTER, distanceToRim, gradeRelease, missOffset, pointsFrom, solveLaunch, timingWindow } = await import('../src/game/play/shot.ts');

const createBall = () => {
  const ball = { position: new Vector3(), velocity: new Vector3(), spin: new Vector3(), held: false };
  const events = new GameEvents();
  return { ball, events, physics: new BallPhysics(ball, events) };
};

/** Shoots from a spot on the floor and runs until the shot is decided. */
const shoot = (x, z, long = 0, side = 0, releaseHeight = 2.7) => {
  const { ball, events, physics } = createBall();
  const hits = [];
  let net = null;
  events.on('ball:hit', ({ surface }) => hits.push(surface));
  events.on('ball:net', (payload) => { net = payload; });
  ball.position.set(x, releaseHeight, z);
  const forward = new Vector3(-x, 0, RIM_CENTER.z - z).normalize();
  const target = RIM_CENTER.clone().addScaledVector(forward, long);
  target.x += -forward.z * side;
  target.z += forward.x * side;
  physics.launch(solveLaunch(ball.position, target, new Vector3()), new Vector3(), true);
  for (let i = 0; i < 60 * 8 && physics.shot.live; i++) physics.update(1 / 60);
  const result = { ...physics.shot, hits: [...hits] };
  for (let i = 0; i < 20; i++) physics.update(1 / 60);
  return { ...result, net };
};

const SPOTS = [[0, -8.15], [0, -5.2], [7, -12], [-7, -12], [5.4, -7.4], [-3, -10], [0.6, -11.6], [0, 0], [4, 10]];

test('a perfectly aimed shot is a clean swish from everywhere on the floor', () => {
  for (const [x, z] of SPOTS) {
    const shot = shoot(x, z);
    assert.ok(shot.made, `missed from ${x}, ${z}`);
    assert.deepEqual(shot.hits, [], `touched ${shot.hits} from ${x}, ${z}`);
    assert.equal(shot.net?.clean, true);
  }
});

test('every perfect-window release drops, including the built-in variation', () => {
  const random = createRandom(3);
  for (const [x, z] of SPOTS) {
    const difficulty = { distance: distanceToRim(x, z), speed: 0, streak: 0 };
    const window = timingWindow(difficulty);
    for (let i = 0; i < 40; i++) {
      const charge = 1 + (random() * 2 - 1) * window.perfect;
      const { long, side } = missOffset(charge, window, difficulty, random);
      assert.ok(shoot(x, z, long, side).made, `missed from ${x}, ${z} by ${long}, ${side}`);
    }
  }
});

test('slightly mistimed threes sometimes rattle in and badly mistimed ones almost never do', () => {
  const random = createRandom(11);
  const difficulty = { distance: 7.5, speed: 0, streak: 0 };
  const window = timingWindow(difficulty);
  const rate = (from, to) => {
    let made = 0;
    for (let i = 0; i < 400; i++) {
      const size = from + (to - from) * random();
      const { long, side } = missOffset(1 + (random() < 0.5 ? -size : size), window, difficulty, random);
      if (shoot(0, -5.225, long, side).made) made++;
    }
    return made / 400;
  };
  const good = rate(window.perfect, window.good);
  const bad = rate(window.good, window.good + 0.3);
  assert.ok(good > 0.25 && good < 0.7, `good releases drop ${good}`);
  assert.ok(bad < 0.08, `bad releases drop ${bad}`);
});

test('early is short and late is long', () => {
  const difficulty = { distance: 7.5, speed: 0, streak: 0 };
  const window = timingWindow(difficulty);
  assert.ok(missOffset(0.7, window, difficulty, () => 0.5).long < 0);
  assert.ok(missOffset(1.3, window, difficulty, () => 0.5).long > 0);
  assert.equal(gradeRelease(1, window), 'perfect');
  assert.equal(gradeRelease(1 - window.good * 0.9, window), 'slightly-early');
  assert.equal(gradeRelease(1.3, window), 'late');
});

test('the timing window tightens with distance and movement, and never closes', () => {
  const at = (distance, speed = 0) => timingWindow({ distance, speed, streak: 0 }).perfect;
  assert.ok(at(3) > at(7.5));
  assert.ok(at(7.5) > at(7.5, 5));
  assert.ok(at(26, 7) > 0);
});

test('the three-point line follows the arc and the straight corners', () => {
  assert.equal(pointsFrom(0, -HOOP.rimZ + COURT.threeRadius + 0.05), 3);
  assert.equal(pointsFrom(0, -HOOP.rimZ + COURT.threeRadius - 0.05), 2);
  assert.equal(pointsFrom(COURT.threeCornerX + 0.05, -13.5), 3);
  assert.equal(pointsFrom(-COURT.threeCornerX + 0.05, -13.5), 2);
});

test('a dropped ball bounces lower each time and comes to rest on the floor', () => {
  const { ball, physics } = createBall();
  ball.position.set(2, 1.8, 2);
  physics.launch(new Vector3(), new Vector3(), false);
  let peak = 0;
  let rising = false;
  for (let i = 0; i < 60 * 14; i++) {
    physics.update(1 / 60);
    if (physics.floorHits === 1) peak = Math.max(peak, ball.position.y);
    rising ||= Number.isNaN(ball.position.y);
  }
  assert.ok(!rising);
  assert.ok(peak > 0.95 && peak < 1.4, `first bounce reached ${peak}`);
  assert.ok(Math.abs(ball.position.y - BALL_RADIUS) < 0.01);
});

test('the ball never tunnels through the backboard or stays wedged above the floor', () => {
  const random = createRandom(5);
  for (let i = 0; i < 300; i++) {
    const { ball, physics } = createBall();
    ball.position.set((random() - 0.5) * 8, 2.5, -4 - random() * 5);
    const target = new Vector3((random() - 0.5) * 1.6, 3 + random() * 0.9, -HOOP.boardZ);
    physics.launch(solveLaunch(ball.position, target, new Vector3()), new Vector3(), true);
    for (let t = 0; t < 60 * 9; t++) {
      const before = ball.position.z;
      physics.update(1 / 60);
      const crossed = before > -HOOP.boardZ && ball.position.z < -HOOP.boardZ - 0.05;
      const facingBoard = Math.abs(ball.position.x) < 0.9 && ball.position.y > 2.95 && ball.position.y < 3.9;
      assert.ok(!(crossed && facingBoard), 'went through the glass');
      assert.ok(Number.isFinite(ball.position.y));
    }
    assert.ok(ball.position.y < 1.5, `still up at ${ball.position.y}`);
  }
});

test('shots from right under the rim stay finite and cannot go in from below', () => {
  const random = createRandom(9);
  for (let i = 0; i < 400; i++) {
    const { ball, physics } = createBall();
    ball.position.set((random() - 0.5) * 1.2, 1.6 + random() * 1.1, RIM_CENTER.z + (random() - 0.5) * 0.7);
    const launch = solveLaunch(ball.position, RIM_CENTER, new Vector3());
    assert.ok(Number.isFinite(launch.lengthSq()) && launch.length() < 20, `launch ${launch.toArray()}`);
    const inside = Math.hypot(ball.position.x, ball.position.z - RIM_CENTER.z) < HOOP.rimRadius * 0.4;
    physics.launch(launch, new Vector3(), true);
    for (let t = 0; t < 60 * 6; t++) physics.update(1 / 60);
    if (inside) assert.equal(physics.shot.made, false);
    assert.ok(ball.position.y < 1.5);
  }
});

const { createState } = await import('../src/game/core/state.ts');
const { COMEBACK, Game, INTRO_SECONDS } = await import('../src/game/play/game.ts');
const { CHARGE_TIME } = await import('../src/game/play/shot.ts');

/** Runs the rules without a renderer. The anchor stands in for the player's hands. */
const createMatch = (mode = 'comeback') => {
  const state = createState();
  const events = new GameEvents();
  const controls = { x: 0, y: 0, sprint: false, shooting: false, shootPressedAt: 0, shootReleasedAt: 0 };
  const game = new Game(state, events, controls);
  const log = [];
  for (const name of ['shot:made', 'shot:missed', 'clock:zero', 'game:overtime', 'game:buzzer', 'ball:caught']) {
    events.on(name, (payload) => log.push({ name, ...payload }));
  }
  let now = 1000;
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      now += 1000 / 60;
      const dt = (1 / 60) * game.timeScale;
      game.update(dt, now);
      const { position, action } = state.player;
      const height = action === 'charge' ? 2.3 : 1;
      game.carryBall(new Vector3(position.x, position.y + height, position.z - 0.3), dt);
    }
  };
  const shoot = (seconds = CHARGE_TIME) => {
    controls.shooting = true;
    controls.shootPressedAt = now;
    run(seconds);
    controls.shooting = false;
    controls.shootReleasedAt = now;
  };
  const names = () => log.map(({ name }) => name);
  game.start(mode);
  return { state, controls, game, log, names, run, shoot };
};

test('the clock waits for the camera, then runs', () => {
  const match = createMatch();
  match.run(INTRO_SECONDS - 0.1);
  assert.equal(match.state.clock, COMEBACK.seconds);
  match.run(1.1);
  assert.ok(match.state.clock < COMEBACK.seconds && match.state.clock > COMEBACK.seconds - 1.2);
});

test('a perfect release from the starting spot scores three and the ball comes back', () => {
  const match = createMatch();
  match.shoot();
  match.run(4);
  assert.equal(match.state.home, COMEBACK.home + 3);
  assert.equal(match.state.streak, 1);
  assert.deepEqual(match.names(), ['shot:made', 'ball:caught']);
  assert.equal(match.log[0].clean, true);
  assert.equal(match.state.ball.held, true);
});

test('letting go far too early misses and ends the streak', () => {
  const match = createMatch();
  match.shoot();
  match.run(4);
  match.shoot(0.15);
  match.run(4);
  assert.equal(match.state.home, COMEBACK.home + 3);
  assert.equal(match.state.streak, 0);
  assert.equal(match.log.find(({ name }) => name === 'shot:missed').streakLost, 1);
});

test('a shot in the air at the horn still counts and can win it', () => {
  const match = createMatch();
  match.run(INTRO_SECONDS + 0.1);
  match.state.home = COMEBACK.away - 2;
  match.state.clock = 1;
  match.shoot();
  match.run(6);
  assert.deepEqual(match.names(), ['clock:zero', 'shot:made', 'game:buzzer']);
  const made = match.log[1];
  assert.ok(made.buzzerBeater && made.takesLead);
  assert.equal(match.log[2].won, true);
  assert.equal(match.state.phase, 'over');
});

test('holding the ball at the horn is too late', () => {
  const match = createMatch();
  match.run(INTRO_SECONDS + 0.1);
  match.state.home = COMEBACK.away - 2;
  match.state.clock = 0.4;
  match.shoot();
  match.run(5);
  assert.deepEqual(match.names(), ['clock:zero', 'game:buzzer']);
  assert.equal(match.log[1].won, false);
});

test('a tie at the horn goes to overtime', () => {
  const match = createMatch();
  match.run(INTRO_SECONDS + 0.1);
  match.state.home = COMEBACK.away;
  match.state.clock = 0.5;
  match.run(1);
  assert.equal(match.state.phase, 'playing');
  assert.equal(match.state.overtime, true);
  assert.ok(match.state.clock > COMEBACK.overtime - 1);
});

test('running at the rim turns a shot into a dunk worth two', () => {
  const match = createMatch('shootaround');
  match.controls.y = 1;
  match.controls.sprint = true;
  match.run(0.85);
  match.shoot(0.05);
  match.controls.y = 0;
  assert.equal(match.state.player.action, 'dunk');
  match.run(1);
  const made = match.log.find(({ name }) => name === 'shot:made');
  assert.equal(made.dunk, true);
  assert.equal(made.points, 2);
  match.run(3);
  assert.equal(match.state.player.position.y, 0);
  assert.equal(match.state.ball.held, true);
});

test('the player stays on the floor and shootaround never ends', () => {
  const match = createMatch('shootaround');
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    match.controls.x = x;
    match.controls.y = y;
    match.run(8);
    assert.ok(Math.abs(match.state.player.position.x) < COURT.halfWidth + 0.5);
    assert.ok(Math.abs(match.state.player.position.z) < COURT.halfLength + 0.5);
  }
  assert.equal(match.state.phase, 'playing');
});
