import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { getProvider } from "./providers.js";

const CONFIG_FILE = "northstar.config.json";

export async function loadConfig() {
  try {
    const raw = await fs.readFile(CONFIG_FILE, "utf8");
    return JSON.parse(raw);
  } catch {
    throw new Error("No northstar.config.json found. Run `northstar init` first.");
  }
}

export async function loadOrInitConfig() {
  try {
    const config = await loadConfig();
    return ensureConfigReady(config);
  } catch {
    console.log("Northstar is not configured yet. Let's set it up.");
    return initConfig();
  }
}

export async function initConfig() {
  const rl = readline.createInterface({ input, output });

  const suggestedProvider = await suggestProvider();
  const goal = await ask(
    rl,
    "Goal",
    "Find 1% unique open-source AI agent infrastructure ideas"
  );
  const niche = await ask(
    rl,
    "Niche",
    "AI agents, agent security, evals, memory, developer tools"
  );
  const provider = await askProvider(rl, suggestedProvider);
  const obsidianVault = await ask(
    rl,
    "Obsidian vault path",
    path.resolve("NorthstarVault")
  );
  const ideasPerRun = Number(await ask(rl, "Ideas per run", "5"));
  const sources = (await ask(rl, "Sources", "github,hackernews,arxiv"))
    .split(",")
    .map((source) => source.trim())
    .filter(Boolean);

  rl.close();

  const config = {
    goal,
    niche,
    provider,
    ideasPerRun,
    sources,
    maxSourcesPerCollector: 6,
    maxSourcesTotal: 40,
    minimumScore: 70,
    obsidianVault: path.resolve(obsidianVault)
  };

  await fs.writeFile(CONFIG_FILE, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`Created ${CONFIG_FILE}`);
  await printProviderHint(config.provider);
  return config;
}

async function ask(rl, label, fallback) {
  const answer = await rl.question(`${label} [${fallback}]: `);
  return answer.trim() || fallback;
}

async function askProvider(rl, fallback) {
  console.log("\nChoose how Northstar should think:");
  console.log("  1. Claude Code subscription");
  console.log("  2. Codex subscription");
  console.log("  3. Mock mode for testing");
  const answer = await rl.question(`Provider [${fallback}]: `);
  const normalized = (answer.trim() || fallback).toLowerCase();

  if (["1", "claude", "claude-code"].includes(normalized)) return "claude-code";
  if (["2", "codex", "codex-cli"].includes(normalized)) return "codex-cli";
  if (["3", "mock"].includes(normalized)) return "mock";
  return fallback;
}

async function ensureConfigReady(config) {
  if (config.provider && config.provider !== "mock") return config;

  console.log("Northstar is currently configured in mock mode.");
  console.log("Mock mode is useful for testing, but it returns canned ideas.");

  const suggestedProvider = await suggestProvider();
  const rl = readline.createInterface({ input, output });
  const answer = await rl.question(`Switch to ${suggestedProvider}? [Y/n]: `);
  const shouldSwitch = !answer.trim() || answer.trim().toLowerCase().startsWith("y");
  rl.close();

  if (!shouldSwitch) return config;

  const nextConfig = {
    ...config,
    provider: suggestedProvider
  };
  await fs.writeFile(CONFIG_FILE, `${JSON.stringify(nextConfig, null, 2)}\n`);
  console.log(`Updated ${CONFIG_FILE}`);
  await printProviderHint(nextConfig.provider);
  return nextConfig;
}

async function suggestProvider() {
  if (await getProvider("claude-code").available()) return "claude-code";
  if (await getProvider("codex-cli").available()) return "codex-cli";
  return "mock";
}

async function printProviderHint(providerId) {
  const provider = getProvider(providerId);
  const available = await provider.available();

  if (providerId === "mock") {
    console.log("Using mock mode. Install Claude Code or Codex CLI later for real research.");
    return;
  }

  if (!available) {
    console.log(provider.setupHint);
    return;
  }

  console.log(`Using ${providerId}. Run \`northstar doctor\` to verify it before long runs.`);
}
