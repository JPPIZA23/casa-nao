import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "@/db/schema";

const url = process.env.TEST_DATABASE_URL ?? "postgres://casa_test@127.0.0.1:55439/casa_nao_test";
const parsed = new URL(url);
if (!["localhost", "127.0.0.1"].includes(parsed.hostname) || parsed.pathname !== "/casa_nao_test") {
  throw new Error("Integration tests require a localhost database named casa_nao_test");
}
export const testClient = postgres(url, { max: 6, prepare: false, onnotice: () => undefined });
export const testDb = drizzle(testClient, { schema });
