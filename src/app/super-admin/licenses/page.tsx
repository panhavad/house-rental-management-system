import { Ban, KeyRound, ListChecks } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ActionForm } from "@/components/ui/ActionForm";
import { LicenseGenerator } from "@/app/super-admin/licenses/LicenseGenerator";
import { revokeLicenseKeyAction } from "@/app/super-admin/licenses/actions";

export const dynamic = "force-dynamic";

export default async function LicensesPage() {
  const keys = await prisma.licenseKey.findMany({ orderBy: { createdAt: "desc" }, take: 300 });

  return (
    <div>
      <PageHeader
        title="License keys"
        description="Generate single-use keys with a custom duration. Expired users enter a key on their account page to reactivate."
      />

      <Card className="mb-6">
        <CardBody>
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Generate keys
          </h2>
          <LicenseGenerator />
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-slate-900">
            <ListChecks className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Issued keys
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Key</th>
                  <th className="py-2 pr-4 font-medium">Duration</th>
                  <th className="py-2 pr-4 font-medium">Note</th>
                  <th className="py-2 pr-4 font-medium">Created</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {keys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-4 text-slate-500">
                      No keys yet.
                    </td>
                  </tr>
                ) : null}
                {keys.map((key) => (
                  <tr key={key.id}>
                    <td className="py-2 pr-4 font-mono text-slate-700">HRM-...-{key.keyHint}</td>
                    <td className="py-2 pr-4 text-slate-700">{key.durationDays} days</td>
                    <td className="py-2 pr-4 text-slate-500">{key.note ?? ""}</td>
                    <td className="py-2 pr-4 text-slate-500">{key.createdAt.toISOString().slice(0, 10)}</td>
                    <td className="py-2 pr-4">
                      {key.revokedAt ? (
                        <Badge tone="slate">Revoked</Badge>
                      ) : key.redeemedAt ? (
                        <span className="text-xs text-slate-500">
                          <Badge tone="green">Redeemed</Badge> {key.redeemedByEmail} ·{" "}
                          {key.redeemedAt.toISOString().slice(0, 10)}
                        </span>
                      ) : (
                        <Badge tone="blue">Unused</Badge>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      {!key.revokedAt && !key.redeemedAt ? (
                        <ActionForm
                          action={revokeLicenseKeyAction.bind(null, key.id)}
                          confirmMessage="Revoke this key? It can no longer be redeemed."
                        >
                          <Button type="submit" variant="ghost" icon={Ban} className="px-2 py-1 text-xs">
                            Revoke
                          </Button>
                        </ActionForm>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
