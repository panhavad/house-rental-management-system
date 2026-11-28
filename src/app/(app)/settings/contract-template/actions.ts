"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth-guard";
import { PERMISSIONS } from "@/lib/rbac";
import { getAppSettings } from "@/lib/currency";
import { generateContractAgreementPdf, type ContractPdfData } from "@/lib/contract-pdf";
import {
  saveWorkspaceContractTemplate,
  resetWorkspaceContractTemplate,
  getContractLeaseContext,
  saveWorkspaceLandlordDetails,
} from "@/lib/contract-template";
import { getActiveLanguage } from "@/lib/language";
import type { Locale } from "@/lib/language-catalog";
import type { Translations } from "@/lib/language-shared";

export async function updateContractTemplate(formData: FormData) {
  const user = await requirePermission(PERMISSIONS.CONTRACTS_WRITE);
  const content = String(formData.get("content") ?? "");

  if (content.trim()) {
    await saveWorkspaceContractTemplate(user.workspaceId, content);
  } else {
    // Saving a blank template just reverts to the built-in default.
    await resetWorkspaceContractTemplate(user.workspaceId);
  }

  revalidatePath("/settings/contract-template");
}

export async function resetContractTemplate() {
  const user = await requirePermission(PERMISSIONS.CONTRACTS_WRITE);
  await resetWorkspaceContractTemplate(user.workspaceId);
  revalidatePath("/settings/contract-template");
}

/** Saves the landlord ("Party A") details used by the {{landlord…}} placeholders. */
export async function updateLandlordDetails(formData: FormData) {
  const user = await requirePermission(PERMISSIONS.CONTRACTS_WRITE);
  const read = (name: string) => String(formData.get(name) ?? "").trim() || null;
  await saveWorkspaceLandlordDetails(user.workspaceId, {
    name: read("landlordName"),
    nationality: read("landlordNationality"),
    idNumber: read("landlordIdNumber"),
  });
  revalidatePath("/settings/contract-template");
}

/** Sample data used so the template can be previewed without a real room/contract to point it at. */
function buildSampleContractData(
  workspaceName: string,
  preparedByName: string,
  settings: ContractPdfData["settings"],
  leaseContext: Pick<ContractPdfData, "landlord" | "utilityRates">,
  locale: Locale,
  translations: Translations
): ContractPdfData {
  const startDate = new Date();
  const endDate = new Date(startDate);
  endDate.setFullYear(endDate.getFullYear() + 1);

  return {
    contract: {
      id: null,
      tenantName: "Jane Doe",
      tenantPhone: "012 345 678",
      tenantEmail: "jane.doe@example.com",
      tenantIdNumber: "ID-0000000",
      tenantNationality: "Cambodian",
      occupants: 2,
      rentalFee: 250,
      deposit: 500,
      waterMeterStart: 120,
      electricityMeterStart: 845,
      fixedUtilityEnabled: true,
      fixedWaterFee: 5,
      fixedElectricityFee: null,
      startDate,
      endDate,
      notes: "Sample note: tenant keeps one small pet cat, agreed verbally with the landlord.",
    },
    room: { name: "Room 101", type: "1 Bedroom", size: 30, floor: "1" },
    apartment: { name: "Sample Apartment", address: "123 Example Street, Sample City" },
    workspaceName,
    ...leaseContext,
    facilityNames: ["Air Conditioner", "Wi-Fi", "Kitchen"],
    settings,
    preparedByName,
    generatedAt: new Date(),
    isPreview: true,
    locale,
    translations,
  };
}

/** Renders whatever's currently typed in the editor (not necessarily saved yet) against sample data. */
export async function previewContractTemplate(formData: FormData): Promise<{ pdfBase64: string } | { error: string }> {
  const user = await requirePermission(PERMISSIONS.CONTRACTS_WRITE);
  const content = String(formData.get("content") ?? "");

  try {
    const [settings, language, leaseContext] = await Promise.all([
      getAppSettings(user.workspaceId),
      getActiveLanguage(),
      getContractLeaseContext(user.workspaceId),
    ]);
    const data = buildSampleContractData(
      user.workspaceName ?? "RentalHRM",
      user.name ?? "Property Manager",
      settings,
      leaseContext,
      language.locale,
      language.translations
    );
    const pdfBytes = await generateContractAgreementPdf(data, content);
    return { pdfBase64: Buffer.from(pdfBytes).toString("base64") };
  } catch (error) {
    console.error("Failed to generate contract template preview:", error);
    return { error: "Couldn't generate the preview PDF. Please check the template and try again." };
  }
}
