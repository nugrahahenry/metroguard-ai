import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Compile the actual scheduler, not a second implementation of its logic.
const source = readFileSync(new URL('../src/components/assetStudio/frameScheduler.ts', import.meta.url), 'utf8');
const { outputText, diagnostics } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext, strict: true },
  reportDiagnostics: true,
});
assert.equal(diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
const { createFrameScheduler } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
let id = 0;
const pending = new Map();
const clock = { request: cb => { pending.set(++id, cb); return id; }, cancel: key => pending.delete(key) };
let draws = 0, moving = false;
const scheduler = createFrameScheduler(clock, () => { draws++; return moving; });
function tick() {
  const [key, cb] = pending.entries().next().value;
  pending.delete(key);
  cb(draws * 16);
}
scheduler.request(); scheduler.request(); assert.equal(pending.size, 1, 'coalescing');
tick(); assert.equal(draws, 1); assert.equal(pending.size, 0, 'idle');
moving = true; scheduler.request(); tick(); assert.equal(pending.size, 1, 'continuous motion');
tick(); moving = false; tick(); assert.equal(pending.size, 0, 'stop');
scheduler.request(); scheduler.setVisible(false); assert.equal(pending.size, 0, 'hidden cancellation');
scheduler.request(); assert.equal(pending.size, 0, 'hidden request');
scheduler.setVisible(true); assert.equal(pending.size, 1, 'visible wake');
tick(); assert.equal(pending.size, 0);
scheduler.request(); scheduler.dispose(); assert.equal(pending.size, 0, 'dispose');
scheduler.request(); assert.equal(pending.size, 0, 'no wake after dispose');
console.log('PASS frame scheduler: coalescing, idle, motion, stop, visibility, disposal');
