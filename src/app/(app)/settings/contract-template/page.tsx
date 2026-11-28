import type { ReactNode } from "react";
import { requirePermission } from "@/lib/auth-guard";
import { PERMISSIONS } from "@/lib/rbac";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { FileSignature, UserRound, Globe, IdCard, Save } from "lucide-react";
import { DEFAULT_CONTRACT_TEMPLATE, CONTRACT_TEMPLATE_PLACEHOLDERS } from "@/lib/contract-pdf";
import { getWorkspaceContractTemplate, getContractLeaseContext } from "@/lib/contract-template";
import {
  updateContractTemplate,
  resetContractTemplate,
  previewContractTemplate,
  updateLandlordDetails,
} from "@/app/(app)/settings/contract-template/actions";
import { ContractTemplateEditor } from "@/app/(app)/settings/contract-template/ContractTemplateEditor";

const PLACEHOLDER_GROUPS = Array.from(new Set(CONTRACT_TEMPLATE_PLACEHOLDERS.map((placeholder) => placeholder.group)));

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-slate-100 px-1 py-0.5 text-slate-700">{children}</code>;
}

export default async function ContractTemplatePage() {
  const user = await requirePermission(PERMISSIONS.CONTRACTS_WRITE);
  const [customContent, { landlord }] = await Promise.all([
    getWorkspaceContractTemplate(user.workspaceId),
    getContractLeaseContext(user.workspaceId),
  ]);

  return (
    <div>
      <PageHeader
        title="Contract template"
        description="Customize the lease agreement that's automatically generated as a PDF whenever a room contract is started."
        breadcrumbs={[{ label: "Contract template" }]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardBody>
            <ContractTemplateEditor
              initialContent={customContent ?? DEFAULT_CONTRACT_TEMPLATE}
              isCustomized={customContent !== null}
              saveAction={updateContractTemplate}
              resetAction={resetContractTemplate}
              previewAction={previewContractTemplate}
            />
          </CardBody>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardBody>
              <div className="mb-3 flex items-center gap-2 text-slate-500">
                <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="text-sm font-medium">Landlord details (Party A)</p>
              </div>
              <p className="mb-3 text-xs text-slate-500">
                Printed wherever the template uses <Code>{"{{landlordName}}"}</Code>,{" "}
                <Code>{"{{landlordNationality}}"}</Code> and <Code>{"{{landlordIdNumber}}"}</Code>. Left blank, the
                name falls back to the workspace name and the others print as a dotted line to fill in by hand.
              </p>
              <form action={updateLandlordDetails} className="flex flex-col gap-3">
                <Field label="Landlord name" htmlFor="landlordName" icon={UserRound}>
                  <Input
                    id="landlordName"
                    name="landlordName"
                    defaultValue={landlord.name ?? ""}
                    placeholder="e.g. Ms. LIM CHANNA"
                  />
                </Field>
                <Field label="Landlord nationality" htmlFor="landlordNationality" icon={Globe}>
                  <Input
                    id="landlordNationality"
                    name="landlordNationality"
                    defaultValue={landlord.nationality ?? ""}
                    placeholder="e.g. Cambodian"
                  />
                </Field>
                <Field label="Landlord ID card number" htmlFor="landlordIdNumber" icon={IdCard}>
                  <Input id="landlordIdNumber" name="landlordIdNumber" defaultValue={landlord.idNumber ?? ""} />
                </Field>
                <div>
                  <Button type="submit" variant="secondary" icon={Save}>
                    Save landlord details
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              <div className="mb-3 flex items-center gap-2 text-slate-500">
                <FileSignature className="h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="text-sm font-medium">How the template works</p>
              </div>
              <ul className="flex flex-col gap-2 text-xs text-slate-500">
                <li>
                  <Code># Title</Code> lines are centered, bold titles (use several for a bilingual title).{" "}
                  <Code>^ Text</Code> centers any other line.
                </li>
                <li>Text before the first heading is the introduction (e.g. the parties).</li>
                <li>
                  <Code>## Heading</Code> starts a numbered article. Put <Code>{"{{n}}"}</Code> (or{" "}
                  <Code>{"{{nKm}}"}</Code> for Khmer numerals) in it to place the number yourself. An article that ends
                  up empty (e.g. Additional Terms when no notes were entered) is left out and the rest renumber.
                </li>
                <li>
                  <Code>### Heading</Code> adds an un-numbered heading inside the same article — e.g. the English
                  heading under a Khmer one; <Code>{"{{n}}"}</Code> works there too.
                </li>
                <li>
                  <Code>- Text</Code> is a bullet point; <Code>**text**</Code> makes text bold.
                </li>
                <li>
                  A line like <Code>Label: {"{{value}}"}</Code> renders as a labeled field, and disappears if the
                  value is empty.
                </li>
                <li>
                  Any other line is paragraph text; a blank line starts a new paragraph. A placeholder with no value
                  prints as a dotted blank to fill in by hand.
                </li>
                <li>
                  <Code>@subtitle: off</Code> hides the workspace name and date under the title.{" "}
                  <Code>@landlord-signature: Text</Code> / <Code>@tenant-signature: Text</Code> set the captions above
                  each signature line (repeat for more lines).
                </li>
                <li>Khmer and English can be mixed freely, even within one line.</li>
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              <p className="mb-3 text-sm font-medium text-slate-700">Available placeholders</p>
              <div className="flex flex-col gap-4">
                {PLACEHOLDER_GROUPS.map((group) => (
                  <div key={group} className="flex flex-col gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{group}</p>
                    {CONTRACT_TEMPLATE_PLACEHOLDERS.filter((placeholder) => placeholder.group === group).map(
                      (placeholder) => (
                        <div key={placeholder.token} className="text-xs">
                          <code className="rounded bg-slate-100 px-1 py-0.5 font-medium text-slate-700">
                            {`{{${placeholder.token}}}`}
                          </code>
                          <p className="mt-0.5 text-slate-500">{placeholder.label}</p>
                        </div>
                      )
                    )}
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
