import fs from "node:fs/promises";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const CONFIG_FILE = "northstar.config.json";

export async function loadConfig() {
  try {
    const raw = await fs.readFile(CONFIG_FILE, "utf8");
    return JSON.parse(raw);
  } catch {
    throw new Error("No northstar.config.json found. Run `northstar init` first.");
  }
}

export async function initConfig() {
  const rl = readline.createInterface({ input, output });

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
  const provider = await ask(rl, "Provider (claude-code/codex-cli/mock)", "mock");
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
}

async function ask(rl, label, fallback) {
  const answer = await rl.question(`${label} [${fallback}]: `);
  return answer.trim() || fallback;
}
