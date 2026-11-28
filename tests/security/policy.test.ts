import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..", "..");
const read = (relative: string) => readFileSync(path.join(ROOT, relative), "utf8");

function walk(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full, exts));
    else if (exts.some((ext) => full.endsWith(ext))) out.push(full);
  }
  return out;
}

const SOURCE_FILES = walk(path.join(ROOT, "src"), [".ts", ".tsx", ".css"]);

describe("deployment policy (docker-compose.yml / Dockerfile)", () => {
  const compose = read("docker-compose.yml");
  const dockerfile = read("Dockerfile");

  it("publishes no host ports and listens on 80 internally", () => {
    expect(compose).not.toMatch(/^\s*ports:/m);
    expect(compose).toMatch(/PORT: "80"/);
    expect(dockerfile).toMatch(/ENV PORT=80/);
    expect(dockerfile).toMatch(/EXPOSE 80/);
  });

  it("joins the external tunnel_net network", () => {
    expect(compose).toMatch(/networks:\s*\n\s*#[^\n]*\n\s*#[^\n]*\n\s*tunnel_net:\s*\n\s*external: true/);
  });

  it("builds the app locally and never pulls a pre-built app image", () => {
    expect(compose).toMatch(/build:/);
    expect(compose).toMatch(/pull_policy: build/);
    const images = [...compose.matchAll(/^\s*image:\s*(.+)$/gm)].map((m) => m[1].trim());
    expect(images).toEqual(["rentalhrm:local"]);
  });

  it("contains no auto-updater", () => {
    for (const text of [compose, dockerfile, read("package.json")]) {
      expect(text.toLowerCase()).not.toMatch(/watchtower|autoupdate|auto-update/);
    }
  });

  it("repairs volume ownership as root, then runs the app as nextjs", () => {
    const entrypoint = read("docker-entrypoint.sh");
    expect(dockerfile).toMatch(/apk add --no-cache su-exec/);
    expect(dockerfile).not.toMatch(/^USER /m);
    expect(entrypoint).toMatch(/if \[ "\$\(id -u\)" = "0" \]/);
    expect(entrypoint).toMatch(/chown "\$APP_USER:\$APP_GROUP"/);
    expect(entrypoint).toMatch(/exec su-exec "\$APP_USER" "\$0" "\$@"/);
    // An unwritable maintenance directory (left root-owned by older releases) must not stop the app.
    const maintenanceBlock = entrypoint.slice(entrypoint.indexOf("preparing maintenance directory"));
    expect(maintenanceBlock.slice(0, maintenanceBlock.indexOf("migrate deploy"))).not.toMatch(/exit 1/);
  });
});

describe("UI policy", () => {
  it("uses no emoji characters anywhere in the source", () => {
    const emoji = /\p{Extended_Pictographic}/u;
    const offenders = SOURCE_FILES.filter((file) => emoji.test(readFileSync(file, "utf8").replace(/[©®™]/g, "")));
    expect(offenders.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it("gives every labelled form field an icon", () => {
    const offenders: string[] = [];
    for (const file of SOURCE_FILES.filter((f) => f.endsWith(".tsx"))) {
      for (const match of readFileSync(file, "utf8").matchAll(/<Field\b[^>]*>/g)) {
        if (!/\bicon=/.test(match[0])) offenders.push(`${path.relative(ROOT, file)}: ${match[0].slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("server action authorization", () => {
  // Public by design: they establish the session themselves (and are rate limited).
  const PUBLIC_ACTION_FILES = ["src/app/login/actions.ts", "src/app/signup/actions.ts", "src/lib/actions/logout.ts"];
  const GUARD = /\b(requireUser|requireWorkspaceUser|requireActiveWorkspaceUser|requirePermission|requireSuperAdmin|auth)\(/;

  const actionFiles = SOURCE_FILES.filter((f) => /^["']use server["']/.test(readFileSync(f, "utf8").trimStart()));

  it("finds the server action modules", () => {
    expect(actionFiles.length).toBeGreaterThan(15);
  });

  it("checks the caller in every exported server action", () => {
    const offenders: string[] = [];
    for (const file of actionFiles) {
      const relative = path.relative(ROOT, file).replace(/\\/g, "/");
      if (PUBLIC_ACTION_FILES.includes(relative)) continue;
      const text = readFileSync(file, "utf8");
      const exports = [...text.matchAll(/export async function (\w+)\s*\(/g)];
      exports.forEach((match, i) => {
        const end = i + 1 < exports.length ? exports[i + 1].index : text.length;
        const body = text.slice(match.index, end);
        // A helper defined in the same file that itself calls a guard also counts.
        const helperGuard = [...text.matchAll(/async function (\w+)\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g)]
          .filter((h) => GUARD.test(h[2]))
          .some((h) => body.includes(`${h[1]}(`));
        if (!GUARD.test(body) && !helperGuard) offenders.push(`${relative}#${match[1]}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe("backward compatibility", () => {
  it("marks every pre-existing user approved when adding account approval", () => {
    const dir = readdirSync(path.join(ROOT, "prisma", "migrations")).find((d) => d.endsWith("add_accounts_security_licensing"));
    expect(dir).toBeDefined();
    const sql = read(path.join("prisma", "migrations", dir!, "migration.sql"));
    expect(sql).toMatch(/'APPROVED', "createdAt", CURRENT_TIMESTAMP FROM "User"/);
  });

  it("keeps new columns optional or defaulted so older rows stay valid", () => {
    const schema = read("prisma/schema.prisma");
    expect(schema).toMatch(/approvalStatus\s+String\s+@default\("APPROVED"\)/);
    expect(schema).toMatch(/expiresAt\s+DateTime\?/);
    expect(schema).toMatch(/landingPageEnabled\s+Boolean\s+@default\(true\)/);
  });
});
