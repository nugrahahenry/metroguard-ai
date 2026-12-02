import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.METROGUARD_URL || "http://127.0.0.1:8000";
const SHOT_24_DIR = path.resolve("../outputs/phase2_4/screenshots");
const SHOT_PRES_DIR = path.resolve("../outputs/presentation_ready/screenshots");
fs.mkdirSync(SHOT_24_DIR, { recursive: true });
fs.mkdirSync(SHOT_PRES_DIR, { recursive: true });

async function saveShot(page, name, fullPage = true) {
  const p1 = path.join(SHOT_24_DIR, name);
  const p2 = path.join(SHOT_PRES_DIR, name);
  await page.screenshot({ path: p1, fullPage });
  fs.copyFileSync(p1, p2);
}

async function runViewportChecks(browser, viewport, takeAllShots) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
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
  await page.click('[data-testid="btn-engineering-view"]');
  await page.waitForTimeout(200);
  const engReason = await page.locator('[data-testid="decision-reason-text"]').innerText();
  assert.notEqual(engReason, simpleReason, "Engineering View must show distinct technical evidence from Simple View");
  await page.click('[data-testid="btn-simple-view"]');
  await page.waitForTimeout(200);

  const canvasBox = await page.locator('[data-testid="threejs-viewport"] canvas').boundingBox();
  assert(canvasBox && canvasBox.width > 200 && canvasBox.height > 150, "3D Three.js canvas must render cleanly");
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

  // 4. Historical Replay + Rapid Model Switching + Playback
  await page.click('[data-testid="nav-replay"]');
  await page.waitForSelector('[data-testid="operating-state-badge"]');
  await page.waitForSelector('[data-testid="detection-status-badge"]');
  await page.waitForTimeout(700);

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

  // Model switching between Phase 1.6 (M01+k3) and Phase 1.4 (E06, E01)
  await page.selectOption('[data-testid="model-select"]', "E06_STRL");
  await page.waitForTimeout(450);
  assert((await page.locator('[data-testid="active-provenance-pill"]').innerText()).includes("phase1_4/run_001"));
  await page.selectOption('[data-testid="model-select"]', "E01_IF");
  await page.waitForTimeout(350);
  assert((await page.locator(".content-body").innerText()).includes("Not Applicable"));
  await page.selectOption('[data-testid="model-select"]', "M01_R2_residual_k3");
  await page.waitForTimeout(550);
  assert((await page.locator('[data-testid="active-provenance-pill"]').innerText()).includes("phase1_6/retrospective_exploratory_001"));

  if (takeAllShots) await saveShot(page, "03_historical_replay.png", true);
  console.log(`PASS [${viewport.width}x${viewport.height}]: Replay, playback & E/M model switching`);

  // 5. Remaining 5 Views
  await page.click('[data-testid="nav-sensors"]');
  await page.waitForTimeout(650);
  assert((await page.locator(".js-plotly-plot").count()) >= 2);
  if (takeAllShots) await saveShot(page, "04_sensor_explorer.png", true);

  await page.click('[data-testid="nav-state"]');
  await page.waitForTimeout(550);
  assert((await page.locator(".js-plotly-plot").count()) >= 2);

  await page.click('[data-testid="nav-recovery"]');
  await page.waitForTimeout(650);
  assert((await page.locator(".js-plotly-plot").count()) >= 4);
  if (takeAllShots) await saveShot(page, "05_recovery_analysis.png", true);

  await page.click('[data-testid="nav-comparison"]');
  await page.waitForTimeout(550);
  await page.getByText("Phase 1.4 Frozen Benchmark").click();
  await page.waitForTimeout(400);
  const tab14Text = await page.locator(".content-body").innerText();
  assert(!tab14Text.includes("Effective Variance Contribution"), "Phase 1.4 tab must NOT leak Phase 1.6 variance chart");
  await page.getByText("Phase 1.6 Retrospective Exploratory").click();
  await page.waitForTimeout(400);
  if (takeAllShots) await saveShot(page, "06_model_comparison.png", true);

  await page.click('[data-testid="nav-events"]');
  await page.waitForTimeout(750);
  assert((await page.locator(".content-body").innerText()).includes("Event 4 Case Study"));
  if (takeAllShots) await saveShot(page, "07_event_investigation.png", true);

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
  const browser = await launchPortableBrowser();
  try {
    await runViewportChecks(browser, { width: 1440, height: 900 }, true);
    await runViewportChecks(browser, { width: 1920, height: 1080 }, false);
    console.log("ALL PHASE 2.4 PORTABLE E2E CHECKS PASSED AT 1440x900 AND 1920x1080 WITH 0 ERRORS!");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
