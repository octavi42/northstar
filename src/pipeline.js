import { collectNoveltySources, collectSources } from "./collectors.js";
import { openStore } from "./db.js";
import { exportRun } from "./obsidian.js";
import { getProvider } from "./providers.js";

export async function runPipeline(config, options = {}) {
  const provider = getProvider(config.provider);
  const available = await provider.available();

  if (!available) {
    throw new Error(`Provider '${provider.id}' is not available. ${provider.setupHint}`);
  }

  const runtimeConfig = {
    ...config,
    goal: options.goal ?? config.goal,
    long: options.long ?? false
  };
  const store = await openStore(runtimeConfig);
  const runId = await store.createRun();

  console.log(`[northstar] Run: ${runId}`);
  console.log(`[northstar] Goal: ${runtimeConfig.goal}`);
  console.log(`[northstar] Niche: ${runtimeConfig.niche}`);
  console.log(`[northstar] Provider: ${provider.id}`);

  const queries = await scoutQueries(provider, runtimeConfig);
  console.log(`[scout] Generated ${queries.length} queries`);

  const sources = await collectSources(runtimeConfig, queries);
  await store.addSources(runId, sources);
  console.log(`[collect] Collected ${sources.length} sources`);

  const problems = await extractProblems(provider, runtimeConfig, sources);
  await store.addProblems(runId, problems);
  console.log(`[problems] Extracted ${problems.length} problems`);

  const rawIdeas = await generateIdeas(provider, runtimeConfig, problems, sources);
  console.log(`[ideas] Generated ${rawIdeas.length} candidate ideas`);

  const ideas = [];
  const reviews = [];
  for (const idea of rawIdeas.slice(0, Number(runtimeConfig.ideasPerRun ?? 5))) {
    const noveltySources = await collectNoveltySources(runtimeConfig, idea);
    const review = await reviewIdea(provider, runtimeConfig, idea, noveltySources);
    const scored = await scoreIdea(provider, runtimeConfig, idea, review, noveltySources);

    reviews.push({
      ideaName: idea.name,
      reviewer: review.reviewer ?? "critic",
      verdict: review.verdict ?? "reviewed",
      notes: review.notes ?? ""
    });
    ideas.push(scored);

    console.log(`[score] ${scored.score} ${scored.name}`);
  }

  const ranked = ideas
    .filter((idea) => !idea.rejected)
    .sort((a, b) => b.score - a.score);

  await store.addReviews(runId, reviews);
  await store.addIdeas(runId, ranked);
  await store.completeRun(runId);
  await exportRun(runtimeConfig, { runId, queries, sources, problems, ideas: ranked, reviews });

  console.log(`[export] Updated Obsidian vault at ${runtimeConfig.obsidianVault}`);
}

async function scoutQueries(provider, config) {
  const result = await provider.runJson(`NORTHSTAR_TASK: scout_queries

Goal: ${config.goal}
Niche: ${config.niche}

Create targeted search queries for finding overlooked technical open-source project opportunities.
Return only JSON:
{
  "queries": ["string"]
}`);

  const queries = result.queries ?? [];
  return queries.length ? queries : fallbackQueries(config);
}

async function extractProblems(provider, config, sources) {
  const result = await provider.runJson(`NORTHSTAR_TASK: extract_problems

Goal: ${config.goal}
Niche: ${config.niche}

Sources:
${renderSources(sources)}

Extract concrete problems that a deeply technical open-source project could solve.
Prefer painful, current, repeated problems with evidence.

Return only JSON:
{
  "problems": [
    {
      "statement": "string",
      "audience": "string",
      "evidence": "string",
      "sourceUrls": ["string"]
    }
  ]
}`);

  return (result.problems ?? []).slice(0, 20);
}

