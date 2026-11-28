import { Prisma } from "@prisma/client";
import {
  UserPlus,
  User,
  Mail,
  Lock,
  ShieldCheck,
  Building2,
  CalendarClock,
  CalendarPlus,
  Search,
  Filter,
  BadgeCheck,
  KeyRound,
  ShieldOff,
  UserX,
  UserCheck,
  Trash2,
  Save,
  Settings2,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireSuperAdmin } from "@/lib/auth-guard";
import { ROLE_LABELS } from "@/lib/rbac";
import { getAccountRestriction } from "@/lib/account-status";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { Field, Input, Select } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { ActionForm } from "@/components/ui/ActionForm";
import {
  createUserAction,
  approveUserAction,
  setExpiryAction,
  renewUserAction,
  resetPasswordAction,
  resetTwoFactorAction,
  toggleUserActiveAction,
  deleteUserAction,
} from "@/app/super-admin/users/actions";

export const dynamic = "force-dynamic";

const FILTERS = ["all", "pending", "expired", "inactive"] as const;
type FilterValue = (typeof FILTERS)[number];

function dateInput(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

export default async function SuperAdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const admin = await requireSuperAdmin();
  const { q = "", filter: filterParam } = await searchParams;
  const filter: FilterValue = (FILTERS as readonly string[]).includes(filterParam ?? "")
    ? (filterParam as FilterValue)
    : "all";
  const now = new Date();

  const where: Prisma.UserWhereInput = {};
  const query = q.trim();
  if (query) where.OR = [{ email: { contains: query.toLowerCase() } }, { name: { contains: query } }];
  if (filter === "pending") where.approvalStatus = "PENDING";
  if (filter === "expired") where.AND = [{ expiresAt: { lte: now } }, { role: { not: "SUPER_ADMIN" } }];
  if (filter === "inactive") where.isActive = false;

  const [users, workspaces, pendingCount] = await Promise.all([
    prisma.user.findMany({
      where,
      include: { workspace: { select: { name: true, isActive: true } } },
      orderBy: [{ approvalStatus: "desc" }, { createdAt: "desc" }],
      take: 200,
    }),
    prisma.workspace.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.user.count({ where: { approvalStatus: "PENDING" } }),
  ]);

  return (
    <div>
      <PageHeader
        title="Users"
        description="Every account on the platform: approve registrations, set expiry dates, renew, reset passwords, and remove users."
      />

      <Card className="mb-6">
        <CardBody>
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900">
            <UserPlus className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Add user
          </h2>
          <ActionForm action={createUserAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Name" htmlFor="new-name" icon={User} required>
              <Input id="new-name" name="name" required />
            </Field>
            <Field label="Email" htmlFor="new-email" icon={Mail} required>
              <Input id="new-email" name="email" type="email" required />
            </Field>
            <Field label="Password" htmlFor="new-password" icon={Lock} required>
              <Input id="new-password" name="password" type="password" minLength={8} autoComplete="new-password" required />
            </Field>
            <Field label="Workspace" htmlFor="new-workspace" icon={Building2} required>
              <Select id="new-workspace" name="workspaceId" required defaultValue="">
                <option value="" disabled>
                  Select a workspace
                </option>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Role" htmlFor="new-role" icon={ShieldCheck} required>
              <Select id="new-role" name="role" defaultValue="STAFF" required>
                <option value="ADMIN">{ROLE_LABELS.ADMIN}</option>
                <option value="MANAGER">{ROLE_LABELS.MANAGER}</option>
                <option value="STAFF">{ROLE_LABELS.STAFF}</option>
                <option value="VIEWER">{ROLE_LABELS.VIEWER}</option>
              </Select>
            </Field>
            <Field label="Expires on" htmlFor="new-expires" icon={CalendarClock} hint="Leave empty to never expire">
              <Input id="new-expires" name="expiresAt" type="date" />
            </Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <Button type="submit" icon={UserPlus}>
                Add user
              </Button>
            </div>
          </ActionForm>
        </CardBody>
      </Card>

      <form className="mb-4 flex flex-wrap items-end gap-3" method="get">
        <Field label="Search" htmlFor="q" icon={Search}>
          <Input id="q" name="q" defaultValue={query} placeholder="Name or email" className="w-64" />
        </Field>
        <Field label="Show" htmlFor="filter" icon={Filter}>
          <Select id="filter" name="filter" defaultValue={filter} className="w-48">
            <option value="all">All users</option>
            <option value="pending">Pending approval ({pendingCount})</option>
            <option value="expired">Expired</option>
            <option value="inactive">Deactivated</option>
          </Select>
        </Field>
        <Button type="submit" variant="secondary" icon={Search}>
          Apply
        </Button>
      </form>

      <Card>
        <ul className="divide-y divide-slate-100" data-testid="user-list">
          {users.length === 0 ? <li className="p-5 text-sm text-slate-500">No users match.</li> : null}
          {users.map((u) => {
            const restriction = getAccountRestriction(u, now);
            const isSelf = u.id === admin.id;
            const isPlatformAdmin = u.role === "SUPER_ADMIN";
            return (
              <li key={u.id} className="p-4" data-testid="user-row" data-email={u.email}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">
                      {u.name} {isSelf ? <span className="text-xs text-slate-400">(you)</span> : null}
                    </p>
                    <p className="truncate text-sm text-slate-500">
                      {u.email} · {ROLE_LABELS[u.role]}
                      {u.workspace ? ` · ${u.workspace.name}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {restriction === "PENDING" ? <Badge tone="amber">Pending approval</Badge> : null}
                    {restriction === "EXPIRED" ? <Badge tone="red">Expired</Badge> : null}
                    {!u.isActive ? <Badge tone="slate">Deactivated</Badge> : null}
                    {u.totpEnabled ? <Badge tone="green">2FA on</Badge> : null}
                    {!isPlatformAdmin && u.expiresAt && restriction !== "EXPIRED" ? (
                      <Badge tone="blue">{`Until ${dateInput(u.expiresAt)}`}</Badge>
                    ) : null}
                    {u.approvalStatus === "PENDING" ? (
                      <ActionForm action={approveUserAction.bind(null, u.id)}>
                        <Button type="submit" icon={BadgeCheck} className="px-2.5 py-1 text-xs">
                          Approve
                        </Button>
                      </ActionForm>
                    ) : null}
                  </div>
                </div>

                {isSelf ? null : (
                  <details className="group mt-3 rounded-md border border-slate-200">
                    <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      <Settings2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      Manage
                    </summary>
                    <div className="grid grid-cols-1 gap-5 border-t border-slate-200 p-4 md:grid-cols-2">
                      {isPlatformAdmin ? null : (
                        <>
                          <ActionForm action={setExpiryAction.bind(null, u.id)} className="flex flex-col gap-2">
                            <Field label="Expiry date" htmlFor={`exp-${u.id}`} icon={CalendarClock} hint="Empty = never expires">
                              <Input id={`exp-${u.id}`} name="expiresAt" type="date" defaultValue={dateInput(u.expiresAt)} />
                            </Field>
                            <div>
                              <Button type="submit" variant="secondary" icon={Save} className="px-2.5 py-1.5 text-xs">
                                Save expiry
                              </Button>
                            </div>
                          </ActionForm>
                          <ActionForm action={renewUserAction.bind(null, u.id)} className="flex flex-col gap-2">
                            <Field label="Renew for (days)" htmlFor={`renew-${u.id}`} icon={CalendarPlus} hint="Adds to the remaining time, without a license key">
                              <Input id={`renew-${u.id}`} name="days" type="number" min={1} max={3650} defaultValue={30} required />
                            </Field>
                            <div>
                              <Button type="submit" variant="secondary" icon={CalendarPlus} className="px-2.5 py-1.5 text-xs">
                                Renew
                              </Button>
                            </div>
                          </ActionForm>
                        </>
                      )}
                      <ActionForm action={resetPasswordAction.bind(null, u.id)} className="flex flex-col gap-2">
                        <Field label="New password" htmlFor={`pw-${u.id}`} icon={Lock}>
                          <Input id={`pw-${u.id}`} name="password" type="password" minLength={8} autoComplete="new-password" required />
                        </Field>
                        <div>
                          <Button type="submit" variant="secondary" icon={KeyRound} className="px-2.5 py-1.5 text-xs">
                            Reset password
                          </Button>
                        </div>
                      </ActionForm>
                      <div className="flex flex-wrap items-start gap-2">
                        {u.totpEnabled ? (
                          <ActionForm
                            action={resetTwoFactorAction.bind(null, u.id)}
                            confirmMessage="Turn off two-factor authentication for this user?"
                          >
                            <Button type="submit" variant="secondary" icon={ShieldOff} className="px-2.5 py-1.5 text-xs">
                              Reset 2FA
                            </Button>
                          </ActionForm>
                        ) : null}
                        <ActionForm action={toggleUserActiveAction.bind(null, u.id)}>
                          <Button
                            type="submit"
                            variant="secondary"
                            icon={u.isActive ? UserX : UserCheck}
                            className="px-2.5 py-1.5 text-xs"
                          >
                            {u.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        </ActionForm>
                        <ActionForm
                          action={deleteUserAction.bind(null, u.id)}
                          confirmMessage="Permanently remove this user? This cannot be undone."
                        >
                          <Button type="submit" variant="danger" icon={Trash2} className="px-2.5 py-1.5 text-xs">
                            Remove user
                          </Button>
                        </ActionForm>
                      </div>
                    </div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
