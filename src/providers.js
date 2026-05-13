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
  async runJson(prompt, options = {}) {
    return runWithRepair(async (finalPrompt) => {
      const { stdout } = await execFileAsync("claude", [
        "-p",
        finalPrompt,
        "--output-format",
        "json"
      ], {
        timeout: options.timeoutMs ?? 180000,
        maxBuffer: 1024 * 1024 * 16
      });
      return parseJson(stdout);
    }, prompt);
  }
};

const codexCliProvider = {
  id: "codex-cli",
  setupHint: "Install Codex CLI, then run `codex --login`.",
  async available() {
    return commandExists("codex");
  },
  async runJson(prompt, options = {}) {
    return runWithRepair(async (finalPrompt) => {
      const { stdout } = await execFileAsync("codex", ["exec", finalPrompt], {
        timeout: options.timeoutMs ?? 180000,
        maxBuffer: 1024 * 1024 * 16
      });
      return parseJson(stdout);
    }, prompt);
  }
};

const mockProvider = {
  id: "mock",
  setupHint: "",
  async available() {
    return true;
  },
  async runJson(prompt) {
    if (prompt.includes("NORTHSTAR_TASK: scout_queries")) {
      return {
        queries: [
          "AI agent MCP security tool call firewall",
          "LLM agent memory debugging long running tasks",
          "agent evals execution trace open source",
          "AI coding agent sandbox permissions audit logs"
        ]
      };
    }

    if (prompt.includes("NORTHSTAR_TASK: extract_problems")) {
      return {
        problems: [
          {
            statement: "Tool-using agents can invoke risky MCP tools without a clear pre-execution policy layer.",
            audience: "AI agent developers and teams deploying MCP servers",
            evidence: "Recent agent security discussion focuses on tool permissions, sandboxing, and auditability.",
            sourceUrls: []
          },
          {
            statement: "Long-running agents have opaque memory behavior, making it hard to debug stale or false memories.",
            audience: "Developers building personal agents and workflow agents",
            evidence: "Agent memory failures usually appear only after multi-session workflows.",
            sourceUrls: []
          }
        ]
      };
    }

    if (prompt.includes("NORTHSTAR_TASK: generate_ideas")) {
      return {
        ideas: [
          {
            name: "MCP Firewall for Agents",
            pitch: "A local policy firewall that inspects and blocks risky MCP tool calls before execution.",
            citations: []
          },
          {
            name: "Agent Memory Debugger",
            pitch: "A debugger that explains what an agent remembered, forgot, and misused across long-running tasks.",
            citations: []
          }
        ]
      };
    }

    if (prompt.includes("NORTHSTAR_TASK: review_idea")) {
      return {
        reviewer: "critic",
        verdict: "promising",
        notes: "The idea has a strong technical wedge if it ships with a reproducible failure demo and clear integration path."
      };
    }

    if (prompt.includes("NORTHSTAR_TASK: score_idea")) {
      const isFirewall = prompt.includes("MCP Firewall");
      return {
        uniqueness: isFirewall ? 9 : 8,
        technicalDepth: isFirewall ? 10 : 9,
        realPain: isFirewall ? 9 : 8,
        ossPotential: isFirewall ? 9 : 8,
        demoPower: isFirewall ? 10 : 8,
        founderFit: isFirewall ? 10 : 8,
        distribution: isFirewall ? 8 : 7,
        critique: isFirewall
          ? "The wedge is strong, but it needs a narrow integration target and an undeniable exploit-blocking demo."
          : "It needs concrete memory failure examples, otherwise it can feel abstract.",
        buildPath: isFirewall
          ? "Start with an MCP proxy for filesystem, shell, GitHub, and Gmail-like tools. Add policies, audit logs, and replay."
          : "Instrument memory reads and writes, show provenance, stale facts, contradictions, and recall failures.",
        nextAction: isFirewall
          ? "Build a minimal MCP proxy that blocks shell commands matching a dangerous policy."
          : "Create a trace format for memory read/write events.",
        rejectionReason: ""
      };
    }

    return { ideas: [] };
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
  const parsedEnvelope = tryParse(trimmed);

  if (parsedEnvelope?.result && typeof parsedEnvelope.result === "string") {
    return parseJson(parsedEnvelope.result);
  }

  if (parsedEnvelope && !parsedEnvelope.result) {
    return parsedEnvelope;
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("Provider did not return JSON.");
  }

  return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
}

async function runWithRepair(run, prompt) {
  try {
    return await run(prompt);
  } catch (error) {
    const repairedPrompt = `${prompt}

Your previous answer could not be parsed as JSON. Return valid JSON only. Do not include markdown fences, comments, or prose.`;
    try {
      return await run(repairedPrompt);
    } catch {
      throw error;
    }
  }
}

function tryParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
