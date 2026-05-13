import fs from "node:fs/promises";
import path from "node:path";

export async function exportRun(config, run) {
  const today = new Date().toISOString().slice(0, 10);
  const ideasDir = path.join(config.obsidianVault, "Ideas");
  const problemsDir = path.join(config.obsidianVault, "Problems");
  const sourcesDir = path.join(config.obsidianVault, "Sources");
  const leaderboardsDir = path.join(config.obsidianVault, "Leaderboards");
  const runsDir = path.join(config.obsidianVault, "Runs");

  await Promise.all([
    fs.mkdir(ideasDir, { recursive: true }),
    fs.mkdir(problemsDir, { recursive: true }),
    fs.mkdir(sourcesDir, { recursive: true }),
    fs.mkdir(leaderboardsDir, { recursive: true }),
    fs.mkdir(runsDir, { recursive: true })
  ]);

  for (const idea of run.ideas) {
    await fs.writeFile(
      path.join(ideasDir, `${slugify(idea.name)}.md`),
      renderIdea(idea, run)
    );
  }

  for (const problem of run.problems) {
    await fs.writeFile(
      path.join(problemsDir, `${slugify(problem.statement).slice(0, 80)}.md`),
      renderProblem(problem, run)
    );
  }

  await fs.writeFile(
    path.join(sourcesDir, `${today}-sources.md`),
    renderSources(run.sources)
  );

  await fs.writeFile(
    path.join(leaderboardsDir, "Top Ideas.md"),
    renderLeaderboard(run.ideas)
  );

  await fs.writeFile(
    path.join(runsDir, `${today}-run-${run.runId}.md`),
    renderRun(config, run)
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

function renderIdea(idea, run) {
  const scoreRows = Object.entries(idea.scores ?? {})
    .map(([key, value]) => `- ${label(key)}: ${value}`)
    .join("\n");
  const competitors = (idea.competitors ?? [])
    .map((item) => `- [${item.title}](${item.url}) (${item.source})`)
    .join("\n") || "- None found";
  const citations = (idea.citations ?? [])
    .map((url) => `- ${url}`)
    .join("\n") || "- None";

  return `---
score: ${idea.score}
uniqueness: ${idea.scores?.uniqueness ?? ""}
technical_depth: ${idea.scores?.technicalDepth ?? ""}
oss_potential: ${idea.scores?.ossPotential ?? ""}
demo_power: ${idea.scores?.demoPower ?? ""}
status: researching
run_id: ${run.runId}
---

# ${idea.name}

${idea.pitch}

## Score

- Total: ${idea.score}
${scoreRows}

## Critique

${idea.critique}

## Build Path

${idea.buildPath}

## First GitHub Issue

${idea.nextAction}

## Adjacent Projects And Competitors

${competitors}

## Citations

${citations}
`;
}

function renderProblem(problem, run) {
  const sources = (problem.sourceUrls ?? [])
    .map((url) => `- ${url}`)
    .join("\n") || "- None";

  return `---
run_id: ${run.runId}
audience: ${JSON.stringify(problem.audience ?? "")}
---

# ${problem.statement}

Audience: ${problem.audience ?? ""}

## Evidence

${problem.evidence ?? ""}

## Sources

${sources}
`;
}

function renderSources(sources) {
  const rows = sources.map((source) => {
    return `| ${source.source} | [${escapePipe(source.title)}](${source.url}) | ${source.date ?? ""} | ${escapePipe(JSON.stringify(source.signals ?? {}))} |`;
  }).join("\n");

  return `# Sources

| Source | Title | Date | Signals |
|---|---|---|---|
${rows}
`;
}

function renderLeaderboard(ideas) {
  const rows = ideas
    .map((idea, index) => {
      return `| ${index + 1} | [[${idea.name}]] | ${idea.score} | ${idea.scores?.uniqueness ?? ""} | ${idea.scores?.technicalDepth ?? ""} | ${idea.pitch} |`;
    })
    .join("\n");

  return `# Top Ideas

| Rank | Idea | Score | Uniqueness | Technical Depth | Pitch |
|---:|---|---:|---:|---:|---|
${rows}
`;
}

function renderRun(config, run) {
  return `# Northstar Run ${run.runId}

Goal: ${config.goal}

Niche: ${config.niche}

Provider: ${config.provider}

## Queries

${run.queries.map((query) => `- ${query}`).join("\n")}

## Counts

- Sources: ${run.sources.length}
- Problems: ${run.problems.length}
- Ideas: ${run.ideas.length}
- Reviews: ${run.reviews.length}
`;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function label(value) {
  return value.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
}

function escapePipe(value) {
  return String(value).replace(/\|/g, "\\|");
}
