#!/usr/bin/env node
import { initConfig, loadOrInitConfig } from "./config.js";
import { doctor } from "./doctor.js";
import { runPipeline } from "./pipeline.js";
import { printLeaderboard } from "./obsidian.js";
import { startMcpServer } from "./mcp.js";

const command = process.argv[2] ?? "help";
const args = process.argv.slice(3);

async function main() {
  if (command === "init") {
    await initConfig();
    return;
  }

  if (command === "doctor") {
    const config = await loadOrInitConfig();
    await doctor(config);
    return;
  }

  if (command === "run") {
    const config = await loadOrInitConfig();
    await runPipeline(config, parseRunOptions(args));
    return;
  }

  if (command === "leaderboard") {
    const config = await loadOrInitConfig();
    await printLeaderboard(config);
    return;
  }

  if (command === "mcp") {
    const config = await loadOrInitConfig();
    await startMcpServer(config);
    return;
  }

  console.log(`Northstar

Usage:
  northstar init
  northstar doctor
  northstar run [--goal "..."] [--long]
  northstar leaderboard
  northstar mcp
`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

function parseRunOptions(values) {
  const options = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--long") options.long = true;
    if (value === "--goal") {
      options.goal = values[index + 1];
      index += 1;
    }
  }
  return options;
}
