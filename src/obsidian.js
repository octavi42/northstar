import fs from "node:fs/promises";
import path from "node:path";

export async function exportRun(config, ideas) {
  const today = new Date().toISOString().slice(0, 10);
  const ideasDir = path.join(config.obsidianVault, "Ideas");
  const leaderboardsDir = path.join(config.obsidianVault, "Leaderboards");
  const runsDir = path.join(config.obsidianVault, "Runs");

  await fs.mkdir(ideasDir, { recursive: true });
  await fs.mkdir(leaderboardsDir, { recursive: true });
  await fs.mkdir(runsDir, { recursive: true });

  for (const idea of ideas) {
    await fs.writeFile(
      path.join(ideasDir, `${slugify(idea.name)}.md`),
      renderIdea(idea)
    );
  }

  await fs.writeFile(
    path.join(leaderboardsDir, "Top Ideas.md"),
    renderLeaderboard(ideas)
  );

  await fs.writeFile(
    path.join(runsDir, `${today}.md`),
    renderRun(config, ideas)
  );
}

export async function printLeaderboard(config) {
  const file = path.join(config.obsidianVault, "Leaderboards", "Top Ideas.md");
  try {
    const markdown = await fs.readFile(file, "utf8");
    console.log(markdown);
  } catch {
    throw new Error("No leaderboard found. Run `northstar run` first.");
  }
}

function renderIdea(idea) {
  return `---
score: ${idea.score}
uniqueness: ${idea.uniqueness}
technical_depth: ${idea.technicalDepth}
oss_potential: ${idea.ossPotential}
status: researching
---

# ${idea.name}

${idea.pitch}

## Score

- Total: ${idea.score}
- Uniqueness: ${idea.uniqueness}
- Technical depth: ${idea.technicalDepth}
- Real pain: ${idea.realPain}
- Open-source potential: ${idea.ossPotential}
- Demo power: ${idea.demoPower}
- Founder fit: ${idea.founderFit}
- Distribution: ${idea.distribution}

## Critique

${idea.critique}

## Build Path

${idea.buildPath}

## Next Action

${idea.nextAction}
`;
}

function renderLeaderboard(ideas) {
  const rows = ideas
    .map((idea, index) => {
      return `| ${index + 1} | [[${idea.name}]] | ${idea.score} | ${idea.pitch} |`;
    })
    .join("\n");

  return `# Top Ideas

| Rank | Idea | Score | Pitch |
|---:|---|---:|---|
${rows}
`;
}

function renderRun(config, ideas) {
  return `# Northstar Run

Goal: ${config.goal}

Niche: ${config.niche}

Provider: ${config.provider}

Ideas generated: ${ideas.length}
`;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
