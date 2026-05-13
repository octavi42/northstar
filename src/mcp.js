import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { openStore } from "./db.js";

export async function startMcpServer(config) {
  const store = await openStore(config);

  if (store.kind !== "sqlite") {
    throw new Error(
      "northstar mcp requires the SQLite store. Run on Node 20+ so node:sqlite is available, then re-run a pipeline to create .northstar/northstar.sqlite."
    );
  }

  const server = new McpServer(
    { name: "northstar", version: "0.1.0" },
    { capabilities: { tools: {} } }
  );

  server.registerTool(
    "list_runs",
    {
      title: "List Northstar runs",
      description:
        "List past Northstar pipeline runs, most recent first. Filter by status (running, completed).",
      inputSchema: {
        limit: z.number().int().min(1).max(200).optional()
          .describe("Max runs to return (default 20)"),
        status: z.enum(["running", "completed"]).optional()
          .describe("Filter by run status")
      }
    },
    async ({ limit, status }) => {
      const rows = store.listRuns({ limit, status });
      return jsonContent(rows);
    }
  );

  server.registerTool(
    "list_ideas",
    {
      title: "List ideas",
      description:
        "List ideas across runs. Filter by run_id, minimum overall score, minimum uniqueness/distribution sub-scores. Sort by score (default), uniqueness, or recent.",
      inputSchema: {
        run_id: z.number().int().optional()
          .describe("Restrict to a single run"),
        min_score: z.number().int().optional()
          .describe("Minimum overall score (0-100)"),
        min_uniqueness: z.number().int().optional()
          .describe("Minimum uniqueness sub-score (0-10)"),
        min_distribution: z.number().int().optional()
          .describe("Minimum distribution sub-score (0-10)"),
        sort: z.enum(["score", "uniqueness", "recent"]).optional()
          .describe("Sort order (default score)"),
        include_rejected: z.boolean().optional()
          .describe("Include rejected ideas (default false)"),
        limit: z.number().int().min(1).max(200).optional()
          .describe("Max ideas to return (default 25)")
      }
    },
    async ({ run_id, min_score, min_uniqueness, min_distribution, sort, include_rejected, limit }) => {
      const rows = store.listIdeas({
        runId: run_id,
        minScore: min_score,
        minUniqueness: min_uniqueness,
        minDistribution: min_distribution,
        sort,
        includeRejected: include_rejected,
        limit
      });
      return jsonContent(rows);
    }
  );

  server.registerTool(
    "get_idea",
    {
      title: "Get idea details",
      description:
        "Fetch full details for one idea (critique, build path, next action, competitors, citations) by id or name. If multiple ideas share a name, the most recent is returned.",
      inputSchema: {
        id: z.number().int().optional().describe("Idea id"),
        name: z.string().optional().describe("Idea name")
      }
    },
    async ({ id, name }) => {
      if (id == null && !name) {
        return errorContent("Provide either id or name.");
      }
      const idea = store.getIdea({ id, name });
      if (!idea) return errorContent("No idea found.");
      return jsonContent(idea);
    }
  );

  server.registerTool(
    "search_sources",
    {
      title: "Search sources",
      description:
        "Substring search over collected sources (title, text, url). Optionally restrict to a single run.",
      inputSchema: {
        query: z.string().describe("Substring to match (case-insensitive in SQLite default collation)"),
        run_id: z.number().int().optional().describe("Restrict to a single run"),
        limit: z.number().int().min(1).max(200).optional()
          .describe("Max sources to return (default 20)")
      }
    },
    async ({ query, run_id, limit }) => {
      const rows = store.searchSources({ query, runId: run_id, limit });
      return jsonContent(rows);
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

function jsonContent(value) {
  return {
    content: [{ type: "text", text: JSON.stringify(value, null, 2) }]
  };
}

function errorContent(message) {
  return {
    isError: true,
    content: [{ type: "text", text: message }]
  };
}
