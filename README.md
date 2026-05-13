# Northstar

Northstar is a local research agent for finding high-signal open-source project ideas.
It uses the model subscriptions developers already have, such as Claude Code or Codex CLI,
then exports ranked idea notes into an Obsidian vault.

## Quick Start

```bash
git clone https://github.com/octavi42/northstar.git
cd northstar
npm install
npm link
northstar doctor
northstar run
northstar leaderboard
```

On first use, `northstar doctor` or `northstar run` walks you through setup automatically.
If your config is still using mock mode, Northstar offers to switch to Claude Code or Codex CLI.

## What It Does

Northstar runs a resumable idea-research pipeline:

1. Turns your niche and goal into research angles.
2. Collects sources from GitHub, Hacker News, arXiv, and optionally Firecrawl.
3. Extracts real problems from the collected sources.
4. Generates candidate ideas from those problems.
5. Runs novelty checks against adjacent repos and discussions.
6. Critiques each idea from uniqueness, technical depth, market pain, and open-source traction.
7. Scores and ranks the ideas.
8. Writes Markdown notes and a leaderboard into Obsidian.

## Subscription-First Providers

Northstar is designed to avoid forcing API keys on users.
The first version supports local CLI adapters:

- `claude-code`: calls `claude -p`
- `codex-cli`: calls `codex exec`
- `mock`: deterministic local output for testing

API providers can be added later without changing the pipeline.

## Commands

```bash
northstar init
northstar doctor
northstar run
northstar leaderboard
```

`northstar init` can be run anytime to rewrite local configuration.

## Configuration

`northstar init` creates `northstar.config.json`:

```json
{
  "goal": "Find 1% unique open-source AI agent infrastructure ideas",
  "niche": "AI agents, agent security, evals, memory, developer tools",
  "provider": "claude-code",
  "ideasPerRun": 5,
  "sources": ["github", "hackernews", "arxiv"],
  "maxSourcesPerCollector": 6,
  "maxSourcesTotal": 40,
  "minimumScore": 70,
  "obsidianVault": "/Users/you/Obsidian/AI-Idea-Research"
}
```

## Runtime Goals

Override the configured goal for a single run:

```bash
northstar run --goal "Find 1% unique AI agent security tools"
```

## Obsidian Output

Northstar writes:

```text
Ideas/
Problems/
Sources/
Leaderboards/Top Ideas.md
Runs/YYYY-MM-DD.md
```

Each idea includes a pitch, score breakdown, critique, build path, and next action.

## Firecrawl

Firecrawl is optional. Add `firecrawl` to `sources` and set:

```bash
export FIRECRAWL_API_KEY=...
```

For a local Firecrawl-compatible server, set `firecrawlBaseUrl` in `northstar.config.json`.

## Status

This is an early implementation. The pipeline is local-first, subscription-friendly,
and stores run history in `.northstar/northstar.sqlite` when Node's built-in SQLite is available.
