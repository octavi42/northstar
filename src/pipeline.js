import { getProvider } from "./providers.js";
import { exportRun } from "./obsidian.js";

export async function runPipeline(config) {
  const provider = getProvider(config.provider);
  const available = await provider.available();

  if (!available) {
    throw new Error(`Provider '${provider.id}' is not available. ${provider.setupHint}`);
  }

  console.log(`[northstar] Goal: ${config.goal}`);
  console.log(`[northstar] Niche: ${config.niche}`);
  console.log(`[northstar] Provider: ${provider.id}`);
  console.log("[northstar] Generating and scoring ideas...");

  const result = await provider.runJson(buildPrompt(config));
  const ideas = normalizeIdeas(result.ideas ?? []).slice(0, config.ideasPerRun);

  await exportRun(config, ideas);
  console.log(`[northstar] Exported ${ideas.length} ideas to ${config.obsidianVault}`);
}

function buildPrompt(config) {
  return `You are Northstar, a long-running research agent.

Goal: ${config.goal}
Niche: ${config.niche}

Generate ${config.ideasPerRun} deeply technical open-source project ideas.
Optimize for ideas that are 1% unique, useful, technically impressive, and likely to get GitHub traction.

Return only valid JSON:
{
  "ideas": [
    {
      "name": "string",
      "pitch": "string",
      "uniqueness": 1,
      "technicalDepth": 1,
      "realPain": 1,
      "ossPotential": 1,
      "demoPower": 1,
      "founderFit": 1,
      "distribution": 1,
      "critique": "string",
      "buildPath": "string",
      "nextAction": "string"
    }
  ]
}`;
}

function normalizeIdeas(ideas) {
  return ideas.map((idea) => {
    const score = weightedScore(idea);
    return {
      ...idea,
      score
    };
  }).sort((a, b) => b.score - a.score);
}

function weightedScore(idea) {
  const weights = {
    uniqueness: 0.2,
    technicalDepth: 0.2,
    realPain: 0.15,
    ossPotential: 0.15,
    demoPower: 0.1,
    founderFit: 0.1,
    distribution: 0.1
  };

  const total = Object.entries(weights).reduce((sum, [key, weight]) => {
    return sum + Number(idea[key] ?? 0) * weight * 10;
  }, 0);

  return Math.round(total);
}
