import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/Yanu/node_modules/playwright/index.js");

const BASE_URL = "http://127.0.0.1:8000";
const SHOT_DIR = path.resolve("../outputs/presentation_ready/screenshots");
fs.mkdirSync(SHOT_DIR, { recursive: true });

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl"],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 920 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => pageErrors.push(String(err)));

  // 1. Overview / Asset Intelligence
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-testid="asset-inspector-card"]');
  await page.waitForTimeout(800);

  const canvasBox = await page.locator('[data-testid="threejs-viewport"] canvas').boundingBox();
  assert(canvasBox && canvasBox.width > 200 && canvasBox.height > 150, "3D Three.js canvas must render with non-zero dimensions");
  await page.screenshot({ path: path.join(SHOT_DIR, "01_overview_3d_asset.png"), fullPage: true });
  console.log("PASS: Overview + 3D viewport rendered", canvasBox);

  // 2. Component inspection + Timestamp Invariance
  const tsBefore = await page.locator('[data-testid="clock-timestamp"]').innerText();
  await page.click('[data-testid="apu-pill-reservoir_tanks"]');
  await page.waitForTimeout(400);
  const panelText1 = await page.locator('[data-testid="component-sensor-panel"]').innerText();
  assert(panelText1.includes("Downstream Air Reservoirs"), "Sensor panel must update to Downstream Air Reservoirs");

  await page.click('[data-testid="apu-pill-dryer_towers"]');
  await page.waitForTimeout(400);
  const panelText2 = await page.locator('[data-testid="component-sensor-panel"]').innerText();
  assert(panelText2.includes("Twin-Tower Air Dryer"), "Sensor panel must update to Twin-Tower Air Dryer");

  const tsAfter = await page.locator('[data-testid="clock-timestamp"]').innerText();
  assert.equal(tsAfter, tsBefore, "Selecting APU components must NOT alter replay timestamp");
  console.log("PASS: Component inspection & timestamp invariance verified:", tsAfter);

  // 3. 2D Schematic fallback toggle & camera reset
  await page.click('[data-testid="toggle-3d-2d-btn"]');
  await page.waitForSelector('[data-testid="schematic-2d-fallback"]');
  await page.screenshot({ path: path.join(SHOT_DIR, "02_2d_schematic_fallback.png"), fullPage: false });
  await page.click('[data-testid="toggle-3d-2d-btn"]');
  await page.waitForSelector('[data-testid="threejs-viewport"]');
  await page.click('[data-testid="reset-camera-btn"]');
  console.log("PASS: 2D schematic fallback & camera reset verified");

  // 4. Historical Replay + Shared Playback Clock
  await page.click('[data-testid="nav-replay"]');
  await page.waitForSelector('[data-testid="operating-state-badge"]');
  await page.waitForSelector('[data-testid="detection-status-badge"]');
  await page.waitForTimeout(700);

  const tsReplayStart = await page.locator('[data-testid="clock-timestamp"]').innerText();
  await page.click('[data-testid="step-forward-btn"]');
  await page.waitForTimeout(500);
  const tsStepped = await page.locator('[data-testid="clock-timestamp"]').innerText();
  assert.notEqual(tsStepped, tsReplayStart, "+15m step forward must advance replay timestamp");

  await page.click('[data-testid="play-pause-btn"]');
  await page.waitForTimeout(1600);
  await page.click('[data-testid="play-pause-btn"]');
  const tsPlayed = await page.locator('[data-testid="clock-timestamp"]').innerText();
  assert.notEqual(tsPlayed, tsStepped, "Play/Pause playback must advance shared clock");

  await page.selectOption('[data-testid="model-select"]', "E03_residual");
  await page.waitForTimeout(500);
  await page.selectOption('[data-testid="model-select"]', "E06_STRL");
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SHOT_DIR, "03_historical_replay.png"), fullPage: true });
  console.log("PASS: Replay playback & model switching verified:", tsReplayStart, "->", tsPlayed);

  // 5. Remaining 5 Workstation Views
  await page.click('[data-testid="nav-sensors"]');
  await page.waitForTimeout(700);
  assert((await page.locator(".js-plotly-plot").count()) >= 2, "Sensor Explorer must render Plotly charts");
  await page.screenshot({ path: path.join(SHOT_DIR, "04_sensor_explorer.png"), fullPage: true });

  await page.click('[data-testid="nav-state"]');
  await page.waitForTimeout(600);
  assert((await page.locator(".js-plotly-plot").count()) >= 2, "Operating State must render Plotly charts");

  await page.click('[data-testid="nav-recovery"]');
  await page.waitForTimeout(700);
  assert((await page.locator(".js-plotly-plot").count()) >= 4, "Recovery Analysis must render 4 Plotly charts");
  await page.screenshot({ path: path.join(SHOT_DIR, "05_recovery_analysis.png"), fullPage: true });

  await page.click('[data-testid="nav-comparison"]');
  await page.waitForTimeout(600);
  await page.getByText("Phase 1.6 Retrospective Exploratory").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOT_DIR, "06_model_comparison.png"), fullPage: true });

  await page.click('[data-testid="nav-events"]');
  await page.waitForTimeout(800);
  const evText = await page.locator(".content-body").innerText();
  assert(evText.includes("Event 4 Persistence Case Study"), "Event Investigation must show Event 4 case study");
  await page.screenshot({ path: path.join(SHOT_DIR, "07_event_investigation.png"), fullPage: true });

  await browser.close();

  assert.equal(consoleErrors.length, 0, `Console errors detected: ${consoleErrors.join(" | ")}`);
  assert.equal(pageErrors.length, 0, `Page errors detected: ${pageErrors.join(" | ")}`);
  console.log("ALL E2E WORKSTATION CHECKS PASSED WITH 0 CONSOLE/PAGE ERRORS!");
}

main().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
