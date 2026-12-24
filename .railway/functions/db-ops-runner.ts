import { SQL } from "bun";

const db = new SQL(Bun.env.DATABASE_URL!);

interface Table {
  schema_name: string;
  table_name: string;
  table_comment: string | null;
  relkind: string;
  estimated_rows: number;
}

interface Column {
  schema_name: string;
  table_name: string;
  ordinal_position: number;
  column_name: string;
  data_type: string;
  nullable: boolean;
  column_default: string | null;
  identity: boolean;
  generated: boolean;
  column_comment: string | null;
}

interface Constraint {
  schema_name: string;
  table_name: string;
  constraint_name: string;
  constraint_type: string;
  local_columns: string[];
  referenced_schema: string | null;
  referenced_table: string | null;
  referenced_columns: string[] | null;
  definition: string;
}

interface Index {
  schema_name: string;
  table_name: string;
  index_name: string;
  index_definition: string;
}

async function main() {
  try {
    // Fetch tables
    const tables = await db`
      SELECT
        n.nspname as schema_name,
        c.relname as table_name,
        obj_description(c.oid, 'pg_class') as table_comment,
        c.relkind,
        c.reltuples::bigint as estimated_rows
      FROM pg_class c
      JOIN pg_namespace n ON c.relnamespace = n.oid
      WHERE c.relkind IN ('r', 'p')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'catalog')
        AND c.relname NOT LIKE 'pg_toast%'
        AND c.relname NOT LIKE 'pg_temp%'
      ORDER BY n.nspname, c.relname
    `;

    // Fetch columns
    const columns = await db`
      SELECT
        n.nspname as schema_name,
        c.relname as table_name,
        a.attnum as ordinal_position,
        a.attname as column_name,
        format_type(a.atttypid, a.atttypmod) as data_type,
        NOT a.attnotnull as nullable,
        pg_get_expr(d.adbin, d.adrelid) as column_default,
        a.attidentity != '' as identity,
        a.attgenerated != '' as generated,
        col_description(c.oid, a.attnum) as column_comment
      FROM pg_attribute a
      JOIN pg_class c ON a.attrelid = c.oid
      JOIN pg_namespace n ON c.relnamespace = n.oid
      LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
      WHERE c.relkind IN ('r', 'p')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'catalog')
        AND c.relname NOT LIKE 'pg_toast%'
        AND c.relname NOT LIKE 'pg_temp%'
        AND a.attnum > 0
        AND NOT a.attisdropped
      ORDER BY n.nspname, c.relname, a.attnum
    `;

    // Fetch constraints with correlated subqueries for column resolution
    const constraints = await db`
      SELECT
        n.nspname as schema_name,
        c.relname as table_name,
        con.conname as constraint_name,
        con.contype as constraint_type,
        ARRAY(
          SELECT a.attname
          FROM unnest(con.conkey) WITH ORDINALITY AS k(attnum, ord)
          JOIN pg_attribute a ON a.attrelid=con.conrelid AND a.attnum=k.attnum
          ORDER BY k.ord
        ) AS local_columns,
        rn.nspname as referenced_schema,
        rc.relname as referenced_table,
        CASE WHEN con.contype='f' THEN
          ARRAY(
            SELECT a.attname
            FROM unnest(con.confkey) WITH ORDINALITY AS k(attnum, ord)
            JOIN pg_attribute a ON a.attrelid=con.confrelid AND a.attnum=k.attnum
            ORDER BY k.ord
          )
        ELSE NULL END AS referenced_columns,
        pg_get_constraintdef(con.oid) as definition
      FROM pg_constraint con
      JOIN pg_class c ON con.conrelid = c.oid
      JOIN pg_namespace n ON c.relnamespace = n.oid
      LEFT JOIN pg_class rc ON rc.oid = con.confrelid
      LEFT JOIN pg_namespace rn ON rn.oid = rc.relnamespace
      WHERE con.contype IN ('p', 'u', 'f')
        AND n.nspname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'catalog')
        AND c.relname NOT LIKE 'pg_toast%'
        AND c.relname NOT LIKE 'pg_temp%'
      ORDER BY n.nspname, c.relname, con.conname
    `;

    // Fetch indexes
    const indexes = await db`
      SELECT
        schemaname as schema_name,
        tablename as table_name,
        indexname as index_name,
        indexdef as index_definition
      FROM pg_indexes
      WHERE schemaname NOT IN ('pg_catalog', 'information_schema', 'pg_toast', 'catalog')
        AND tablename NOT LIKE 'pg_toast%'
        AND tablename NOT LIKE 'pg_temp%'
      ORDER BY schemaname, tablename, indexname
    `;

    // Build final catalog object
    const catalog = {
      tables: tables.map((t: any) => ({
        schema_name: t.schema_name,
        table_name: t.table_name,
        table_comment: t.table_comment,
        relkind: t.relkind,
        estimated_rows: Number(t.estimated_rows),
      })),
      columns: columns.map((c: any) => ({
        schema_name: c.schema_name,
        table_name: c.table_name,
        ordinal_position: c.ordinal_position,
        column_name: c.column_name,
        data_type: c.data_type,
        nullable: c.nullable,
        column_default: c.column_default,
        identity: c.identity,
        generated: c.generated,
        column_comment: c.column_comment,
      })),
      constraints: constraints.map((con: any) => ({
        schema_name: con.schema_name,
        table_name: con.table_name,
        constraint_name: con.constraint_name,
        constraint_type: con.constraint_type,
        local_columns: con.local_columns || [],
        referenced_schema: con.referenced_schema,
        referenced_table: con.referenced_table,
        referenced_columns: con.referenced_columns,
        definition: con.definition,
      })),
      indexes: indexes.map((i: any) => ({
        schema_name: i.schema_name,
        table_name: i.table_name,
        index_name: i.index_name,
        index_definition: i.index_definition,
      })),
    };

    // Serialize with BigInt handling
    const jsonStr = JSON.stringify(catalog, (key, value) => {
      if (typeof value === 'bigint') {
        return value.toString();
      }
      return value;
    });

    // Base64 encode and chunk (max 7000 chars per chunk)
    const base64 = Buffer.from(jsonStr).toString('base64');
    const chunkSize = 7000;
    const chunks = [];
    for (let i = 0; i < base64.length; i += chunkSize) {
      chunks.push(base64.slice(i, i + chunkSize));
    }

    // Log chunks
    const totalChunks = chunks.length;
    for (let i = 0; i < chunks.length; i++) {
      console.log(`CATALOG_META::${i}::${totalChunks}::${chunks[i]}`);
    }

    // Log summary
    console.log(
      `CATALOG_META_SUMMARY::${catalog.tables.length}::${catalog.columns.length}::${catalog.constraints.length}::${catalog.indexes.length}`
    );
  } catch (error) {
    console.error('Metadata inspection failed:', error);
    process.exit(1);
  }
}

await main();
