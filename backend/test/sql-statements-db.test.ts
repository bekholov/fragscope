import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import ts from "typescript";
import { pool } from "../src/db/pool.js";

// Collects SQL passed to `.query(...)`. Statements built from anything other
// than constant templates in the same file cannot be resolved and are skipped.
function collectStatements(file: string): Array<{ location: string; sql: string }> {
  const source = ts.createSourceFile(
    file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true,
  );
  const constants = new Map<string, string>();
  const statements: Array<{ location: string; sql: string }> = [];
  const resolveSql = (node: ts.Expression): string | null => {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (!ts.isTemplateExpression(node)) return null;
    let sql = node.head.text;
    for (const span of node.templateSpans) {
      const value = constants.get(span.expression.getText());
      if (value === undefined) return null;
      sql += value + span.literal.text;
    }
    return sql;
  };
  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isNoSubstitutionTemplateLiteral(node.initializer)
    ) {
      constants.set(node.name.getText(), node.initializer.text);
    }
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "query" &&
      node.arguments[0]
    ) {
      const sql = resolveSql(node.arguments[0]);
      if (sql && /^\s*(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(sql)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart());
        statements.push({ location: `${file}:${line + 1}`, sql });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return statements;
}

test("PostgreSQL accepts every static SQL statement in the backend", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const statements = readdirSync(resolve("src"), { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".ts"))
    .flatMap((name) => collectStatements(resolve("src", name)));
  assert.ok(statements.length > 100);

  const client = await pool.connect();
  const failures: string[] = [];
  try {
    for (const { location, sql } of statements) {
      try {
        await client.query(`PREPARE statement_check AS ${sql}`);
        await client.query("DEALLOCATE statement_check");
      } catch (error) {
        failures.push(`${location}: ${(error as Error).message}`);
      }
    }
  } finally {
    client.release();
    await pool.end();
  }
  assert.deepEqual(failures, []);
});
