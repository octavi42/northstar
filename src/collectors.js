import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export async function collectSources(config, queries) {
  const enabled = new Set(config.sources ?? ["github", "hackernews", "arxiv"]);
  const maxPerSource = Number(config.maxSourcesPerCollector ?? 8);
  const collectors = [];

  if (enabled.has("github")) collectors.push(collectGitHub);
  if (enabled.has("hackernews")) collectors.push(collectHackerNews);
  if (enabled.has("arxiv")) collectors.push(collectArxiv);
  if (enabled.has("firecrawl")) collectors.push(collectFirecrawl);

  const batches = await Promise.allSettled(
    collectors.map((collector) => collector(queries, config, maxPerSource))
  );

  return dedupeSources(
    batches.flatMap((batch) => batch.status === "fulfilled" ? batch.value : [])
  ).slice(0, Number(config.maxSourcesTotal ?? 50));
}

export async function collectNoveltySources(config, idea) {
  const queries = [
    `${idea.name} GitHub`,
    `${idea.name} open source`,
    `${idea.pitch} GitHub`
  ];
  const sources = await collectSources(
    {
      ...config,
      sources: ["github", "hackernews"],
      maxSourcesPerCollector: 5,
      maxSourcesTotal: 10
    },
    queries
  );
  return sources;
}

async function collectGitHub(queries, _config, maxPerSource) {
  const available = await commandExists("gh");
  if (!available) return [];

  const collected = [];
  for (const query of queries.slice(0, 4)) {
    const repoQuery = `${query} sort:updated-desc`;
    const issueQuery = `${query} sort:updated-desc`;

    collected.push(
      ...await ghSearch("repositories", repoQuery, maxPerSource),
      ...await ghSearch("issues", issueQuery, maxPerSource)
    );
  }
  return collected;
}

async function ghSearch(type, query, limit) {
  try {
    const endpoint = type === "repositories"
      ? `search/repositories?q=${encodeURIComponent(query)}&per_page=${limit}`
      : `search/issues?q=${encodeURIComponent(query)}&per_page=${limit}`;
    const { stdout } = await execFileAsync("gh", ["api", endpoint], {
      timeout: 20000,
      maxBuffer: 1024 * 1024 * 8
    });
    const payload = JSON.parse(stdout);
    return (payload.items ?? []).map((item) => normalizeGitHub(type, item));
  } catch {
    return [];
  }
}

function normalizeGitHub(type, item) {
  if (type === "repositories") {
    return {
      source: "github",
      title: item.full_name,
      url: item.html_url,
      date: item.updated_at,
      text: [item.description, `stars: ${item.stargazers_count}`, `language: ${item.language}`]
        .filter(Boolean)
        .join("\n"),
      signals: {
        kind: "repo",
        stars: item.stargazers_count,
        forks: item.forks_count,
        openIssues: item.open_issues_count
      }
    };
  }

  return {
    source: "github",
    title: item.title,
    url: item.html_url,
    date: item.updated_at,
    text: item.body ?? "",
    signals: {
      kind: "issue",
      comments: item.comments,
      state: item.state,
      repo: item.repository_url?.split("/repos/")[1]
    }
  };
}

async function collectHackerNews(queries, _config, maxPerSource) {
  const collected = [];
  for (const query of queries.slice(0, 4)) {
    try {
      const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${maxPerSource}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) continue;
      const payload = await response.json();
      collected.push(...(payload.hits ?? []).map(normalizeHn));
    } catch {
      // Keep runs resilient. Source failures should not kill the research loop.
    }
  }
  return collected;
}

function normalizeHn(item) {
  return {
    source: "hackernews",
    title: item.title ?? item.story_title ?? "Hacker News item",
    url: item.url || `https://news.ycombinator.com/item?id=${item.objectID}`,
    date: item.created_at,
    text: item.story_text ?? item.comment_text ?? "",
    signals: {
      points: item.points,
      comments: item.num_comments,
      objectId: item.objectID
    }
  };
}

async function collectArxiv(queries, _config, maxPerSource) {
  const collected = [];
  for (const query of queries.slice(0, 3)) {
    try {
      const search = `all:${query.replace(/[^\w\s-]/g, " ").split(/\s+/).filter(Boolean).slice(0, 8).join("+AND+")}`;
      const url = `https://export.arxiv.org/api/query?search_query=${search}&start=0&max_results=${maxPerSource}&sortBy=submittedDate&sortOrder=descending`;
      const response = await fetch(url, {
        headers: { "user-agent": "northstar/0.1.0 (https://github.com/octavi42/northstar)" },
        signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) continue;
      const xml = await response.text();
      collected.push(...parseArxiv(xml));
    } catch {
      // arXiv occasionally rate limits or times out; keep the rest of the run moving.
    }
  }
  return collected;
}

function parseArxiv(xml) {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((match) => {
    const entry = match[1];
    const title = cleanXml(readTag(entry, "title"));
    const summary = cleanXml(readTag(entry, "summary"));
    const id = cleanXml(readTag(entry, "id"));
    const published = cleanXml(readTag(entry, "published"));
    return {
      source: "arxiv",
      title,
      url: id,
      date: published,
      text: summary,
      signals: { kind: "paper" }
    };
  });
}

async function collectFirecrawl(queries, config, maxPerSource) {
  if (!process.env.FIRECRAWL_API_KEY && !config.firecrawlBaseUrl) return [];

  const baseUrl = config.firecrawlBaseUrl ?? "https://api.firecrawl.dev";
  const collected = [];
  for (const query of queries.slice(0, 3)) {
    try {
      const response = await fetch(`${baseUrl}/v2/search`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(process.env.FIRECRAWL_API_KEY
            ? { authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}` }
            : {})
        },
        body: JSON.stringify({ query, limit: maxPerSource }),
        signal: AbortSignal.timeout(30000)
      });
      if (!response.ok) continue;
      const payload = await response.json();
      const items = payload.data ?? payload.results ?? [];
      collected.push(...items.map((item) => ({
        source: "firecrawl",
        title: item.title ?? item.url,
        url: item.url,
        date: item.publishedDate ?? "",
        text: item.markdown ?? item.description ?? item.snippet ?? "",
        signals: { kind: "web" }
      })));
    } catch {
      // Optional connector.
    }
  }
  return collected;
}

function dedupeSources(sources) {
  const seen = new Set();
  const deduped = [];
  for (const source of sources) {
    const key = source.url || `${source.source}:${source.title}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(source);
  }
  return deduped;
}

async function commandExists(command) {
  try {
    await execFileAsync("which", [command]);
    return true;
  } catch {
    return false;
  }
}

function readTag(xml, tag) {
  return xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`))?.[1] ?? "";
}

function cleanXml(value) {
  return value
    .replace(/<!\[CDATA\[/g, "")
    .replace(/\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}
