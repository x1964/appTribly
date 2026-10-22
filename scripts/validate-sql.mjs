#!/usr/bin/env node
/**
 * SQL validation for Tribly.
 *
 * Parses every SQL file in `supabase/` with the real PostgreSQL grammar
 * (libpg-query / libpg_query compiled to WASM), so a syntax error in a
 * migration is caught here instead of halfway through `supabase db reset`.
 *
 * It parses *syntax only*: libpg-query does not have a database to resolve
 * tables, columns or function signatures against. Semantics (RLS behaviour,
 * constraint correctness, policy recursion) still need a real database — see
 * docs/SETUP.md for how to run the migration locally and docs/SECURITY.md for
 * the manual access-control checklist.
 *
 * One rule is checkable without a database, and is checked here because getting
 * it wrong breaks an apply halfway through: `create or replace view` may only
 * *append* columns. The replacement has to keep every column the old definition
 * had, under the same name, in the same position. Adding a column in the middle
 * of a select list — the natural place to put it — is rejected by Postgres with
 * `42P16: cannot change name of view column "bio" to "avatar_path"`, after the
 * earlier statements in the same file have already run. So the definitions are
 * replayed in file order and the first position where a replacement stops being
 * an extension of the definition it replaces is reported as an error.
 *
 * A `drop view` resets that expectation: a column that was dropped with the view
 * can be re-created under a different name, which is how a migration removes a
 * column from a read model. Statement order inside a file is respected, so
 * `drop view` followed by `create view` is accepted.
 *
 * Usage: npm run db:validate
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse, parsePlPgSQL } from "libpg-query";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const sqlRoot = path.join(root, "supabase");

async function collectSqlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSqlFiles(full)));
    } else if (entry.name.endsWith(".sql")) {
      files.push(full);
    }
  }
  return files;
}

/**
 * Function statements with their bodies.
 *
 * libpg-query's plpgsql parser expects the *whole* CREATE FUNCTION statement
 * (that is how `pg_query_parse_plpgsql` works), while a `language sql` body is
 * plain SQL that can be parsed on its own.
 */