async function generateIdeas(provider, config, problems, sources) {
  const result = await provider.runJson(`NORTHSTAR_TASK: generate_ideas

Goal: ${config.goal}
Niche: ${config.niche}

Problems:
${JSON.stringify(problems, null, 2)}

High-signal sources:
${renderSources(sources.slice(0, 15))}

Generate deeply technical open-source project ideas.
Each idea must have a clear user, strong demo, open-source wedge, and non-obvious technical mechanism.

Return only JSON:
{
  "ideas": [
    {
      "name": "string",
      "pitch": "string",
      "citations": ["string"]
    }
  ]
}`);

  return (result.ideas ?? []).slice(0, 12);
}

async function reviewIdea(provider, config, idea, noveltySources) {
  return provider.runJson(`NORTHSTAR_TASK: review_idea

Goal: ${config.goal}
Idea:
${JSON.stringify(idea, null, 2)}

Potential competitors and adjacent sources:
${renderSources(noveltySources)}

Act as an adversarial reviewer. Attack uniqueness, distribution, technical depth, demo power, and whether this is only a feature.

Return only JSON:
{
  "reviewer": "critic",
  "verdict": "promising | weak | reject",
  "notes": "string"
}`);
}

async function scoreIdea(provider, config, idea, review, noveltySources) {
  const result = await provider.runJson(`NORTHSTAR_TASK: score_idea

Goal: ${config.goal}
Idea:
${JSON.stringify(idea, null, 2)}

Critic review:
${JSON.stringify(review, null, 2)}

Potential competitors and adjacent sources:
${renderSources(noveltySources)}

Score this idea from 1 to 10.
Reject it if it is not technically deep, not open-source friendly, has no clear user, has no killer demo, or strongly already exists.

Return only JSON:
{
  "uniqueness": 1,
  "technicalDepth": 1,
  "realPain": 1,
  "ossPotential": 1,
  "demoPower": 1,
  "founderFit": 1,
  "distribution": 1,
  "critique": "string",
  "buildPath": "string",
  "nextAction": "string",
  "rejectionReason": "string"
}`);

  const scores = {
    uniqueness: clampScore(result.uniqueness),
    technicalDepth: clampScore(result.technicalDepth),
    realPain: clampScore(result.realPain),
    ossPotential: clampScore(result.ossPotential),
    demoPower: clampScore(result.demoPower),
    founderFit: clampScore(result.founderFit),
    distribution: clampScore(result.distribution)
  };
  const score = weightedScore(scores);
  const competitors = noveltySources.slice(0, 8).map((source) => ({
    title: source.title,
    url: source.url,
    source: source.source
  }));
  const citations = [...new Set([
    ...(idea.citations ?? []),
    ...noveltySources.slice(0, 5).map((source) => source.url)
  ].filter(Boolean))];
  const rejectionReason = result.rejectionReason ?? "";

  return {
    ...idea,
    score,
    scores,
    critique: result.critique ?? review.notes ?? "",
    buildPath: result.buildPath ?? "",
    nextAction: result.nextAction ?? "",
    competitors,
    citations,
    rejected: Boolean(rejectionReason) || score < Number(config.minimumScore ?? 70),
    rejectionReason
  };
}

function weightedScore(scores) {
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
    return sum + scores[key] * weight * 10;
  }, 0);

  return Math.round(total);
}

function clampScore(value) {
  return Math.max(1, Math.min(10, Number(value || 1)));
}

function renderSources(sources) {
  if (!sources.length) return "No sources collected.";
  return sources.map((source, index) => {
    const text = (source.text ?? "").replace(/\s+/g, " ").slice(0, 900);
    return `${index + 1}. [${source.source}] ${source.title}
URL: ${source.url}
Date: ${source.date ?? ""}
Signals: ${JSON.stringify(source.signals ?? {})}
Text: ${text}`;
  }).join("\n\n");
}

function fallbackQueries(config) {
  return [
    `${config.niche} open source problems`,
    `${config.niche} GitHub issues agent`,
    `${config.niche} research paper benchmark`,
    `${config.niche} Hacker News pain points`
  ];
}
