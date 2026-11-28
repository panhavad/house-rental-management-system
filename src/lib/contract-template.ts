import { prisma } from "@/lib/prisma";
import { DEFAULT_CONTRACT_TEMPLATE, type ContractPdfData } from "@/lib/contract-pdf";

/**
 * Returns a workspace's custom contract template content, or `null` if it
 * hasn't customized one (callers should fall back to `DEFAULT_CONTRACT_TEMPLATE`
 * — `generateContractAgreementPdf` already does this when passed `null`).
 */
export async function getWorkspaceContractTemplate(workspaceId: string): Promise<string | null> {
  const row = await prisma.contractTemplate.findUnique({ where: { workspaceId } });
  return row?.content ?? null;
}

/** Saves (or replaces) a workspace's custom contract template. */
export async function saveWorkspaceContractTemplate(workspaceId: string, content: string): Promise<void> {
  await prisma.contractTemplate.upsert({
    where: { workspaceId },
    update: { content },
    create: { workspaceId, content },
  });
}

/** Removes a workspace's customization, reverting it back to `DEFAULT_CONTRACT_TEMPLATE`. */
export async function resetWorkspaceContractTemplate(workspaceId: string): Promise<void> {
  await prisma.contractTemplate.deleteMany({ where: { workspaceId } });
}

export type LandlordDetails = ContractPdfData["landlord"];

/** The workspace-level inputs every generated agreement needs: who Party A is, and the current utility rates. */
export async function getContractLeaseContext(
  workspaceId: string
): Promise<Pick<ContractPdfData, "landlord" | "utilityRates">> {
  const [setting, waterRate, electricityRate] = await Promise.all([
    prisma.appSetting.findUnique({
      where: { workspaceId },
      select: { landlordName: true, landlordNationality: true, landlordIdNumber: true },
    }),
    prisma.utilityRate.findFirst({ where: { workspaceId, type: "WATER" }, orderBy: { effectiveFrom: "desc" } }),
    prisma.utilityRate.findFirst({ where: { workspaceId, type: "ELECTRICITY" }, orderBy: { effectiveFrom: "desc" } }),
  ]);
  return {
    landlord: {
      name: setting?.landlordName ?? null,
      nationality: setting?.landlordNationality ?? null,
      idNumber: setting?.landlordIdNumber ?? null,
    },
    utilityRates: {
      water: waterRate?.pricePerUnit ?? null,
      electricity: electricityRate?.pricePerUnit ?? null,
    },
  };
}

/** Saves the landlord ("Party A") identity printed on this workspace's agreements. */
export async function saveWorkspaceLandlordDetails(workspaceId: string, details: LandlordDetails): Promise<void> {
  const data = {
    landlordName: details.name,
    landlordNationality: details.nationality,
    landlordIdNumber: details.idNumber,
  };
  await prisma.appSetting.upsert({
    where: { workspaceId },
    update: data,
    create: { workspaceId, ...data },
  });
}

export { DEFAULT_CONTRACT_TEMPLATE };
