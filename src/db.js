import fs from "node:fs/promises";
import path from "node:path";

export async function openStore(config) {
  const stateDir = path.resolve(".northstar");
  await fs.mkdir(stateDir, { recursive: true });

  try {
    const restoreWarnings = suppressSqliteExperimentalWarning();
    let DatabaseSync;
    try {
      ({ DatabaseSync } = await import("node:sqlite"));
    } finally {
      restoreWarnings();
    }
    return new SqliteStore(path.join(stateDir, "northstar.sqlite"), config, DatabaseSync);
  } catch {
    return new JsonStore(path.join(stateDir, "northstar.json"), config);
  }
}

function suppressSqliteExperimentalWarning() {
  const originalEmitWarning = process.emitWarning;
  process.emitWarning = function patchedEmitWarning(warning, ...args) {
    const message = typeof warning === "string" ? warning : warning?.message;
    if (message?.includes("SQLite is an experimental feature")) return;
    return originalEmitWarning.call(process, warning, ...args);
  };

  return () => {
    process.emitWarning = originalEmitWarning;
  };
}

class SqliteStore {
  constructor(file, config, DatabaseSync) {
    this.kind = "sqlite";
    this.db = new DatabaseSync(file);
    this.db.exec(`
      create table if not exists runs (
        id integer primary key autoincrement,
        goal text not null,
        niche text not null,
        provider text not null,
        status text not null,
        created_at text not null,
        completed_at text
      );

      create table if not exists sources (
        id integer primary key autoincrement,
        run_id integer not null,
        source text not null,
        title text not null,
        url text not null,
        date text,
        text text,
        signals text,
        created_at text not null
      );

      create table if not exists problems (
        id integer primary key autoincrement,
        run_id integer not null,
        statement text not null,
        audience text,
        evidence text,
        source_urls text,
        created_at text not null
      );

      create table if not exists ideas (
        id integer primary key autoincrement,
        run_id integer not null,
        name text not null,
        pitch text not null,
        score integer not null,
        scores text not null,
        critique text,
        build_path text,
        next_action text,
        competitors text,
        citations text,
        rejected integer not null default 0,
        rejection_reason text,
        created_at text not null
      );

      create table if not exists reviews (
        id integer primary key autoincrement,
        run_id integer not null,
        idea_name text not null,
        reviewer text not null,
        verdict text not null,
        notes text,
        created_at text not null
      );
    `);
    this.config = config;
  }

  createRun() {
    const createdAt = now();
    const result = this.db.prepare(
      "insert into runs (goal, niche, provider, status, created_at) values (?, ?, ?, ?, ?)"
    ).run(this.config.goal, this.config.niche, this.config.provider, "running", createdAt);
    return Number(result.lastInsertRowid);
  }

  completeRun(runId) {
    this.db.prepare("update runs set status = ?, completed_at = ? where id = ?")
      .run("completed", now(), runId);
  }

  addSources(runId, sources) {
    const insert = this.db.prepare(`
      insert into sources (run_id, source, title, url, date, text, signals, created_at)
      values (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const source of sources) {
      insert.run(
        runId,
        source.source,
        source.title,
        source.url,
        source.date ?? "",
        source.text ?? "",
        JSON.stringify(source.signals ?? {}),
        now()
      );
    }
  }

  addProblems(runId, problems) {
    const insert = this.db.prepare(`
      insert into problems (run_id, statement, audience, evidence, source_urls, created_at)
      values (?, ?, ?, ?, ?, ?)
    `);
    for (const problem of problems) {
      insert.run(
        runId,
        problem.statement,
        problem.audience ?? "",
        problem.evidence ?? "",
        JSON.stringify(problem.sourceUrls ?? []),
        now()
      );
    }
  }

  addIdeas(runId, ideas) {
    const insert = this.db.prepare(`
      insert into ideas (
        run_id, name, pitch, score, scores, critique, build_path, next_action,
        competitors, citations, rejected, rejection_reason, created_at
      ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const idea of ideas) {
      insert.run(
        runId,
        idea.name,
        idea.pitch,
        idea.score,
        JSON.stringify(idea.scores ?? {}),
        idea.critique ?? "",
        idea.buildPath ?? "",
        idea.nextAction ?? "",
        JSON.stringify(idea.competitors ?? []),
        JSON.stringify(idea.citations ?? []),
        idea.rejected ? 1 : 0,
        idea.rejectionReason ?? "",
        now()
      );
    }
  }

  addReviews(runId, reviews) {
    const insert = this.db.prepare(`
      insert into reviews (run_id, idea_name, reviewer, verdict, notes, created_at)
      values (?, ?, ?, ?, ?, ?)
    `);
    for (const review of reviews) {
      insert.run(
        runId,
        review.ideaName,
        review.reviewer,
        review.verdict,
        review.notes ?? "",
        now()
      );
    }
  }

  recentIdeas(limit = 25) {
    return this.db.prepare(`
      select * from ideas where rejected = 0 order by score desc, id desc limit ?
    `).all(limit).map(rowToIdea);
  }

  listRuns({ limit = 20, status } = {}) {
    const where = status ? "where status = ?" : "";
    const params = status ? [status, limit] : [limit];
    return this.db.prepare(`
      select id, goal, niche, provider, status, created_at, completed_at
      from runs ${where}
      order by id desc
      limit ?
    `).all(...params);
  }

  listIdeas({
    runId,
    minScore,
    minUniqueness,
    minDistribution,
    sort = "score",
    includeRejected = false,
    limit = 25
  } = {}) {
    const clauses = [];
    const params = [];
    if (!includeRejected) clauses.push("rejected = 0");
    if (runId != null) {
      clauses.push("run_id = ?");
      params.push(runId);
    }
    if (minScore != null) {
      clauses.push("score >= ?");
      params.push(minScore);
    }
    if (minUniqueness != null) {
      clauses.push("cast(json_extract(scores, '$.uniqueness') as integer) >= ?");
      params.push(minUniqueness);
    }
    if (minDistribution != null) {
      clauses.push("cast(json_extract(scores, '$.distribution') as integer) >= ?");
      params.push(minDistribution);
    }
    const where = clauses.length ? `where ${clauses.join(" and ")}` : "";
    const orderBy = sort === "recent"
      ? "id desc"
      : sort === "uniqueness"
        ? "cast(json_extract(scores, '$.uniqueness') as integer) desc nulls last, score desc"
        : "score desc, id desc";
    params.push(limit);
    return this.db.prepare(`
      select id, run_id, name, pitch, score, scores, rejected, rejection_reason, created_at
      from ideas ${where}
      order by ${orderBy}
      limit ?
    `).all(...params).map(rowToIdeaSummary);
  }

  getIdea({ id, name }) {
    if (id != null) {
      const row = this.db.prepare("select * from ideas where id = ?").get(id);
      return row ? rowToIdeaFull(row) : null;
    }
    if (name) {
      const row = this.db.prepare(
        "select * from ideas where name = ? order by id desc limit 1"
      ).get(name);
      return row ? rowToIdeaFull(row) : null;
    }
    return null;
  }

  searchSources({ query, runId, limit = 20 } = {}) {
    const clauses = [];
    const params = [];
    if (query) {
      clauses.push("(title like ? or text like ? or url like ?)");
      const pat = `%${query}%`;
      params.push(pat, pat, pat);
    }
    if (runId != null) {
      clauses.push("run_id = ?");
      params.push(runId);
    }
    const where = clauses.length ? `where ${clauses.join(" and ")}` : "";
    params.push(limit);
    return this.db.prepare(`
      select id, run_id, source, title, url, date, signals, created_at
      from sources ${where}
      order by id desc
      limit ?
    `).all(...params).map((row) => ({
      ...row,
      signals: safeJson(row.signals, {})
    }));
  }
}

class JsonStore {
  constructor(file, config) {
    this.kind = "json";
    this.file = file;
    this.config = config;
    this.state = { runs: [], sources: [], problems: [], ideas: [], reviews: [] };
  }

