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
northstar init
northstar doctor
northstar run
northstar leaderboard
```

## What It Does

Northstar runs a simple idea-research pipeline:

1. Turns your niche and goal into research angles.
2. Uses a subscription-backed CLI provider to generate candidate ideas.
3. Critiques each idea from uniqueness, technical depth, market pain, and open-source traction.
4. Scores and ranks the ideas.
5. Writes Markdown notes and a leaderboard into Obsidian.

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

## Configuration

`northstar init` creates `northstar.config.json`:

```json
{
  "goal": "Find 1% unique open-source AI agent infrastructure ideas",
  "niche": "AI agents, agent security, evals, memory, developer tools",
  "provider": "claude-code",
  "ideasPerRun": 5,
  "obsidianVault": "/Users/you/Obsidian/AI-Idea-Research"
}
```

## Obsidian Output

Northstar writes:

```text
Ideas/
Leaderboards/Top Ideas.md
Runs/YYYY-MM-DD.md
```

Each idea includes a pitch, score breakdown, critique, build path, and next action.

## Status

This is an early scaffold. The current pipeline is intentionally small and local-first.
Next steps are web/GitHub/arXiv source collection, persistent run history, and stronger JSON repair.
