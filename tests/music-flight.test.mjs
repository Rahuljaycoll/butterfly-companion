import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { innerWidth: 1280, innerHeight: 720 };
const { PhysicsWorld } = await import('../src/physics.js');
const { MusicFlightController, MAX_MUSIC_FLY_SPEED, ROAM_SPEED } = await import('../src/effects/music-follow.js');

test('music flight stays slow under fast cursor movement and roams after 3s idle', () => {
  const phys = new PhysicsWorld();
  phys.x = 300;
  phys.y = 500;
  const flight = new MusicFlightController();

  for (let i = 0; i < 40; i++) {
    const out = flight.update({ shouldFly: true, physics: phys, cursorX: 1100, cursorY: 220, scale: 1, dt: 0.033, level: 0.6 });
    assert.equal(out.roaming, false);
    assert.ok(Math.hypot(phys.vx, phys.vy) <= MAX_MUSIC_FLY_SPEED + 0.5);
  }

  let out;
  for (let i = 0; i < 100; i++) {
    out = flight.update({ shouldFly: true, physics: phys, cursorX: 1100, cursorY: 220, scale: 1, dt: 0.033, level: 0.6 });
  }
  assert.equal(out.roaming, true);
  assert.ok(Math.hypot(phys.vx, phys.vy) <= ROAM_SPEED + 5);

  const phases = new Set();
  for (let i = 0; i < 420; i++) {
    out = flight.update({ shouldFly: true, physics: phys, cursorX: 1100, cursorY: 220, scale: 1, dt: 0.033, level: 0.5 });
    phases.add(out.roamPhase);
  }
  assert.equal(phases.has('move'), true);
  assert.equal(phases.has('pause'), true);

  out = flight.update({ shouldFly: true, physics: phys, cursorX: 400, cursorY: 320, scale: 1, dt: 0.033, level: 0.6 });
  assert.equal(out.roaming, false);

  out = flight.update({ shouldFly: false, physics: phys, cursorX: 400, cursorY: 320, scale: 1, dt: 0.033, level: 0 });
  assert.equal(out.flying, false);
  assert.equal(out.justStopped, true);
});
