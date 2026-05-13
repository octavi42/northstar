import { getProvider } from "./providers.js";

export async function doctor(config) {
  const provider = getProvider(config.provider);
  const available = await provider.available();

  console.log("Northstar doctor");
  console.log(`Provider: ${provider.id}`);
  console.log(`Provider available: ${available ? "yes" : "no"}`);
  console.log(`Obsidian vault: ${config.obsidianVault}`);

  if (!available && provider.id !== "mock") {
    console.log(provider.setupHint);
  }
}
