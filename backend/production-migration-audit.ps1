
$ErrorActionPreference = 'Stop'

$clipboardUrl = $null
$oldUrl = [Environment]::GetEnvironmentVariable('FRAGSCOPE_AUDIT_DATABASE_URL', 'Process')
$locationChanged = $false

try {
    Push-Location -LiteralPath $PSScriptRoot
    $locationChanged = $true
    $clipboardUrl = Get-Clipboard -Raw
    if ([string]::IsNullOrWhiteSpace($clipboardUrl)) {
        Write-Error 'AUDIT_URL_MISSING' -ErrorAction Continue
        return
    }
    $env:FRAGSCOPE_AUDIT_DATABASE_URL = $clipboardUrl.Trim()
    Write-Output 'Clipboard URL qabul qilindi'

    @'
const safeErrorNames = new Set([
  "Error", "AggregateError", "TypeError", "RangeError", "DatabaseError", "error"
]);
const errorCategories = {
  URL: ["AUDIT_URL_MISSING", "AUDIT_URL_INVALID", "AUDIT_URL_UNSUPPORTED"],
  DNS: ["ENOTFOUND", "EAI_AGAIN", "EAI_FAIL", "EAI_NONAME"],
  TIMEOUT: ["ETIMEDOUT", "ESOCKETTIMEDOUT"],
  CONNECTION_REFUSED: ["ECONNREFUSED"],
  AUTHENTICATION: ["28000", "28P01"],
  SSL: [
    "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN",
    "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT",
    "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID",
    "ERR_TLS_CERT_ALTNAME_INVALID", "ERR_SSL_WRONG_VERSION_NUMBER",
    "ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE", "ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION",
    "TLS_VERIFICATION_DISABLED", "TLS_CONFIGURATION_UNSAFE"
  ],
  SQL: ["3D000", "42501", "42P01", "42601", "23505", "53300", "57014", "57P01"],
  NETWORK: ["ECONNRESET", "ECONNABORTED", "EPIPE", "EHOSTUNREACH", "ENETUNREACH", "ENETDOWN", "ENETRESET"]
};
let DatabaseError;

function logDiagnostic(event, error) {
  const name = typeof error?.name === "string" && safeErrorNames.has(error.name)
    ? error.name : undefined;
  const code = typeof error?.code === "string" ? error.code : undefined;
  const category = Object.keys(errorCategories).find(key => errorCategories[key].includes(code))
    ?? (error?.message === "timeout expired" || error?.message === "Query read timeout"
      ? "TIMEOUT"
      : error?.message === "The server does not support SSL connections" ? "SSL"
      : typeof DatabaseError === "function" && error instanceof DatabaseError ? "SQL" : "UNKNOWN");
  const safeCode = category !== "UNKNOWN" && errorCategories[category].includes(code)
    ? code : undefined;

  console.error(event, JSON.stringify({
    category,
    ...(name ? { errorName: name } : {}),
    ...(safeCode ? { errorCode: safeCode } : {})
  }));
}

(async () => {
  let client;
  let transaction = false;

  try {
    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
      throw Object.assign(new Error(), { code: "TLS_VERIFICATION_DISABLED" });
    }

    const raw = process.env.FRAGSCOPE_AUDIT_DATABASE_URL;
    if (!raw || !raw.trim()) {
      throw Object.assign(new Error(), { code: "AUDIT_URL_MISSING" });
    }
    let url;
    try {
      url = new URL(raw);
    } catch {
      throw Object.assign(new Error(), { code: "AUDIT_URL_INVALID" });
    }

    if (!["postgres:", "postgresql:"].includes(url.protocol) ||
        !url.hostname || !url.username || !url.password ||
        url.search || url.hash || raw.includes("#")) {
      throw Object.assign(new Error(), { code: "AUDIT_URL_UNSUPPORTED" });
    }

    const pg = require("pg");
    const { Client } = pg;
    DatabaseError = pg.DatabaseError;

    client = new Client({
      connectionString: raw,
      ssl: { rejectUnauthorized: true },
      connectionTimeoutMillis: 10000,
      query_timeout: 10000
    });

    if (!client.ssl || client.ssl.rejectUnauthorized !== true) {
      throw Object.assign(new Error(), { code: "TLS_CONFIGURATION_UNSAFE" });
    }

    client.on("error", error => {
      logDiagnostic("CONNECTION_ERROR", error);
      process.exitCode = 1;
    });

    await client.connect();
    await client.query("BEGIN READ ONLY");
    transaction = true;

    const access = await client.query(
      `SELECT current_user::text AS current_role,
              session_user::text AS session_role,
              to_regnamespace('public') IS NOT NULL AS public_exists,
              CASE WHEN to_regnamespace('public') IS NOT NULL
                   THEN has_schema_privilege(current_user, 'public', 'USAGE') END AS public_usage,
              CASE WHEN to_regnamespace('public') IS NOT NULL
                   THEN has_schema_privilege(current_user, 'public', 'CREATE') END AS public_create,
              (SELECT count(*)::text FROM information_schema.tables
               WHERE table_schema = 'public' AND table_type = 'BASE TABLE') AS information_schema_count,
              (SELECT count(*)::text FROM pg_catalog.pg_tables
               WHERE schemaname = 'public') AS pg_tables_count`
    );
    const accessDetails = access.rows[0];
    if (typeof accessDetails.current_role !== "string" ||
        typeof accessDetails.session_role !== "string" ||
        !/^\d+$/.test(accessDetails.information_schema_count) ||
        !/^\d+$/.test(accessDetails.pg_tables_count)) {
      throw new Error();
    }

    const sensitiveValues = [
      raw, client.user, client.password, client.host, accessDetails.current_role, accessDetails.session_role
    ]
      .filter(value => typeof value === "string" && value.length > 0)
      .map(value => value.toLowerCase());
    const roles = new Map();
    const displayRole = value => {
      if (!roles.has(value)) roles.set(value, roles.size + 1);
      return `REDACTED_ROLE_${roles.get(value)}`;
    };
    const informationCount = BigInt(accessDetails.information_schema_count);
    const catalogCount = BigInt(accessDetails.pg_tables_count);
    console.log("CURRENT_USER", displayRole(accessDetails.current_role));
    console.log("SESSION_USER", displayRole(accessDetails.session_role));
    console.log("CURRENT_AND_SESSION_USER_MATCH", accessDetails.current_role === accessDetails.session_role);
    console.log("PUBLIC_SCHEMA_EXISTS", accessDetails.public_exists);
    console.log("PUBLIC_SCHEMA_USAGE", accessDetails.public_usage);
    console.log("PUBLIC_SCHEMA_CREATE", accessDetails.public_create);
    console.log("PUBLIC_BASE_TABLES_INFORMATION_SCHEMA", informationCount.toString());
    console.log("PUBLIC_BASE_TABLES_PG_TABLES", catalogCount.toString());
    if (!accessDetails.public_exists) {
      console.log("PUBLIC_SCHEMA_NOT_FOUND");
    } else if (catalogCount > informationCount) {
      console.log("PUBLIC_TABLE_VISIBILITY_DIFFERENCE_PRIVILEGES_POSSIBLE");
    } else if (catalogCount < informationCount) {
      console.log("PUBLIC_TABLE_COUNTS_DIFFER_REQUIRES_VERIFICATION");
    } else if (catalogCount === 0n) {
      console.log("NO_PUBLIC_BASE_TABLES_VISIBLE_IN_EITHER_SOURCE");
    } else {
      console.log("PUBLIC_BASE_TABLE_COUNTS_MATCH");
    }

    const safeIdentifier = value => typeof value === "string" &&
      /^[a-zA-Z0-9_]{1,63}$/.test(value) &&
      !sensitiveValues.some(secret => value.toLowerCase().includes(secret));
    const aliases = { schema: new Map(), table: new Map(), column: new Map(), type: new Map() };
    const displayIdentifier = (value, kind) => {
      if (safeIdentifier(value)) return value;
      const entries = aliases[kind];
      if (!entries.has(value)) entries.set(value, entries.size + 1);
      return `REDACTED_${kind.toUpperCase()}_${entries.get(value)}`;
    };
    const displaySchema = value => displayIdentifier(value, "schema");
    const safeType = value => typeof value === "string" &&
      /^[a-zA-Z0-9_ -]{1,63}$/.test(value) &&
      !sensitiveValues.some(secret => value.toLowerCase().includes(secret));

    const context = await client.query(
      `SELECT current_database() AS database_name,
              current_schema() AS current_schema,
              current_schemas(true)::text[] AS search_path,
              to_regclass('migrations') IS NOT NULL AS in_search_path`
    );
    const details = context.rows[0];
    console.log("CURRENT_DATABASE", safeIdentifier(details.database_name) ? details.database_name : "REDACTED");
    console.log("CURRENT_SCHEMA", details.current_schema === null ? "NONE" : displaySchema(details.current_schema));
    console.log("CURRENT_SCHEMAS", JSON.stringify(details.search_path.map(displaySchema)));
    console.log("MIGRATIONS_IN_SEARCH_PATH", details.in_search_path);

    const schemas = await client.query(
      `SELECT n.nspname AS schema_name,
              has_schema_privilege(current_user, n.oid, 'USAGE') AS schema_usage,
              has_schema_privilege(current_user, n.oid, 'CREATE') AS schema_create,
              COALESCE(c.base_tables, 0)::text AS catalog_base_tables,
              COALESCE(c.views, 0)::text AS catalog_views,
              COALESCE(c.foreign_tables, 0)::text AS catalog_foreign_tables,
              COALESCE(c.migrations, 0)::text AS catalog_migrations,
              COALESCE(v.base_tables, 0)::text AS visible_base_tables,
              COALESCE(v.views, 0)::text AS visible_views,
              COALESCE(v.foreign_tables, 0)::text AS visible_foreign_tables,
              COALESCE(v.migrations, 0)::text AS visible_migrations
       FROM pg_catalog.pg_namespace n
       LEFT JOIN (
         SELECT relnamespace,
                count(*) FILTER (WHERE relkind IN ('r', 'p')) AS base_tables,
                count(*) FILTER (WHERE relkind = 'v') AS views,
                count(*) FILTER (WHERE relkind = 'f') AS foreign_tables,
                count(*) FILTER (WHERE relname = 'migrations' AND relkind IN ('r', 'p', 'f')) AS migrations
         FROM pg_catalog.pg_class
         GROUP BY relnamespace
       ) c ON c.relnamespace = n.oid
       LEFT JOIN (
         SELECT table_schema,
                count(*) FILTER (WHERE table_type = 'BASE TABLE') AS base_tables,
                count(*) FILTER (WHERE table_type = 'VIEW') AS views,
                count(*) FILTER (WHERE table_type = 'FOREIGN') AS foreign_tables,
                count(*) FILTER (WHERE table_name = 'migrations' AND table_type IN ('BASE TABLE', 'FOREIGN')) AS migrations
         FROM information_schema.tables
         WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
           AND table_schema !~ '^pg_'
         GROUP BY table_schema
       ) v ON v.table_schema = n.nspname
       WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
         AND n.nspname !~ '^pg_'
       ORDER BY n.nspname`
    );
    const countFields = [
      "catalog_base_tables", "catalog_views", "catalog_foreign_tables", "catalog_migrations",
      "visible_base_tables", "visible_views", "visible_foreign_tables", "visible_migrations"
    ];
    for (const schema of schemas.rows) {
      if (countFields.some(field => typeof schema[field] !== "string" || !/^\d+$/.test(schema[field]))) {
        throw new Error();
      }
      const name = displaySchema(schema.schema_name);
      console.log("USER_SCHEMA", name, "USAGE", schema.schema_usage, "CREATE", schema.schema_create);
      console.log(
        "SCHEMA_CATALOG_COUNTS", name, "BASE_TABLE", schema.catalog_base_tables,
        "VIEW", schema.catalog_views, "FOREIGN_TABLE", schema.catalog_foreign_tables,
        "MIGRATIONS", schema.catalog_migrations
      );
      console.log(
        "SCHEMA_VISIBLE_COUNTS", name, "BASE_TABLE", schema.visible_base_tables,
        "VIEW", schema.visible_views, "FOREIGN_TABLE", schema.visible_foreign_tables,
        "MIGRATIONS", schema.visible_migrations
      );
      if (BigInt(schema.catalog_base_tables) > BigInt(schema.visible_base_tables) ||
          BigInt(schema.catalog_views) > BigInt(schema.visible_views) ||
          BigInt(schema.catalog_foreign_tables) > BigInt(schema.visible_foreign_tables)) {
        console.log("SCHEMA_VISIBILITY_DIFFERENCE_PRIVILEGES_POSSIBLE", name);
      }
    }
    console.log(schemas.rows.some(schema => BigInt(schema.catalog_migrations) > 0n)
      ? "MIGRATIONS_TABLE_FOUND_IN_USER_SCHEMA_CATALOG"
      : "MIGRATIONS_TABLE_NOT_FOUND_IN_USER_SCHEMA_CATALOG");

    const tables = await client.query(
      `SELECT table_schema, table_name, table_type FROM information_schema.tables
       WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
         AND table_schema !~ '^pg_'
         AND table_type IN ('BASE TABLE', 'VIEW', 'FOREIGN', 'LOCAL TEMPORARY')
       ORDER BY table_schema, table_name`
    );
    const tableTypes = new Set(["BASE TABLE", "FOREIGN", "LOCAL TEMPORARY"]);
    for (const table of tables.rows) {
      console.log(
        "VISIBLE_TABLE",
        displaySchema(table.table_schema),
        displayIdentifier(table.table_name, "table"),
        tableTypes.has(table.table_type) || table.table_type === "VIEW" ? table.table_type : "OTHER"
      );
    }

    if (tables.rows.some(table => table.table_name === "migrations" && tableTypes.has(table.table_type))) {
      console.log("MIGRATIONS_TABLE_FOUND_IN_VISIBLE_USER_SCHEMAS");
    } else {
      console.log("MIGRATIONS_TABLE_NOT_FOUND_IN_VISIBLE_USER_SCHEMAS");
    }

    const columns = await client.query(
      `SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.udt_name
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_catalog = c.table_catalog
        AND t.table_schema = c.table_schema
        AND t.table_name = c.table_name
       WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema')
         AND c.table_schema !~ '^pg_'
         AND t.table_type IN ('BASE TABLE', 'VIEW', 'FOREIGN', 'LOCAL TEMPORARY')
       ORDER BY c.table_schema, c.table_name, c.ordinal_position`
    );
    for (const column of columns.rows) {
      console.log(
        "COLUMN",
        displaySchema(column.table_schema),
        displayIdentifier(column.table_name, "table"),
        displayIdentifier(column.column_name, "column"),
        safeType(column.data_type) ? column.data_type : "REDACTED_TYPE",
        displayIdentifier(column.udt_name, "type")
      );
    }
  } catch (error) {
    logDiagnostic("AUDIT_FAILED", error);
    process.exitCode = 1;
  } finally {
    if (transaction) {
      try { await client.query("ROLLBACK"); }
      catch (error) {
        logDiagnostic("ROLLBACK_FAILED", error);
        process.exitCode = 1;
      }
    }
    if (client) {
      try { await client.end(); }
      catch (error) {
        logDiagnostic("DISCONNECT_FAILED", error);
        process.exitCode = 1;
      }
    }
  }
})();
'@ | node -
    if ($LASTEXITCODE -ne 0) {
        Write-Output 'Audit muvaffaqiyatsiz tugadi.'
    }
}
catch {
    Write-Output "Auditni ishga tushirib bo'lmadi."
}
finally {
    try {
        $clipboardUrl = $null
        [Environment]::SetEnvironmentVariable(
            'FRAGSCOPE_AUDIT_DATABASE_URL',
            $oldUrl,
            'Process'
        )
    }
    finally {
        if ($locationChanged) { Pop-Location }
    }
}
