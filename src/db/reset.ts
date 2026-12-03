import "dotenv/config";
import postgres from "postgres";

if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
  throw new Error("Refusing to reset a production database");
}
const pg = postgres(process.env.DATABASE_URL!, { max: 1 });
await pg.unsafe("DROP SCHEMA IF EXISTS public CASCADE; DROP SCHEMA IF EXISTS drizzle CASCADE; CREATE SCHEMA public;");
console.log("Database reset");
await pg.end();
