import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const pg = postgres(process.env.DATABASE_URL!, { max: 1 });
await migrate(drizzle(pg), { migrationsFolder: "./drizzle" });
console.log("Migrations applied");
await pg.end();
