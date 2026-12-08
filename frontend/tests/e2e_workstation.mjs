import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.METROGUARD_URL || "http://127.0.0.1:8000";
const SHOT_FREEZE_DIR = path.resolve(process.env.METROGUARD_SHOT_DIR || "../outputs/scientific_freeze/screenshots");
fs.mkdirSync(SHOT_FREEZE_DIR, { recursive: true });

function gitMeta() {
  try {
    const sha = execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();
    const branch = execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf-8" }).trim();
    return { sha, shortSha: sha.slice(0, 7), branch };
  } catch {
    return { sha: "unknown", shortSha: "unknown", branch: "unknown" };
  }
}

async function saveShot(page, name, fullPage = true) {
  const p1 = path.join(SHOT_FREEZE_DIR, name);
  await page.screenshot({ path: p1, fullPage });
}

async function runViewportChecks(browser, viewport, takeAllShots) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  let expectSimulatedFetchFailure = false;
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      if (expectSimulatedFetchFailure && (txt.includes("ERR_FAILED") || txt.includes("503"))) return;
      consoleErrors.push(txt);
    }
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // 1. Overview + default M01_R2_residual_k3 + Simple/Engineering View + 3D canvas
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="asset-inspector-card"]');
  await page.waitForSelector('[data-testid="ai-decision-inspector"]');
  await page.waitForTimeout(900);

  const selectedModel = await page.locator('[data-testid="model-select"]').inputValue();
  assert.equal(selectedModel, "M01_R2_residual_k3", "Default demo model must be M01_R2_residual_k3");

  const simpleReason = await page.locator('[data-testid="decision-reason-text"]').innerText();
  await page.click('[data-testid="nav-settings"]');
  await page.waitForSelector('[data-testid="settings-page"]');
  await page.selectOption('[data-testid="settings-detail-mode"]', "engineering");
  await page.click('[data-testid="nav-overview"]');
  await page.waitForSelector('[data-testid="decision-reason-text"]');
  await page.waitForTimeout(200);
  const engReason = await page.locator('[data-testid="decision-reason-text"]').innerText();
  assert.notEqual(engReason, simpleReason, "Engineering View must show distinct technical evidence from Simple View");
  await page.click('[data-testid="nav-settings"]');
  await page.waitForSelector('[data-testid="settings-page"]');
  await page.selectOption('[data-testid="settings-detail-mode"]', "simple");
  await page.click('[data-testid="nav-overview"]');
  await page.waitForSelector('[data-testid="threejs-viewport"] canvas');
  await page.waitForTimeout(200);

  const canvasBox = await page.locator('[data-testid="threejs-viewport"] canvas').boundingBox();
  assert(canvasBox && canvasBox.width > 200 && canvasBox.height > 150, "3D Three.js canvas must render cleanly");
  if (viewport.width === 1280 && viewport.height === 720) {
    assert(canvasBox.y <= 240, `Expected 1280x720 above-fold canvas y <= 240 CSS px, got ${canvasBox.y}`);
    assert(await page.locator('[data-testid="studio-breadcrumb"]').isVisible(), "Asset Studio breadcrumb must be visible");
  }
  if (takeAllShots) {
    await saveShot(page, "01_overview_3d_asset.png", true);
  } else {
    await saveShot(page, "08_overview_1920x1080.png", false);
  }
  console.log(`PASS [${viewport.width}x${viewport.height}]: Overview, Simple/Eng View, 3D viewport`);

  // 2. Component inspection + Timestamp Invariance
  const tsBefore = await page.locator('[data-testid="clock-timestamp"]').innerText();
  await page.click('[data-testid="apu-pill-reservoir_tanks"]');
  await page.waitForTimeout(350);
  assert((await page.locator('[data-testid="component-sensor-panel"]').innerText()).includes("Downstream Air Reservoirs"));
  await page.click('[data-testid="apu-pill-dryer_towers"]');
  await page.waitForTimeout(350);
  assert((await page.locator('[data-testid="component-sensor-panel"]').innerText()).includes("Twin-Tower Air Dryer"));
  assert.equal(await page.locator('[data-testid="clock-timestamp"]').innerText(), tsBefore, "Component selection must NOT change replay timestamp");

  // 3. 2D schematic fallback + camera reset
  await page.click('[data-testid="toggle-3d-2d-btn"]');
  await page.waitForSelector('[data-testid="schematic-2d-fallback"]');
  if (takeAllShots) await saveShot(page, "02_2d_schematic_fallback.png", false);
  await page.click('[data-testid="toggle-3d-2d-btn"]');
  await page.waitForSelector('[data-testid="threejs-viewport"]');
  await page.click('[data-testid="reset-camera-btn"]');
  console.log(`PASS [${viewport.width}x${viewport.height}]: Component invariance + 2D fallback`);

  // Jump to First Alarm check from Overview -> opens Replay at 2020-07-15 15:02:00 with Active Anomaly Alarm
  if (takeAllShots) {
    await page.click('[data-testid="jump-first-alarm-event_4"]');
    await page.waitForFunction(() => {
      const pill = document.querySelector('[data-testid="active-provenance-pill"]');
      const clock = document.querySelector('[data-testid="clock-timestamp"]');
      return pill?.getAttribute("data-sync-state") === "confirmed"
        && pill?.getAttribute("data-confirmed-model") === "M01_R2_residual_k3"
        && clock?.textContent?.includes("2020-07-15 15:02:00")
        && !clock?.textContent?.includes("pending");
    });
    const tsAtFirstAlarm = await page.locator('[data-testid="clock-timestamp"]').innerText();
    assert(tsAtFirstAlarm.includes("2020-07-15 15:02:00"), `Expected first alarm timestamp 2020-07-15 15:02:00, got: ${tsAtFirstAlarm}`);
    const badgeText = await page.locator('[data-testid="detection-status-badge"]').first().innerText();
    assert(badgeText.toLowerCase().includes("anomaly"), `Expected active anomaly at M01+k3 first alarm, got: ${badgeText}`);
    await page.click('[data-testid="nav-overview"]');
    await page.waitForSelector('[data-testid="asset-inspector-card"]');
  }

  // 4. Historical Replay + Rapid Model Switching (All 10 Registered Models) + Playback
  await page.click('[data-testid="nav-replay"]');
  await page.waitForSelector('[data-testid="operating-state-badge"]');
  await page.waitForSelector('[data-testid="detection-status-badge"]');
  await page.waitForTimeout(500);

  const tsReplayStart = await page.locator('[data-testid="clock-timestamp"]').innerText();
  await page.click('[data-testid="step-forward-btn"]');
  await page.waitForTimeout(450);
  const tsStepped = await page.locator('[data-testid="clock-timestamp"]').innerText();
  assert.notEqual(tsStepped, tsReplayStart, "+15 obs step must advance timestamp");

  await page.click('[data-testid="play-pause-btn"]');
  await page.waitForTimeout(1500);
  await page.click('[data-testid="play-pause-btn"]');
  const tsPlayed = await page.locator('[data-testid="clock-timestamp"]').innerText();
  assert.notEqual(tsPlayed, tsStepped, "Play/Pause must advance shared clock");

  // Verify all 10 registered models switch cleanly without errors
  if (takeAllShots) {
    for (const mId of [
      "M04_IF_R2_k3",
      "M07_M06_k3",
      "E05_IF_LOF_residual",
      "E04_IF_LOF",
      "E03_residual",
      "E02_LOF",
    ]) {
      await page.selectOption('[data-testid="model-select"]', mId);
      await page.waitForSelector(`[data-testid="active-provenance-pill"][data-confirmed-model="${mId}"]`);
    }
  }

  // Model switching between Phase 1.6 (M01+k3) and Phase 1.4 (E06, E01, E00)
  // Technical experiment_id strings intentionally surface under Researcher role (Phase 2.6A/E)
  await page.click('[data-testid="nav-settings"]');
  await page.waitForSelector('[data-testid="settings-page"]');
  await page.click('[data-testid="role-researcher"]');
  await page.click('[data-testid="nav-replay"]');
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-sync-state="confirmed"]');
  await page.selectOption('[data-testid="model-select"]', "E06_STRL");
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="E06_STRL"]');
  assert.equal(await page.locator('[data-testid="active-provenance-pill"]').getAttribute("data-experiment-id"), "phase1_4/run_001");
  await page.selectOption('[data-testid="model-select"]', "E01_IF");
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="E01_IF"]');
  assert((await page.locator(".content-body").innerText()).includes("Not Applicable"));

  // Check Rule-Based Detection consistent naming & fixed rule threshold label (NOT P99.5)
  await page.selectOption('[data-testid="model-select"]', "E00_rule");
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="E00_rule"]');
  const e00InspectorText = await page.locator('[data-testid="ai-decision-inspector"]').innerText();
  assert(e00InspectorText.includes("Fixed Rule Threshold"), "E00_rule must show Fixed Rule Threshold, not P99.5");
  assert(!e00InspectorText.includes("P99.5 Threshold"), "E00_rule must NOT label threshold as P99.5");

  await page.selectOption('[data-testid="model-select"]', "M01_R2_residual_k3");
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="M01_R2_residual_k3"]');
  assert.equal(await page.locator('[data-testid="active-provenance-pill"]').getAttribute("data-experiment-id"), "phase1_6/retrospective_exploratory_001");
  await page.click('[data-testid="nav-settings"]');
  await page.waitForSelector('[data-testid="settings-page"]');
  await page.click('[data-testid="role-supervisor"]');
  await page.click('[data-testid="nav-replay"]');
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-sync-state="confirmed"]');

  if (takeAllShots) await saveShot(page, "03_historical_replay.png", true);
  console.log(`PASS [${viewport.width}x${viewport.height}]: Replay, playback & E/M model switching`);

  // 4b. Delayed API response & rapid model/cursor switching regression check
  if (takeAllShots) {
    let delayedHits = 0;
    await page.route("**/api/replay/slice*", async (route) => {
      const url = route.request().url();
      if (url.includes("model=E06_STRL")) {
        delayedHits += 1;
        await new Promise((r) => setTimeout(r, 900));
      }
      await route.continue();
    });

    await page.selectOption('[data-testid="model-select"]', "E06_STRL");
    // While E06 response is delayed, confirmed provenance pill must explicitly be in syncing state (NOT old M01 data labeled as E06)
    await page.waitForTimeout(80);
    const pillWhileSyncing = await page.locator('[data-testid="active-provenance-pill"]').getAttribute("data-sync-state");
    assert(["pending", "syncing"].includes(pillWhileSyncing), `Must show pending/syncing state rather than stale snapshot under new model, got: ${pillWhileSyncing}`);

    // Rapidly switch cursor + model before delayed E06 resolves
    await page.click('[data-testid="step-forward-btn"]');
    await page.selectOption('[data-testid="model-select"]', "E01_IF");
    await page.click('[data-testid="step-forward-btn"]');
    await page.selectOption('[data-testid="model-select"]', "M01_R2_residual_k3");

    await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="M01_R2_residual_k3"]');
    // Wait long enough for delayed E06 response to arrive out-of-order
    await page.waitForTimeout(1100);
    const confirmedAfterDelay = await page.locator('[data-testid="active-provenance-pill"]').getAttribute("data-confirmed-model");
    assert.equal(confirmedAfterDelay, "M01_R2_residual_k3", "Stale delayed E06 response must NOT overwrite newer M01_R2_residual_k3");
    assert(delayedHits >= 1, "Delayed E06_STRL route must have executed");
    await page.unroute("**/api/replay/slice*");

    // 4c. Unknown R2, unsupported R0 (E06 -> Unknown, never no_alarm), and Negative Score gauge check
    const unkSeek = await page.evaluate(async () => {
      const r = await fetch("/api/replay/seek?timestamp=2020-05-12%2017:49:00");
      return r.json();
    });
    // Scrub to exact unknown R0/R2 window via scrubber input
    await page.locator('[data-testid="timeline-scrubber"]').evaluate((el, val) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(el, String(val));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, unkSeek.cursor_idx);
    await page.waitForSelector(`[data-testid="active-provenance-pill"][data-confirmed-cursor="${unkSeek.cursor_idx}"]`);
    const gaugeModeUnk = await page.locator('[data-testid="score-threshold-gauge"]').getAttribute("data-gauge-mode");
    assert.equal(gaugeModeUnk, "unknown", "Unknown R2 window must render explicit unknown gauge");

    // Check E06_STRL on the same supported_pairs==0 window -> MUST be Unknown, NEVER no_alarm
    await page.selectOption('[data-testid="model-select"]', "E06_STRL");
    await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="E06_STRL"]');
    const e06UnkBadge = await page.locator('[data-testid="detection-status-badge"]').first().innerText();
    assert(e06UnkBadge.toLowerCase().includes("unknown"), `Unsupported R0 in E06_STRL must be unknown, got: ${e06UnkBadge}`);

    // Check negative score gauge explicitly (M04_IF_R2_k3 @ 2020-04-19 04:16:00 has negative z-score)
    const negSeek = await page.evaluate(async () => {
      const r = await fetch("/api/replay/seek?timestamp=2020-04-19%2004:16:00");
      return r.json();
    });
    await page.locator('[data-testid="timeline-scrubber"]').evaluate((el, val) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      setter.call(el, String(val));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, negSeek.cursor_idx);
    await page.selectOption('[data-testid="model-select"]', "M04_IF_R2_k3");
    await page.waitForSelector(`[data-testid="active-provenance-pill"][data-confirmed-model="M04_IF_R2_k3"][data-confirmed-cursor="${negSeek.cursor_idx}"]`);
    const gaugeModeNeg = await page.locator('[data-testid="score-threshold-gauge"]').getAttribute("data-gauge-mode");
    assert.equal(gaugeModeNeg, "negative", "Negative score window must render signed negative gauge");

    // Restore M01+k3 on event_4
    await page.selectOption('[data-testid="model-select"]', "M01_R2_residual_k3");
    await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="M01_R2_residual_k3"]');
    console.log(`PASS [${viewport.width}x${viewport.height}]: Delayed API race guard + Unknown R2/R0 + Negative gauge checks`);
  }

  // 5. Remaining 5 Views + Phase 2.6 regression coverage
  await page.click('[data-testid="nav-sensors"]');
  await page.waitForSelector('[data-testid="confirmed-sensor-readings"]');
  await page.waitForTimeout(650);
  assert((await page.locator(".js-plotly-plot").count()) >= 1);
  await page.getByRole("button", { name: "Sensor relationships" }).click();
  await page.waitForSelector('[data-testid="sensor-relationships-view"]');
  await page.waitForSelector('[data-testid="sensor-relationship-explorer"]');
  assert((await page.locator(".js-plotly-plot").count()) >= 1);
  await page.getByRole("button", { name: "Reference statistics" }).click();
  await page.waitForSelector('[data-testid="sensor-reference-view"]');
  await page.getByRole("button", { name: "Sensor history" }).click();
  if (takeAllShots) await saveShot(page, "04_sensor_explorer.png", true);

  // Switch temporarily to Engineering View to inspect deep technical charts & methodology
  await page.click('[data-testid="nav-settings"]');
  await page.waitForSelector('[data-testid="settings-page"]');
  await page.selectOption('[data-testid="settings-detail-mode"]', "engineering");
  await page.click('[data-testid="nav-state"]');
  await page.waitForTimeout(550);
  assert((await page.locator(".js-plotly-plot").count()) >= 2);
  const detailsOpen = await page.locator(".product-method").getAttribute("open");
  if (detailsOpen === null) {
    await page.locator(".product-method summary").click();
    await page.waitForTimeout(150);
  }
  const stateBodyText = await page.locator(".content-body").innerText();
  assert(stateBodyText.includes("mode of raw sample"), "OperatingStateView must document modal window-state aggregation");

  await page.click('[data-testid="nav-recovery"]');
  await page.waitForSelector('[data-testid="recovery-cursor-evidence"]');
  await page.waitForSelector('[data-testid="recovery-rate-comparison"]');
  await page.waitForSelector('[data-testid="recovery-static-research"]');
  await page.waitForFunction(() => document.querySelectorAll(".js-plotly-plot").length >= 4, null, { timeout: 6000 });
  assert((await page.locator(".js-plotly-plot").count()) >= 4);
  if (takeAllShots) await saveShot(page, "05_recovery_analysis.png", true);

  await page.click('[data-testid="nav-comparison"]');
  await page.waitForTimeout(550);
  await page.getByRole("button", { name: "Previously reviewed benchmark" }).click();
  await page.waitForTimeout(400);
  const tab14Text = await page.locator(".content-body").innerText();
  assert(!tab14Text.includes("Effective Variance Contribution"), "Phase 1.4 tab must NOT leak Phase 1.6 variance chart");
  assert(tab14Text.includes("Rule-Based Detection"), "Phase 1.4 table must label E00_rule as Rule-Based Detection");
  await page.getByRole("button", { name: "Exploratory historical evaluation" }).click();
  await page.waitForTimeout(400);
  if (takeAllShots) await saveShot(page, "06_model_comparison.png", true);

  await page.click('[data-testid="nav-events"]');
  await page.waitForTimeout(750);
  assert((await page.locator(".content-body").innerText()).includes("Event 4 Case Study"));
  await page.waitForSelector('[data-testid="event-jump-onset-btn"]');
  await page.waitForSelector('[data-testid="event-jump-first-alarm-btn"]');
  // Switch Event 4 compare mode to frozen E05 vs E06 -> E06 missed Event 4 -> explicit missed notice
  await page.selectOption('[data-testid="event-compare-mode-select"]', "e05_e06");
  await page.waitForSelector('[data-testid="event-missed-no-alarm-notice"]');
  await page.selectOption('[data-testid="event-compare-mode-select"]', "m01");
  await page.waitForSelector('[data-testid="event-jump-first-alarm-btn"]');
  if (takeAllShots) await saveShot(page, "07_event_investigation.png", true);
  await page.click('[data-testid="event-open-recovery-btn"]');
  await page.waitForSelector('[data-testid="nav-recovery"].active');
  await page.waitForSelector('[data-testid="recovery-cursor-evidence"]');
  await page.click('[data-testid="nav-events"]');
  await page.waitForSelector('[data-testid="event-jump-first-alarm-btn"]');
  await page.click('[data-testid="event-jump-first-alarm-btn"]');
  await page.waitForSelector('[data-testid="active-provenance-pill"][data-confirmed-model="M01_R2_residual_k3"]');
  assert((await page.locator('[data-testid="clock-timestamp"]').innerText()).includes("2020-07-15 15:02:00"));

  // 6. Phase 2.6 / 2.7B.5 Controls, Help Center, Recovery Retention & Context Continuity
  if (takeAllShots) {
    await page.click('[data-testid="nav-recovery"]');
    await page.waitForSelector('[data-testid="recovery-rate-comparison"]');
    expectSimulatedFetchFailure = true;
    try {
      await page.route("**/api/replay/slice*", async (route) => route.abort());
      await page.click('[data-testid="step-forward-btn"]');
      await page.waitForSelector('[data-testid="recovery-sync-banner"][data-sync-state="failed"]');
      assert.equal(await page.locator('[data-testid="recovery-rate-comparison"]').count(), 1, "Recovery must retain last-confirmed snapshot on failure");
      await page.unroute("**/api/replay/slice*");
    } finally {
      expectSimulatedFetchFailure = false;
    }
    await page.click('[data-testid="step-forward-btn"]');
    await page.waitForSelector('[data-testid="recovery-sync-banner"][data-sync-state="confirmed"]');

    await page.click('[data-testid="nav-help"]');
    await page.waitForSelector('[data-testid="help-page"]');
    assert.equal(await page.locator('[data-testid^="help-section-"]').count(), 13, "Help Center must expose all 13 sections");
    await page.click('[data-testid="help-walkthrough-m01"]');
    await page.waitForSelector('[data-testid="event4-case-study-note"]');
    await page.waitForSelector('[data-testid="active-provenance-pill"][data-sync-state="confirmed"][data-confirmed-timestamp="2020-07-15 15:02:00"]');
    await page.click('[data-testid="event-select-event_2"]');
    await page.click('[data-testid="event-open-sensors-btn"]');
    await page.waitForSelector('[data-testid="sensor-investigation-context"]', { state: "attached" });
    await page.click('[data-testid="nav-events"]');
    assert((await page.locator('[data-testid="event-select-event_2"]').getAttribute("class"))?.includes("btn-primary"), "Selected event must persist across navigation");

    await page.click('[data-testid="nav-settings"]');
    await page.waitForSelector('[data-testid="settings-page"]');
    await page.click('[data-testid="theme-dark"]');
    await page.waitForSelector('[data-testid="theme-switcher"][data-resolved-theme="dark"]');
    await page.selectOption('[data-testid="motion-preference"]', "reduced");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.motion), "reduced");
    await page.selectOption('[data-testid="graphics-quality"]', "standard");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.graphics), "standard");
    await page.click('[data-testid="nav-overview"]');
    await page.waitForSelector('[data-testid="asset-inspector-card"]');
    await page.click('[data-testid="studio-apu-assembly"]');
    assert.equal(await page.locator('[data-testid="asset-inspector-card"]').getAttribute("data-studio-mode"), "apu");
    await page.click('[data-testid="apu-pill-dryer_towers"]');
    await page.click('[data-testid="studio-isolate-component"]');
    assert.equal(await page.locator('[data-testid="studio-isolate-component"]').getAttribute("aria-pressed"), "true");
    await page.click('[data-testid="nav-settings"]');
    await page.waitForSelector('[data-testid="settings-page"]');
    await page.click('[data-testid="locale-id"]');
    assert.equal(await page.locator('[data-testid="workstation-experience"]').getAttribute("data-locale"), "id");
    await page.click('[data-testid="locale-en"]');
    await page.click('[data-testid="theme-light"]');
    await page.selectOption('[data-testid="settings-detail-mode"]', "simple");
    await page.selectOption('[data-testid="graphics-quality"]', "low");
    await page.selectOption('[data-testid="motion-preference"]', "system");
    await page.click('[data-testid="settings-back-overview"]');
    await page.waitForSelector('[data-testid="asset-inspector-card"]');
    console.log(`PASS [${viewport.width}x${viewport.height}]: Phase 2.6 theme/motion/studio/locale regression`);
  }
  await page.click('[data-testid="nav-settings"]');
  await page.waitForSelector('[data-testid="settings-page"]');
  await page.selectOption('[data-testid="settings-detail-mode"]', "simple");

  await context.close();
  assert.equal(consoleErrors.length, 0, `Console errors [${viewport.width}x${viewport.height}]: ${consoleErrors.join(" | ")}`);
  assert.equal(pageErrors.length, 0, `Page errors [${viewport.width}x${viewport.height}]: ${pageErrors.join(" | ")}`);
}

