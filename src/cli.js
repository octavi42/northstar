#!/usr/bin/env node
import { initConfig, loadConfig } from "./config.js";
import { doctor } from "./doctor.js";
import { runPipeline } from "./pipeline.js";
import { printLeaderboard } from "./obsidian.js";

const command = process.argv[2] ?? "help";

async function main() {
  if (command === "init") {
    await initConfig();
    return;
  }

  if (command === "doctor") {
    const config = await loadConfig();
    await doctor(config);
    return;
  }

  if (command === "run") {
    const config = await loadConfig();
    await runPipeline(config);
    return;
  }

  if (command === "leaderboard") {
    const config = await loadConfig();
    await printLeaderboard(config);
    return;
  }

  console.log(`Northstar

Usage:
  northstar init
  northstar doctor
  northstar run
  northstar leaderboard
`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
