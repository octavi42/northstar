import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export function getProvider(id) {
  if (id === "claude-code") return claudeCodeProvider;
  if (id === "codex-cli") return codexCliProvider;
  return mockProvider;
}

const claudeCodeProvider = {
  id: "claude-code",
  setupHint: "Install and log in to Claude Code, then run `claude login`.",
  async available() {
    return commandExists("claude");
  },
  async runJson(prompt) {
    const { stdout } = await execFileAsync("claude", [
      "-p",
      prompt,
      "--output-format",
      "json"
    ]);
    return parseJson(stdout);
  }
};

const codexCliProvider = {
  id: "codex-cli",
  setupHint: "Install Codex CLI, then run `codex --login`.",
  async available() {
    return commandExists("codex");
  },
  async runJson(prompt) {
    const { stdout } = await execFileAsync("codex", ["exec", prompt]);
    return parseJson(stdout);
  }
};

const mockProvider = {
  id: "mock",
  setupHint: "",
  async available() {
    return true;
  },
  async runJson() {
    return {
      ideas: [
        {
          name: "MCP Firewall for Agents",
          pitch: "A local policy firewall that inspects and blocks risky MCP tool calls before execution.",
          uniqueness: 9,
          technicalDepth: 10,
          realPain: 9,
          ossPotential: 9,
          demoPower: 10,
          founderFit: 10,
          distribution: 8,
          critique: "The wedge is strong, but it needs a narrow integration target and an undeniable exploit-blocking demo.",
          buildPath: "Start with an MCP proxy for filesystem, shell, GitHub, and Gmail-like tools. Add policies, audit logs, and replay.",
          nextAction: "Build a minimal MCP proxy that blocks shell commands matching a dangerous policy."
        },
        {
          name: "Agent Memory Debugger",
          pitch: "A debugger that explains what an agent remembered, forgot, and misused across long-running tasks.",
          uniqueness: 8,
          technicalDepth: 9,
          realPain: 8,
          ossPotential: 8,
          demoPower: 8,
          founderFit: 8,
          distribution: 7,
          critique: "It needs concrete memory failure examples, otherwise it can feel abstract.",
          buildPath: "Instrument memory reads and writes, show provenance, stale facts, contradictions, and recall failures.",
          nextAction: "Create a trace format for memory read/write events."
        }
      ]
    };
  }
};

async function commandExists(command) {
  try {
    await execFileAsync("which", [command]);
    return true;
  } catch {
    return false;
  }
}

function parseJson(raw) {
  const trimmed = raw.trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("Provider did not return JSON.");
  }

  return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
}
