import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

/** Builds a fresh, fully migrated SQLite database (prisma/test.db) for the integration tests. */
export default function setup() {
  const root = path.resolve(__dirname, "..");
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(path.join(root, "prisma", `test.db${suffix}`), { force: true });
  }
  execSync("npx prisma migrate deploy", {
    cwd: root,
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: "file:./test.db" },
  });
}