function extractFunctions(sql) {
  const pattern = /\bcreate\s+(?:or\s+replace\s+)?function\b[\s\S]*?\$\$;/gi;
  return (sql.match(pattern) ?? []).map((statement) => {
    const bodyMatch = /\$\$([\s\S]*?)\$\$/.exec(statement);
    return {
      statement,
      body: bodyMatch ? bodyMatch[1].trim() : null,
      isPlpgsql: /language\s+plpgsql/i.test(statement),
      name: /function\s+([\w."]+)/i.exec(statement)?.[1] ?? "unknown",
    };
  });
}

function describeError(error, file, context) {
  const message = error?.message ?? String(error);
  const cursor = error?.cursorpos ?? error?.cursorPosition;
  const where = cursor ? ` (character ${cursor})` : "";
  return `${path.relative(root, file)}${context ? ` [${context}]` : ""}${where}: ${message}`;
}

/** `create or replace view` statements with the output columns they generate. */
function extractViews(sql) {
  const pattern = /\bcreate\s+(?:or\s+replace\s+)?view\s+([\w."]+)/gi;
  const views = [];
  let match;
  while ((match = pattern.exec(sql)) !== null) {
    const columns = selectListColumns(sql.slice(match.index));
    if (columns) views.push({ name: match[1].replace(/"/g, ""), columns, index: match.index });
  }
  return views;
}

/** `drop view` statements, which clear the expectations for that view. */
function extractViewDrops(sql) {
  const pattern = /\bdrop\s+view\s+(?:if\s+exists\s+)?([\w."]+)/gi;
  const drops = [];
  let match;
  while ((match = pattern.exec(sql)) !== null) {
    drops.push({ name: match[1].replace(/"/g, ""), index: match.index });
  }
  return drops;
}

/** View definitions and drops of one file, in the order they are written. */
function viewEvents(sql) {
  return [
    ...extractViews(sql).map((view) => ({ ...view, kind: "create" })),
    ...extractViewDrops(sql).map((drop) => ({ ...drop, kind: "drop" })),
  ].sort((a, b) => a.index - b.index);
}

/**
 * The column names of the body's top-level `select` list, which is what Postgres
 * compares when a view is replaced.
 */
function selectListColumns(sql) {
  const lower = sql.toLowerCase();
  const start = lower.search(/\bselect\b/);
  if (start === -1) return null;

  // Walk to the `from` that closes the top-level select list, skipping anything
  // inside parentheses or a string literal.
  let depth = 0;
  let inString = false;
  let end = -1;
  for (let index = start + 6; index < lower.length; index += 1) {
    const char = lower[index];
    if (inString) {
      if (char === "'") inString = false;
      continue;
    }
    if (char === "'") inString = true;
    else if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (
      depth === 0 &&
      lower.startsWith("from", index) &&
      !/[\w"]/.test(lower[index - 1] ?? " ") &&
      !/[\w"]/.test(lower[index + 4] ?? " ")
    ) {
      end = index;
      break;
    }
  }
  if (end === -1) return null;

  return splitTopLevel(sql.slice(start + 6, end)).map(outputColumnName);
}

/** Splits a select list on the commas that are not inside parentheses or strings. */
function splitTopLevel(text) {
  const items = [];
  let buffer = "";
  let depth = 0;
  let inString = false;
  for (const char of text) {
    if (inString) {
      buffer += char;
      if (char === "'") inString = false;
      continue;
    }
    if (char === "'") inString = true;
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      items.push(buffer);
      buffer = "";
      continue;
    }
    buffer += char;
  }
  if (buffer.trim()) items.push(buffer);
  return items.map((item) => item.trim()).filter(Boolean);
}

const ALIAS = /(?:^|\s)as\s+("(?:[^"]|"")*"|[a-z_]\w*)\s*$/i;
const COLUMN = /^("(?:[^"]|"")*"|[a-z_]\w*)(?:\.("(?:[^"]|"")*"|[a-z_]\w*))?$/i;

/**
 * The name Postgres gives one select item: an explicit alias if there is one, the
 * column's own name for a bare reference, and otherwise the item's text — which
 * is enough to notice that the thing in that position changed.
 */
function outputColumnName(item) {
  const alias = ALIAS.exec(item);
  if (alias) return alias[1].replace(/"/g, "").toLowerCase();

  const column = COLUMN.exec(item);
  if (column) return (column[2] ?? column[1]).replace(/"/g, "").toLowerCase();

  return item.replace(/\s+/g, " ").toLowerCase();
}

/**
 * Why a replacement view would be rejected, or `null` when it only appends.
 */
function describeViewDrift(previous, next) {
  const shared = Math.min(previous.length, next.length);
  for (let index = 0; index < shared; index += 1) {
    if (previous[index] !== next[index]) {
      return (
        `column ${index + 1} changes from "${previous[index]}" to "${next[index]}". ` +
        "A replaced view may only append columns, so this would fail at apply time " +
        `with 42P16. Move "${next[index]}" to the end of the select list.`
      );
    }
  }
  if (next.length < previous.length) {
    return (
      `drops ${previous.length - next.length} column(s) (${previous.slice(next.length).join(", ")}). ` +
      "A replaced view keeps every column it already had."
    );
  }
  return null;
}

async function main() {
  const files = (await collectSqlFiles(sqlRoot)).sort();
  if (files.length === 0) {
    console.error("No SQL files found under supabase/.");
    process.exitCode = 1;
    return;
  }

  let statements = 0;
  let bodies = 0;
  let views = 0;
  let replacedViews = 0;
  const errors = [];
  const knownViews = new Map();

  for (const file of files) {
    const sql = await readFile(file, "utf8");

    try {
      const result = await parse(sql);
      statements += result.stmts?.length ?? 0;
    } catch (error) {
      errors.push(describeError(error, file, null));
      continue;
    }

    for (const fn of extractFunctions(sql)) {
      bodies += 1;
      try {
        if (fn.isPlpgsql) {
          await parsePlPgSQL(fn.statement);
        } else if (fn.body) {
          await parse(fn.body);
        }
      } catch (error) {
        errors.push(describeError(error, file, `function ${fn.name}`));
      }
    }

    for (const event of viewEvents(sql)) {
      if (event.kind === "drop") {
        knownViews.delete(event.name);
        continue;
      }

      views += 1;
      const previous = knownViews.get(event.name);
      if (previous) {
        replacedViews += 1;
        const drift = describeViewDrift(previous, event.columns);
        if (drift) {
          errors.push(`${path.relative(root, file)} [view ${event.name}]: ${drift}`);
        }
      }
      knownViews.set(event.name, event.columns);
    }
  }

  const relative = files.map((file) => path.relative(root, file));

  if (errors.length > 0) {
    console.error(`SQL validation failed for ${errors.length} item(s):\n`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exitCode = 1;
    return;
  }

  console.log(
    `SQL validation passed: ${statements} statement(s), ${bodies} function body/bodies and ${views} view definition(s) parsed across ${relative.length} file(s).`,
  );
  for (const file of relative) console.log(`  - ${file}`);
  if (replacedViews > 0) {
    console.log(
      `\nAll ${replacedViews} view replacement(s) keep the columns they replace and only append to the end.`,
    );
  }
}

await main();
