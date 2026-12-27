import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { innerWidth: 1280, innerHeight: 720 };
const { PhysicsWorld } = await import('../src/physics.js');
const { CompanionFSM, State } = await import('../src/fsm.js');
const { createShuffleBag } = await import('../src/utils/shuffle-bag.js');

function setup() {
  const phys = new PhysicsWorld();
  phys.updateWindowsData({
    workArea: { x: 0, y: 0, width: 1280, height: 680 },
    windows: [
      { hwnd: 10, left: 200, top: 260, right: 700, bottom: 560, z: 0, active: true, title: 'Chrome' },
      { hwnd: 20, left: 820, top: 420, right: 1040, bottom: 600, z: 1, active: false, title: 'Small Popup' },
      { hwnd: 30, left: 250, top: 300, right: 650, bottom: 520, z: 2, active: false, title: 'Hidden' }
    ]
  });
  const fsm = new CompanionFSM(phys);
  fsm.setState(State.IDLE, { force: true });
  return { phys, fsm };
}

test('drag-to-tab snaps from above and below, respects occlusion, and locks manual placement', () => {
  {
    const { phys, fsm } = setup();
    fsm.startDrag();
    phys.moveDrag(420, 210, 0.016);
    fsm.update(0.016);
    assert.equal(fsm.dragDropTarget?.hwnd, 10);
    fsm.endDrag();
    assert.equal(fsm.state, State.SIT_WINDOW);
    assert.equal(phys.groundWindow?.hwnd, 10);
    assert.equal(fsm.manualPlaceHwnd, 10);
  }

  {
    const { phys, fsm } = setup();
    fsm.startDrag();
    phys.moveDrag(450, 310, 0.016);
    fsm.endDrag();
    assert.equal(fsm.state, State.SIT_WINDOW);
    assert.equal(phys.y, 260);
  }

  {
    const { phys } = setup();
    const drop = phys.findDropWindow(450, 305);
    assert.equal(drop?.hwnd, 10);
  }

  {
    const { phys, fsm } = setup();
    fsm.startDrag();
    phys.moveDrag(100, 180, 0.016);
    fsm.update(0.016);
    assert.equal(fsm.dragDropTarget, null);
    fsm.endDrag();
    assert.equal(fsm.state, State.FALLING);
  }

  {
    const { phys, fsm } = setup();
    fsm.startDrag();
    phys.moveDrag(420, 260, 0.016);
    fsm.endDrag();
    for (let i = 0; i < 600; i++) fsm.update(0.02);
    assert.equal(fsm.state, State.SIT_WINDOW);
    assert.equal(phys.groundWindow?.hwnd, 10);
    phys.updateWindowsData({ windows: [] });
    fsm.update(0.02);
    assert.equal(fsm.state, State.FALLING);
  }
});

test('seated gestures and expressions stagger cleanly without collisions', () => {
  const phys = new PhysicsWorld();
  phys.updateWindowsData({
    workArea: { x: 0, y: 0, width: 1280, height: 680 },
    windows: [{ hwnd: 1, left: 200, top: 300, right: 800, bottom: 620, z: 0, active: true, title: 'Chrome' }]
  });
  let simT = 0;
  const events = [];
  const fsm = new CompanionFSM(phys, {
    onExpression: (v) => { if (typeof v === 'object') events.push({ type: 'expr', t: simT }); },
    onSitMessage: () => {}
  });
  fsm.startDrag();
  phys.moveDrag(500, 300, 0.016);
  fsm.endDrag();
  assert.ok(fsm.sitGestureTimer >= 2.5 && fsm.sitGestureTimer <= 4.5);
  assert.ok(fsm.sitExprTimer >= 3.5 && fsm.sitExprTimer <= 6.0);

  let prevG = null;
  for (let i = 0; i < 6000; i++) {
    simT += 0.02;
    fsm.update(0.02);
    if (fsm.activeSitGesture && fsm.activeSitGesture !== prevG) {
      events.push({ type: 'gesture', t: simT });
    }
    prevG = fsm.activeSitGesture;
  }
  assert.ok(events.filter((e) => e.type === 'gesture').length >= 8);
  assert.ok(events.filter((e) => e.type === 'expr').length >= 7);
  for (let i = 1; i < events.length; i++) {
    if (events[i].type !== events[i - 1].type) {
      assert.ok(events[i].t - events[i - 1].t >= 1.9);
    }
  }
});

test('shuffle bag visits every item once before refilling with no boundary repeat', () => {
  for (const [size, cycles] of [[20, 5], [500, 2]]) {
    const bag = createShuffleBag(size);
    let prevLast = -1;
    for (let c = 0; c < cycles; c++) {
      const seen = new Set();
      let first = -1;
      let last = -1;
      for (let i = 0; i < size; i++) {
        const idx = bag.next();
        if (i === 0) first = idx;
        if (i === size - 1) last = idx;
        assert.equal(seen.has(idx), false);
        seen.add(idx);
      }
      assert.equal(seen.size, size);
      if (prevLast !== -1) assert.notEqual(first, prevLast);
      prevLast = last;
    }
  }
});
