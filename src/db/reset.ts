import "dotenv/config";
import postgres from "postgres";
import { assertSafeTarget } from "./guard";

assertSafeTarget("reset the database");
const pg = postgres(process.env.DATABASE_URL!, { max: 1 });
await pg.unsafe("DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;");
console.log("Database reset");
await pg.end();
