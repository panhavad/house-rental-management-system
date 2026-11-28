// Must run before Auth.js reads AUTH_URL / NEXTAUTH_URL (drops empty/localhost values).
import "@/lib/public-url";
import NextAuth, { type NextAuthConfig, type Session } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { findLoginCandidates } from "@/lib/login-candidates";
import { getGoogleSsoConfig } from "@/lib/platform-settings";
import { ensureGoogleAccount, identityForVerifiedEmail } from "@/lib/auth-identity";
import { verifySessionUpdate } from "@/lib/session-update";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getAuthSecret } from "@/lib/auth-secret";

type AvailableWorkspaces = Session["user"]["availableWorkspaces"];

async function requiresTwoFactor(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { totpEnabled: true } });
  return !!user?.totpEnabled;
}

const credentialsProvider = Credentials({
  credentials: {
    // "workspace" is no longer a field on the visible login form — everyone
    // signs in with just email + password. It's only ever supplied
    // internally: either by the login flow once it has figured out which
    // single workspace the credentials resolve to (see
    // app/login/actions.ts), or omitted entirely for the Super Admin.
    workspace: { label: "Workspace", type: "text" },
    email: { label: "Email", type: "email" },
    password: { label: "Password", type: "password" },
  },
  async authorize(credentials) {
    const email = credentials?.email;
    const password = credentials?.password;
    const workspaceSlug =
      typeof credentials?.workspace === "string" ? credentials.workspace.trim().toLowerCase() : "";
    if (typeof email !== "string" || typeof password !== "string") {
      return null;
    }

    // Auth.js also exposes this provider directly at /api/auth/callback/credentials,
    // bypassing the login form's own limiter, so brute force is capped here too.
    if (!consumeRateLimit(`authorize:${email.trim().toLowerCase()}`, 20, 15 * 60 * 1000).allowed) {
      return null;
    }

    if (workspaceSlug) {
      // Workspace-scoped login: admins/managers/staff/viewers all sign in this way.
      const workspace = await prisma.workspace.findUnique({ where: { slug: workspaceSlug } });
      if (!workspace || !workspace.isActive) return null;

      const user = await prisma.user.findUnique({
        where: { workspaceId_email: { workspaceId: workspace.id, email: email.toLowerCase() } },
      });
      if (!user || !user.isActive) return null;

      const passwordsMatch = await compare(password, user.passwordHash);
      if (!passwordsMatch) return null;

      // Re-derive every other workspace (and/or the Super Admin account)
      // this same email + password is *also* valid for, independently
      // re-verifying each one's own password hash — this is what powers
      // the in-app "switch workspace" list, so it must never trust
      // anything other than a fresh DB + bcrypt check.
      const allCandidates = await findLoginCandidates(email, password);
      const availableWorkspaces = allCandidates
        .filter((c): c is Extract<typeof c, { kind: "workspace" }> => c.kind === "workspace")
        .map((c) => ({
          userId: c.userId,
          role: c.role,
          workspaceId: c.workspaceId,
          workspaceName: c.workspaceName,
          workspaceSlug: c.workspaceSlug,
        }));

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        workspaceId: user.workspaceId,
        workspaceName: workspace.name,
        availableWorkspaces,
      };
    }

    // No workspace given: only the platform super admin can sign in this way.
    const user = await prisma.user.findFirst({
      where: { workspaceId: null, email: email.toLowerCase(), role: "SUPER_ADMIN" },
    });
    if (!user || !user.isActive) return null;

    const passwordsMatch = await compare(password, user.passwordHash);
    if (!passwordsMatch) return null;

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      workspaceId: user.workspaceId,
      workspaceName: null,
      availableWorkspaces: [],
    };
  },
});

/**
 * Built per request so Google credentials saved from Super Admin -> Settings take
 * effect without a restart (the lookup itself is cached for a few seconds).
 */