  async createRun() {
    await this.load();
    const run = {
      id: this.state.runs.length + 1,
      goal: this.config.goal,
      niche: this.config.niche,
      provider: this.config.provider,
      status: "running",
      created_at: now()
    };
    this.state.runs.push(run);
    await this.save();
    return run.id;
  }

  async completeRun(runId) {
    await this.load();
    const run = this.state.runs.find((item) => item.id === runId);
    if (run) {
      run.status = "completed";
      run.completed_at = now();
    }
    await this.save();
  }

  async addSources(runId, sources) {
    await this.load();
    this.state.sources.push(...sources.map((item) => ({ ...item, run_id: runId })));
    await this.save();
  }

  async addProblems(runId, problems) {
    await this.load();
    this.state.problems.push(...problems.map((item) => ({ ...item, run_id: runId })));
    await this.save();
  }

  async addIdeas(runId, ideas) {
    await this.load();
    this.state.ideas.push(...ideas.map((item) => ({ ...item, run_id: runId })));
    await this.save();
  }

  async addReviews(runId, reviews) {
    await this.load();
    this.state.reviews.push(...reviews.map((item) => ({ ...item, run_id: runId })));
    await this.save();
  }

  async recentIdeas(limit = 25) {
    await this.load();
    return this.state.ideas
      .filter((idea) => !idea.rejected)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  async load() {
    try {
      this.state = JSON.parse(await fs.readFile(this.file, "utf8"));
    } catch {
      await this.save();
    }
  }

  async save() {
    await fs.writeFile(this.file, `${JSON.stringify(this.state, null, 2)}\n`);
  }
}

function rowToIdea(row) {
  return {
    name: row.name,
    pitch: row.pitch,
    score: row.score,
    scores: safeJson(row.scores, {}),
    critique: row.critique,
    buildPath: row.build_path,
    nextAction: row.next_action,
    competitors: safeJson(row.competitors, []),
    citations: safeJson(row.citations, []),
    rejected: Boolean(row.rejected),
    rejectionReason: row.rejection_reason
  };
}

function rowToIdeaSummary(row) {
  return {
    id: row.id,
    run_id: row.run_id,
    name: row.name,
    pitch: row.pitch,
    score: row.score,
    scores: safeJson(row.scores, {}),
    rejected: Boolean(row.rejected),
    rejection_reason: row.rejection_reason,
    created_at: row.created_at
  };
}

function rowToIdeaFull(row) {
  return {
    id: row.id,
    run_id: row.run_id,
    name: row.name,
    pitch: row.pitch,
    score: row.score,
    scores: safeJson(row.scores, {}),
    critique: row.critique,
    build_path: row.build_path,
    next_action: row.next_action,
    competitors: safeJson(row.competitors, []),
    citations: safeJson(row.citations, []),
    rejected: Boolean(row.rejected),
    rejection_reason: row.rejection_reason,
    created_at: row.created_at
  };
}

function safeJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function now() {
  return new Date().toISOString();
}
