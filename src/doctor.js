import { getProvider } from "./providers.js";

export async function doctor(config) {
  const provider = getProvider(config.provider);
  const available = await provider.available();

  console.log("Northstar doctor");
  console.log(`Provider: ${provider.id}`);
  console.log(`Provider available: ${available ? "yes" : "no"}`);
  console.log(`Obsidian vault: ${config.obsidianVault}`);
  console.log(`Sources: ${(config.sources ?? []).join(", ") || "github, hackernews, arxiv"}`);
  console.log(`Ideas per run: ${config.ideasPerRun}`);

  if (provider.id === "mock") {
    console.log("Mode: mock output only. Use `northstar init` or edit northstar.config.json to choose claude-code or codex-cli for real research.");
  }

  if (!available && provider.id !== "mock") {
    console.log(provider.setupHint);
  }
}