async function buildConfig(): Promise<NextAuthConfig> {
  const google = await getGoogleSsoConfig();

  return {
    secret: getAuthSecret(),
    // Required for self-hosted deployments (Docker, VPS, custom domains, etc.) —
    // without this, Auth.js only trusts a small list of known hosting providers and
    // rejects every request with an "UntrustedHost" error outside of local dev.
    trustHost: true,
    session: {
      strategy: "jwt",
      // Keep people signed in for a full year instead of the default 30 days —
      // this is an internal property-management tool, not a banking app, so
      // minimizing re-login prompts matters more than a short session.
      maxAge: 60 * 60 * 24 * 365,
      // Every visit within a week of the last one silently re-issues the
      // session for another full year, so an actively-used login effectively
      // never expires; only a full year of total inactivity signs someone out.
      updateAge: 60 * 60 * 24 * 7,
    },
    pages: {
      signIn: "/login",
      error: "/login",
    },
    providers: google
      ? [credentialsProvider, Google({ clientId: google.clientId, clientSecret: google.clientSecret })]
      : [credentialsProvider],
    callbacks: {
      async signIn({ account, profile }) {
        if (account?.provider !== "google") return true;
        if (!profile?.email || profile.email_verified !== true) return "/login?error=GoogleEmailUnverified";
        const result = await ensureGoogleAccount(profile.email, profile.name ?? "");
        return result.ok ? true : `/login?error=${result.error}`;
      },
      async jwt({ token, user, account, trigger, session }) {
        if (user && account?.provider === "google") {
          const identity = user.email ? await identityForVerifiedEmail(user.email) : null;
          if (!identity) throw new Error("No account for this Google identity.");
          user = identity;
        }

        if (user) {
          token.id = user.id;
          token.role = user.role;
          token.workspaceId = user.workspaceId;
          token.workspaceName = user.workspaceName;
          token.availableWorkspaces = user.availableWorkspaces;
          token.name = user.name;
          token.email = user.email;
          // Authenticator-app 2FA is checked *after* the first factor (password or
          // Google), so it works the same for every sign-in method: the session
          // exists but is parked on /two-factor until a valid code is entered.
          token.twoFactorPending = await requiresTwoFactor(user.id!);
        }

        // Any signed-in browser can POST arbitrary `data` to /api/auth/session,
        // which lands here. Only HMAC-signed payloads produced by our own server
        // actions are honoured, and each is re-validated against the database.
        if (trigger === "update") {
          const payload = verifySessionUpdate((session as { signed?: unknown } | undefined)?.signed);
          if (!payload) return token;

          if (payload.kind === "two-factor-verified" && payload.userId === token.id) {
            token.twoFactorPending = false;
          }

          if (payload.kind === "switch-workspace") {
            const allowed = ((token.availableWorkspaces ?? []) as AvailableWorkspaces).some(
              (w) => w.userId === payload.userId && w.workspaceId === payload.workspaceId
            );
            const target = allowed
              ? await prisma.user.findFirst({
                  where: { id: payload.userId, workspaceId: payload.workspaceId, isActive: true },
                  include: { workspace: true },
                })
              : null;
            if (target?.workspace?.isActive) {
              token.id = target.id;
              token.role = target.role;
              token.workspaceId = target.workspace.id;
              token.workspaceName = target.workspace.name;
              token.name = target.name;
              token.twoFactorPending = target.totpEnabled;
            }
          }

          if (payload.kind === "add-workspace") {
            const added = await prisma.user.findUnique({ where: { id: payload.userId }, include: { workspace: true } });
            if (added?.workspace && added.email === token.email) {
              const others = ((token.availableWorkspaces ?? []) as AvailableWorkspaces).filter((w) => w.workspaceId !== added.workspace!.id);
              token.availableWorkspaces = [
                ...others,
                {
                  userId: added.id,
                  role: added.role,
                  workspaceId: added.workspace.id,
                  workspaceName: added.workspace.name,
                  workspaceSlug: added.workspace.slug,
                },
              ];
            }
          }
        }

        return token;
      },
      session({ session, token }) {
        if (session.user) {
          session.user.id = token.id as string;
          session.user.role = token.role as typeof session.user.role;
          session.user.workspaceId = (token.workspaceId ?? null) as string | null;
          session.user.workspaceName = (token.workspaceName ?? null) as string | null;
          session.user.availableWorkspaces = (token.availableWorkspaces ?? []) as typeof session.user.availableWorkspaces;
          session.user.twoFactorPending = token.twoFactorPending === true;
        }
        return session;
      },
    },
  };
}

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth(buildConfig);
