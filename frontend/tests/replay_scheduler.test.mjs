import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const src = fs.readFileSync(path.resolve("frontend/src/replayScheduler.ts"), "utf8");
const out = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const mod = { exports: {} };
const fn = new Function("exports", "require", "module", out);
fn(mod.exports, () => ({}), mod);
const { createBoundedReplayController, nextPlaybackDelayMs } = mod.exports;

// 1. Backpressure math checks
assert.equal(nextPlaybackDelayMs(100, 650, 80), 550);
assert.equal(nextPlaybackDelayMs(900, 650, 80), 80);

// 2. Manual fake clock verifying zero starvation when API latency > 650ms (e.g. 900ms)
let now = 0;
let nextId = 1;
const queue = new Map();
const fakeTimers = {
  setTimeout: (cb, ms) => {
    const id = nextId++;
    queue.set(id, { at: now + ms, cb });
    return id;
  },
  clearTimeout: (id) => {
    queue.delete(id);
  },
  now: () => now,
};

const runDue = (targetTime) => {
  while (true) {
    let earliest = null;
    for (const [id, task] of queue.entries()) {
      if (task.at <= targetTime && (!earliest || task.at < earliest.task.at)) {
        earliest = { id, task };
      }
    }
    if (!earliest) break;
    queue.delete(earliest.id);
    now = earliest.task.at;
    earliest.task.cb();
  }
  now = targetTime;
};

let cursor = 1000;
const dispatched = [];
const confirmed = [];

const ctrl = createBoundedReplayController({
  timers: fakeTimers,
  targetIntervalMs: 650,
  debounceMs: 80,
  minFrameGapMs: 80,
  onDispatch: (req, seq, isPlaybackStep) => {
    dispatched.push({ req: { ...req }, seq, isPlaybackStep, at: now });
    // Simulate a slow 900ms API response exceeding 650ms playback interval
    fakeTimers.setTimeout(() => {
      confirmed.push({ seq, cursorIdx: req.cursorIdx, at: now });
      ctrl.notifySettled(seq);
    }, 900);
  },
  onAdvancePlayback: () => {
    cursor += 5;
    ctrl.requestSlice({ model: "M01_R2_residual_k3", cursorIdx: cursor, lookback: 240 }, true);
  },
});

// Initial load request -> settles at 980ms
ctrl.requestSlice({ model: "M01_R2_residual_k3", cursorIdx: cursor, lookback: 240 }, false);
ctrl.setPlaying(true);

// Advance 3500ms: even though API takes 900ms (> 650ms), playback NEVER starves or overlaps requests!
runDue(3500);
assert.ok(confirmed.length >= 3, `Expected >= 3 confirmed snapshots over 3500ms slow playback, got ${confirmed.length}`);
for (let i = 1; i < dispatched.length; i += 1) {
  assert.ok(
    dispatched[i].at - dispatched[i - 1].at >= 900,
    `Requests overlapped without backpressure: ${dispatched[i].at} vs ${dispatched[i - 1].at}`,
  );
}

// 3. Stale manual response cannot clear newer in-flight state
ctrl.setPlaying(false);
const seqA = ctrl.requestSlice({ model: "E06_STRL", cursorIdx: 2000, lookback: 240 }, false);
runDue(now + 85); // dispatch E06
const seqB = ctrl.requestSlice({ model: "M01_R2_residual_k3", cursorIdx: 2015, lookback: 240 }, false);
ctrl.notifySettled(seqA); // Stale notify must NOT mark latest request settled!
assert.equal(ctrl.getState().hasDebounce, true, "New debounced request must still be pending");

ctrl.dispose();
console.log("PASS replay scheduler: backpressure, slow-API non-starvation, stale suppression");