async function launchPortableBrowser() {
  const launchArgs = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl"];
  const envExec = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (envExec && fs.existsSync(envExec)) {
    return chromium.launch({ headless: true, executablePath: envExec, args: launchArgs });
  }
  try {
    return await chromium.launch({ headless: true, args: launchArgs });
  } catch {
    // Fallback to existing Playwright browser cache or installed system Edge/Chrome
    const msPwDir = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
    if (fs.existsSync(msPwDir)) {
      const dirs = fs.readdirSync(msPwDir).filter((d) => d.startsWith("chromium-")).sort().reverse();
      for (const d of dirs) {
        const candidate = path.join(msPwDir, d, "chrome-win64", "chrome.exe");
        if (fs.existsSync(candidate)) {
          return chromium.launch({ headless: true, executablePath: candidate, args: launchArgs });
        }
      }
    }
    for (const channel of ["chrome", "msedge"]) {
      try {
        return await chromium.launch({ headless: true, channel, args: launchArgs });
      } catch {
        // continue
      }
    }
    throw new Error("No Chromium/Chrome/Edge executable found. Run 'npx playwright install' or set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH.");
  }
}

async function main() {
  const meta = gitMeta();
  const startedAt = new Date().toISOString();
  console.log("====================================================================");
  console.log("METROGUARD AI — SCIENTIFIC FREEZE GATE (PLAYWRIGHT E2E VERIFICATION)");
  console.log(`Date UTC    : ${startedAt}`);
  console.log(`Branch      : ${meta.branch}`);
  console.log(`Commit SHA  : ${meta.sha}`);
  console.log(`Target URL  : ${BASE_URL}`);
  console.log("====================================================================");
  const browser = await launchPortableBrowser();
  try {
    await runViewportChecks(browser, { width: 1440, height: 900 }, true);
    await runViewportChecks(browser, { width: 1920, height: 1080 }, false);
    await runViewportChecks(browser, { width: 1280, height: 720 }, false);
    console.log(`ALL WORKSTATION E2E CHECKS PASSED AT 1440x900, 1920x1080 AND 1280x720 WITH 0 ERRORS! (Commit ${meta.shortSha})`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
