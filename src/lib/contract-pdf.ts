import { rgb } from "pdf-lib";
import { convertFromUsd, formatMoney, type AppSettings } from "@/lib/currency";
import {
  MARGIN,
  CONTENT_WIDTH,
  MUTED_COLOR,
  type Cursor,
  createPdfCursor,
  ensureSpace,
  drawRichText,
  drawField,
  formatDate,
  drawFooters,
  containsKhmer,
} from "@/lib/pdf-layout";
import type { Locale } from "@/lib/language-catalog";
import type { Translations } from "@/lib/language-shared";
import { contractFixedUtilityFees } from "@/lib/utility-billing";
import {
  toKhmerDigits,
  formatKhmerDate,
  formatEnglishDate,
  leaseLengthInMonths,
  formatPlainNumber,
  moneyInEnglishWords,
  moneyInKhmerWords,
} from "@/lib/lease-text";

const PREVIEW_COLOR = rgb(0.7, 0.35, 0.05);

export type ContractPdfData = {
  contract: {
    /** Null while previewing a contract that hasn't been created yet. */
    id: string | null;
    tenantName: string;
    tenantPhone: string | null;
    tenantEmail: string | null;
    tenantIdNumber: string | null;
    tenantNationality: string | null;
    occupants: number;
    rentalFee: number;
    deposit: number;
    /** Meter readings captured at move-in — the baseline for this tenancy's first utility bill. */
    waterMeterStart: number;
    electricityMeterStart: number;
    /** Flat monthly utility pricing; a null fee means that utility is billed by meter usage. */
    fixedUtilityEnabled: boolean;
    fixedWaterFee: number | null;
    fixedElectricityFee: number | null;
    startDate: Date;
    endDate: Date;
    notes: string | null;
  };
  room: {
    name: string;
    type: string;
    size: number | null;
    floor: string | null;
  };
  apartment: {
    name: string;
    address: string | null;
  };
  workspaceName: string;
  /** The landlord ("Party A"), from Settings → Contract template → Landlord details. */
  landlord: {
    name: string | null;
    nationality: string | null;
    idNumber: string | null;
  };
  /** The workspace's current price per unit (USD), or null if no rate has been set yet. */
  utilityRates: {
    water: number | null;
    electricity: number | null;
  };
  facilityNames: string[];
  settings: AppSettings;
  /** Whoever started the contract in the system — printed as the Landlord's representative. */
  preparedByName: string;
  generatedAt: Date;
  /** True while drafting/previewing a contract that hasn't actually been started yet. */
  isPreview?: boolean;
  locale: Locale;
  translations: Translations;
};

export type ContractTemplatePlaceholder = { token: string; label: string; group: string };

/**
 * Placeholders available inside a contract template's `{{token}}` markers,
 * shown to the user (grouped) in the template editor as a quick reference.
 * Tokens ending in `Km` are the Khmer rendering (Khmer numerals / words) of the
 * same value, for the Khmer half of a bilingual agreement.
 */
export const CONTRACT_TEMPLATE_PLACEHOLDERS: ContractTemplatePlaceholder[] = [
  { group: "Landlord (Party A)", token: "landlordName", label: "Landlord's name (falls back to the workspace name)" },
  { group: "Landlord (Party A)", token: "landlordNationality", label: "Landlord's nationality" },
  { group: "Landlord (Party A)", token: "landlordIdNumber", label: "Landlord's ID card number" },
  { group: "Landlord (Party A)", token: "workspaceName", label: "Workspace name" },
  { group: "Landlord (Party A)", token: "preparedByName", label: "Staff member starting the contract" },

  { group: "Tenant (Party B)", token: "tenantName", label: "Tenant's full name" },
  { group: "Tenant (Party B)", token: "tenantNationality", label: "Tenant's nationality" },
  { group: "Tenant (Party B)", token: "tenantIdNumber", label: "Tenant's ID/passport number" },
  { group: "Tenant (Party B)", token: "tenantPhone", label: "Tenant's phone number" },
  { group: "Tenant (Party B)", token: "tenantEmail", label: "Tenant's email address" },
  { group: "Tenant (Party B)", token: "occupants", label: "Number of people staying" },

  { group: "Property", token: "apartmentName", label: "Apartment/building name" },
  { group: "Property", token: "apartmentAddress", label: "Apartment/building address" },
  { group: "Property", token: "roomName", label: "Room name/number" },
  { group: "Property", token: "roomType", label: "Room type (e.g. Studio, 1 Bedroom)" },
  { group: "Property", token: "roomFloor", label: "Room floor" },
  { group: "Property", token: "roomSize", label: "Room size (e.g. \"35 m²\")" },
  { group: "Property", token: "facilities", label: "Comma-separated list of room facilities" },

  { group: "Lease term", token: "startDate", label: "Lease start date, in the app's current language" },
  { group: "Lease term", token: "endDate", label: "Lease end date, in the app's current language" },
  { group: "Lease term", token: "startDateEn", label: "Lease start date in English (e.g. December 12, 2022)" },
  { group: "Lease term", token: "endDateEn", label: "Lease end date in English" },
  { group: "Lease term", token: "startDateKm", label: "Lease start date in Khmer (e.g. ថ្ងៃទី១២ ខែធ្នូ ឆ្នាំ២០២២)" },
  { group: "Lease term", token: "endDateKm", label: "Lease end date in Khmer" },
  { group: "Lease term", token: "leaseMonths", label: "Lease length in months (e.g. 12)" },
  { group: "Lease term", token: "leaseMonthsKm", label: "Lease length in months, Khmer numerals (e.g. ១២)" },

  { group: "Rent & deposit", token: "rentalFee", label: "Monthly rent, formatted in the workspace currency" },
  { group: "Rent & deposit", token: "rentalFeeKm", label: "Monthly rent in Khmer numerals (e.g. ៣០០$)" },
  { group: "Rent & deposit", token: "rentalFeeWords", label: "Monthly rent in English words (e.g. Three Hundred United States Dollars only)" },
  { group: "Rent & deposit", token: "rentalFeeWordsKm", label: "Monthly rent in Khmer words (e.g. បីរយដុល្លារអាមេរិកគត់)" },
  { group: "Rent & deposit", token: "deposit", label: "Security deposit, formatted in the workspace currency" },
  { group: "Rent & deposit", token: "depositKm", label: "Security deposit in Khmer numerals" },
  { group: "Rent & deposit", token: "depositWords", label: "Security deposit in English words" },
  { group: "Rent & deposit", token: "depositWordsKm", label: "Security deposit in Khmer words" },
  { group: "Rent & deposit", token: "depositMonths", label: "Deposit expressed in months of rent (e.g. 1)" },
  { group: "Rent & deposit", token: "depositMonthsKm", label: "Deposit in months of rent, Khmer numerals (e.g. ១)" },

  { group: "Utilities", token: "waterRate", label: "Current water price per m³" },
  { group: "Utilities", token: "electricityRate", label: "Current electricity price per kWh" },
  { group: "Utilities", token: "waterCharge", label: "How water is charged (fixed price, or the metered rate)" },
  { group: "Utilities", token: "electricityCharge", label: "How electricity is charged (fixed price, or the metered rate)" },
  { group: "Utilities", token: "waterChargeKm", label: "How water is charged, in Khmer" },
  { group: "Utilities", token: "electricityChargeKm", label: "How electricity is charged, in Khmer" },
  { group: "Utilities", token: "waterMeterStart", label: "Water meter reading at move-in (e.g. 120 units)" },
  { group: "Utilities", token: "electricityMeterStart", label: "Electricity meter reading at move-in" },
  { group: "Utilities", token: "waterMeterStartKm", label: "Water meter reading at move-in, Khmer numerals" },
  { group: "Utilities", token: "electricityMeterStartKm", label: "Electricity meter reading at move-in, Khmer numerals" },

  { group: "Other", token: "notes", label: "Additional notes entered on the contract" },
  { group: "Other", token: "contractId", label: "Contract ID (or \"Draft\" while previewing)" },
  { group: "Other", token: "generatedDate", label: "Date the document was generated" },
];

/**
 * The built-in lease template: a bilingual Khmer / English house lease
 * agreement. Workspaces can override it from Settings → Contract template; an
 * empty/missing override falls back to this.
 *
 * Format (one instruction per line):
 * - `# Title` — centered, bold title line (repeatable). Without any, the
 *   generic "RESIDENTIAL RENTAL AGREEMENT" title is used.
 * - `^ Text` — centered line.
 * - `## Heading` — starts a numbered section. Numbering follows the order sections
 *   are actually rendered (a section with no visible content — e.g. Additional
 *   Terms when no notes were entered — is omitted and later ones renumber).
 *   Put `{{n}}` (or `{{nKm}}` for Khmer numerals) in the heading to place the
 *   number yourself; otherwise it's prefixed as "1. Heading".
 * - `### Heading` — an un-numbered heading inside the current section (e.g. the
 *   English heading of a bilingual article); `{{n}}`/`{{nKm}}` work here too.
 * - `- Text` — bullet point.
 * - `Label: value` (Latin label) — a bold-label field row, dropped entirely if
 *   its value resolves to nothing.
 * - `**text**` — bold, anywhere in a line.
 * - Anything else is paragraph text; a blank line starts a new paragraph.
 *   A placeholder with no value inside other text prints a dotted blank to fill
 *   in by hand; a line made only of empty placeholders is left out.
 * - `@subtitle: off` — hides the workspace name / "Prepared on" lines under the title.
 * - `@landlord-signature: Text` / `@tenant-signature: Text` — the caption(s)
 *   above each signature line (repeat the directive for more lines).
 */
export const DEFAULT_CONTRACT_TEMPLATE = `^ **ព្រះរាជាណាចក្រកម្ពុជា**
^ **ជាតិ សាសនា ព្រះមហាក្សត្រ**

# កិច្ចព្រមព្រៀងជួលផ្ទះ
# HOUSE LEASE AGREEMENT

@subtitle: off
@landlord-signature: ហត្ថលេខា ភាគី(ក)
@landlord-signature: Party A signature
@tenant-signature: ហត្ថលេខា ភាគី(ខ)
@tenant-signature: Party B signature

កិច្ចព្រមព្រៀងជួលផ្ទះនេះត្រូវបានធ្វើឡើងនៅ{{startDateKm}} នៅទីក្រុងភ្នំពេញ រវាងភាគីខាងក្រោម៖

This Lease Agreement has been entered into between the following Parties on {{startDateEn}} in the city of Phnom Penh:

**ភាគី(ក)៖** {{landlordName}} សញ្ជាតិ {{landlordNationality}} កាន់អត្តសញ្ញាណប័ណ្ណលេខ {{landlordIdNumber}} គឺជាម្ចាស់កម្មសិទ្ធិស្របច្បាប់នៃអគារលំនៅដ្ឋាន {{apartmentName}} អាសយដ្ឋាន {{apartmentAddress}}។ និង

**Party A:** {{landlordName}}, {{landlordNationality}} nationality, holding ID No. {{landlordIdNumber}}, is the legal owner of the premises {{apartmentName}}, {{apartmentAddress}}. And

**ភាគី(ខ)៖** {{tenantName}} សញ្ជាតិ {{tenantNationality}} កាន់អត្តសញ្ញាណប័ណ្ណ/លិខិតឆ្លងដែនលេខ {{tenantIdNumber}} គឺជាអ្នកជួល {{roomName}}។

**Party B:** {{tenantName}}, {{tenantNationality}} nationality, holding ID/Passport No. {{tenantIdNumber}}, is the lessee of {{roomName}}.

^ **ភាគីទាំងពីរបានព្រមព្រៀងគ្នាតាមមាត្រាដូចចែងខាងក្រោម៖**
^ **BOTH PARTIES AGREE WITH THE FOLLOWING ARTICLES:**

## ប្រការ {{nKm}}៖ រយៈពេលនៃការជួល
រយៈពេលនៃការជួលនឹងត្រូវធ្វើឡើងក្នុងកំឡុងពេល {{leaseMonthsKm}} ខែ ដោយគិតចាប់ផ្តើមពី{{startDateKm}} រហូតដល់{{endDateKm}} ក្នុងតម្លៃជួល {{rentalFeeKm}} ({{rentalFeeWordsKm}}) ក្នុងមួយខែ ដោយមិនរាប់បញ្ចូលនូវការចំណាយលើទឹក ភ្លើង របស់ភាគី(ខ) ក្នុងកំឡុងពេលនៃការជួលអគារនេះ។

### Article {{n}}: LEASE PERIOD
The lease will be for a period of {{leaseMonths}} months, commencing on {{startDateEn}} until {{endDateEn}}, for the rental price of {{rentalFee}} per month ({{rentalFeeWords}}), excluding utility bills consumed by Party B during the period of tenancy of the premises.

## ប្រការ {{nKm}}៖ ការបង់ប្រាក់
- ភាគី(ខ) ត្រូវបង់ប្រាក់ទៅភាគី(ក) នូវប្រាក់កក់ចំនួន {{depositMonthsKm}} ខែ ដែលស្មើនឹងទឹកប្រាក់ចំនួន {{depositKm}} ({{depositWordsKm}}) នៅពេលចុះហត្ថលេខាលើកិច្ចព្រមព្រៀងនេះ។ ប្រាក់កក់នេះនឹងត្រូវប្រគល់ទៅឲ្យភាគី(ខ)វិញ នៅថ្ងៃបញ្ចប់នៃកិច្ចព្រមព្រៀងនេះ។ នៅថ្ងៃបញ្ចប់នៃកិច្ចព្រមព្រៀងនេះ ភាគី(ក)អាចធ្វើការកាត់កងនូវប្រាក់កក់នេះ សម្រាប់ការខូចខាតនានាដែលបង្កឡើងដោយភាគី(ខ) ក្នុងកំឡុងពេលជួលផ្ទះនេះ បើសិនជាការខូចខាតនោះកើតមានលើសពីការខូចខាតជាធម្មតានៃសម្ភារៈដែលត្រូវសឹករេចរិលតាមពេលវេលានៃការប្រើប្រាស់ទូទៅ។
- ភាគី(ខ)នឹងបង់ប្រាក់ឈ្នួលទៅភាគី(ក)ចំនួន ១ ខែ ស្មើនឹង {{rentalFeeKm}} ({{rentalFeeWordsKm}}) នៅថ្ងៃចាប់ផ្តើមជួល គឺ{{startDateKm}}។
- ឈ្នួលផ្ទះនៅខែបន្តបន្ទាប់ នឹងត្រូវបង់ជាប្រាក់សុទ្ធ ឬក៏ផ្ទេរតាមធនាគារ នៅមុនឬក៏នៅថ្ងៃខួបប្រចាំខែនៃការចាប់ផ្តើមជួល រហូតដល់ពេលដែលកិច្ចព្រមព្រៀងនេះអស់សុពលភាព។

### Article {{n}}: PAYMENTS
- Party B will pay to Party A a deposit equivalent to {{depositMonths}} month(s) of rent, equaling a total of {{deposit}} ({{depositWords}}), on the signing of this agreement. This deposit will be refundable to Party B at lease end. Party A may deduct at lease end an amount applicable for repairs or damages caused by Party B during the tenancy that go beyond expected wear and tear.
- Party B will pay to Party A one month's rent in advance; this payment of {{rentalFee}} ({{rentalFeeWords}}) will be paid on the commencement of the lease, {{startDateEn}}.
- The subsequent rents will be paid in cash or by bank transfer on or before the monthly anniversary of the commencement of the lease until the lease agreement expires.

## ប្រការ {{nKm}}៖ ការពិនិត្យឡើងវិញនូវតម្លៃជួល
ការពិនិត្យឡើងវិញនូវតម្លៃជួលផ្ទះ មិនអាចធ្វើឡើងបានទេ។ តម្លៃនៃការជួលផ្ទះប្រចាំខែ នឹងត្រូវរក្សាឲ្យនៅថេរឥតប្រែប្រួល ក្នុងកំឡុងពេលនៃកិច្ចព្រមព្រៀងនេះ។

### Article {{n}}: RENTAL REVIEW
There will be no review of the rental price. The monthly rental price will be fixed for the duration of the lease agreement.

## ប្រការ {{nKm}}៖ ការបញ្ចប់កិច្ចព្រមព្រៀង
- កិច្ចព្រមព្រៀងនេះនឹងត្រូវបញ្ចប់ដោយស្វ័យប្រវត្តិ នៅ{{endDateKm}}។
- ប្រសិនបើភាគី(ខ) ធ្វើការបញ្ចប់កិច្ចព្រមព្រៀងនេះមុន{{endDateKm}} នោះប្រាក់ដែលខ្លួនបានកក់នឹងត្រូវបាត់បង់។
- ប្រសិនបើភាគី(ខ) មានការយឺតយ៉ាវក្នុងការបង់ប្រាក់ឈ្នួលផ្ទះប្រចាំខែ លើសពី ១០ ថ្ងៃនៃថ្ងៃធ្វើការ ឬក៏មិនយកចិត្តទុកដាក់ក្នុងការថែទាំទ្រព្យសម្បត្តិដែលបានជួល នោះភាគី(ក)អាចធ្វើការបញ្ចប់ការជួលនេះបាន ដោយគ្រាន់តែជូនដំណឹងជាលាយលក្ខណ៍អក្សរចំនួន ១០ ថ្ងៃមុន។ ក្នុងករណីនេះ ប្រាក់កក់នឹងត្រូវយកមកទូទាត់សម្រាប់ឈ្នួលផ្ទះដែលមិនទាន់បានបង់ ឬក៏/និង សម្រាប់ការខូចខាតនូវទ្រព្យសម្បត្តិនានា ដែលលើសពីការខូចខាតធម្មតា។
- ប្រសិនបើកិច្ចព្រមព្រៀងនេះត្រូវបានបញ្ចប់ ការត្រួតពិនិត្យទៅលើទ្រព្យសម្បត្តិដែលបានជួល ត្រូវធ្វើឡើងដោយភាគីទាំងពីរ មុននឹងការចាកចេញពីអគារជួល។

### Article {{n}}: TERMINATION
- The contract will automatically terminate on {{endDateEn}}.
- If Party B terminates the lease agreement prior to {{endDateEn}}, the deposit paid will be forfeited.
- If Party B is more than 10 working days late in paying the monthly rent, or Party B is significantly negligent in the care of the property, Party A can cancel this lease by providing 10 days' written notice. In this instance the deposit will be used to pay any outstanding rent and/or to rectify any damages beyond normal wear and tear.
- If this agreement is terminated, inspections of the property and equipment/furniture must be carried out jointly by both parties before vacating the premises.

## ប្រការ {{nKm}}៖ ការរក្សាទម្រង់នៃអគារ
ការផ្លាស់ប្តូរទម្រង់នៃបន្ទប់ជួល ឬក៏ការកែឆ្នៃការតុបតែងបន្ទប់អាចធ្វើទៅបាន លុះត្រាតែភាគី(ខ) ទទួលបានការយល់ព្រមពីភាគី(ក) ជាមុនសិន។ ភាគី(ខ)ជាអ្នកទទួលខុសត្រូវលើការចំណាយទាំងស្រុង ប្រសិនបើការផ្លាស់ប្តូរ ឬការធ្វើឲ្យថ្មីឡើងវិញនោះទទួលបានការអនុញ្ញាតពីភាគី(ក)។

### Article {{n}}: BUILDING STRUCTURE
Changing the structure of the rental room or any alteration to its decoration will be carried out by Party B only with the consent and approval of Party A. Party B will bear the cost should these changes/renovations be permitted.

## ប្រការ {{nKm}}៖ សិទ្ធិក្នុងការប្រើប្រាស់អគារជួល
- ភាគី(ខ)នឹងប្រើប្រាស់អគារជួលនេះ ជាលំនៅដ្ឋានក្នុងកំឡុងពេលនៃការជួលនេះ។ ភាគី(ខ) មិនត្រូវប្រើប្រាស់អគារនេះដើម្បីធ្វើសកម្មភាពល្មើសច្បាប់ណាមួយ ឬរៀបចំជាបក្សនយោបាយ ក៏ដូចជាសកម្មភាពផ្សេងៗទៀតដែលផ្ទុយទៅនឹងច្បាប់នៃព្រះរាជាណាចក្រកម្ពុជា។
- ប្រសិនបើភាគី(ខ)ប្រើប្រាស់អគារជួលនេះផ្ទុយនឹងគោលបំណងខាងលើ នោះកិច្ចព្រមព្រៀងនេះនឹងត្រូវបញ្ចប់ជាបន្ទាន់ ហើយសកម្មភាពស្របច្បាប់មួយនឹងត្រូវធ្វើឡើងឲ្យសក្តិសមនឹងទង្វើល្មើសនេះ។ ភាគី(ខ)នឹងទទួលខុសត្រូវចំពោះសកម្មភាពដែលខ្លួនបានប្រព្រឹត្តនៅក្នុងអគារជួលនេះ។
- នៅក្នុងកិច្ចព្រមព្រៀងនេះ ភាគី(ខ)គឺជាភាគីតែមួយគត់ដែលជាអ្នកជួលជាប់លាប់នៃផ្ទះនេះ។ ក្នុងកាលៈទេសៈដែលអ្នកណាម្នាក់នៃភាគី(ខ)ឈប់ស្នាក់នៅក្នុងផ្ទះជួលនេះ នោះការផ្លាស់ប្តូរអ្នកផ្សេងឲ្យមករស់នៅជំនួសមិនអាចធ្វើទៅបានទេ ប្រសិនបើគ្មានការយល់ព្រមជាមុនពីភាគី(ក)។

### Article {{n}}: THE RIGHT TO USE THE PREMISES
- Party B will use the premises as a residential apartment for the duration of the lease period. Party B shall not use the premises to conduct illegal business activities, political party organization or other activities that are against the law of the Kingdom of Cambodia.
- If Party B uses the premises against the above purposes, this lease agreement will be immediately terminated and appropriate legal action will be taken accordingly. Party B will be held responsible for all activities undertaken by Party B within the premises.
- Party B is the sole, permanent tenant of the rental house for the term of the contract. In the event that any of Party B no longer resides at the rental house, no replacement can be made without Party A's prior consent.

## ប្រការ {{nKm}}៖ ការផ្ទេរម្ចាស់កម្មសិទ្ធិ
ក្នុងកំឡុងពេលនៃការជួលនេះ ប្រសិនបើភាគី(ក)លក់នូវទ្រព្យសម្បត្តិរបស់ខ្លួន នោះម្ចាស់ថ្មីនៃទ្រព្យសម្បត្តិនេះ ត្រូវយល់ព្រមទទួលយកកិច្ចព្រមព្រៀងជួលផ្ទះរវាងភាគី(ក) និងភាគី(ខ) ទៅអនុវត្ត។ ភាគី(ក)ត្រូវណែនាំភាគី(ខ) ទៅកាន់ម្ចាស់ថ្មី ដែលជាអ្នកអនុវត្តតាមរាល់ប្រការដែលមានចែងក្នុងកិច្ចព្រមព្រៀងនេះរហូតចប់ចុងចប់ដើម។ ភាគី(ខ) មិនអាចជួល ឬក៏ផ្ទេរទ្រព្យសម្បត្តិនេះ ឲ្យទៅភាគីទីបី ដោយគ្មានការយល់ព្រមជាមុនពីភាគី(ក)បានឡើយ។

### Article {{n}}: TRANSFER OF OWNERSHIP
During the period of this lease, if Party A sells the property, the new owner of the property must agree to take over this lease agreement between Party A and Party B. Party A shall introduce Party B to the new owner, who must recognize all terms of this lease agreement until its termination. Party B cannot rent or otherwise transfer this property to a third party without the prior permission of Party A.

## ប្រការ {{nKm}}៖ គ្រឿងសង្ហារិម
- អគារជួលនេះមានបំពាក់សម្ភារៈ និងគ្រឿងសង្ហារិម៖ {{facilities}}។
- ភាគី(ខ)ត្រូវត្រួតពិនិត្យ និងថែទាំនូវទ្រព្យសម្បត្តិ ដែលជាសម្ភារៈ និងគ្រឿងសង្ហារិមដែលបានផ្តល់ឲ្យ។ រាល់ការខូចខាតដែលបង្កឡើងពីការធ្វេសប្រហែសរបស់ភាគី(ខ) នឹងក្លាយជាការទទួលខុសត្រូវរបស់ភាគី(ខ)។
- នៅពេលបញ្ចប់កិច្ចព្រមព្រៀងជួលផ្ទះនេះ ភាគី(ខ)នឹងប្រគល់ត្រឡប់វិញនូវសម្ភារៈ និងគ្រឿងសង្ហារិមដែលមាននៅក្នុងបញ្ជី ក្នុងស្ថានភាពល្អ លើកលែងតែការសឹករេចរិលតាមលក្ខណៈធម្មតា។
- ភាគី(ក)ត្រូវទទួលខុសត្រូវរាល់ការថែទាំ និងជួសជុលបណ្តាញអគ្គិសនី បណ្តាញទឹក និងសំណង់អគារទាំងមូល។

### Article {{n}}: FURNITURE
- The premises are furnished with the following equipment and furniture: {{facilities}}.
- Party B must take care of and maintain the property as well as all the equipment and furniture provided. Party B will bear full responsibility for any damage caused by Party B's negligence.
- At the termination of the lease agreement, Party B will return all equipment and furniture listed in the inventory in good condition, except for normal wear and tear.
- Party A shall be responsible for the maintenance and repair of the electrical system, plumbing system and physical structure of the building.

## ប្រការ {{nKm}}៖ ពន្ធដារ
ភាគី(ក)នឹងទទួលខុសត្រូវចំពោះការបង់ពន្ធដារដែលទាក់ទងនឹងអគារជួលនេះ។

### Article {{n}}: TAXES
Party A will be responsible for payment of the rental tax related to these premises.

## ប្រការ {{nKm}}៖ ការចេញចូលរបស់ម្ចាស់ផ្ទះ
ភាគី(ក)មានសិទ្ធិចេញចូលផ្ទះជួលក្នុងកំឡុងពេលនៃកិច្ចព្រមព្រៀងជួលផ្ទះ ដើម្បីត្រួតពិនិត្យផ្ទះ ដោយគ្រាន់តែជូនដំណឹងជាលាយលក្ខណ៍អក្សរយ៉ាងតិច ២៤ ម៉ោងមុន ទៅកាន់ភាគី(ខ)។ ការចេញចូលនេះត្រូវធ្វើឡើងជាមួយភាគី(ខ) លើកលែងតែក្នុងករណីដែលមានអគ្គិភ័យ ឬទឹកលិចផ្ទះ នោះភាគី(ក)អាចចេញចូលដោយមិនចាំបាច់មានការអនុញ្ញាតជាមុនពីភាគី(ខ)។

### Article {{n}}: LANDLORD ACCESS
Party A has the right to enter the house during the period of this lease agreement to inspect it by giving at least 24 hours' notice to Party B, and only together with Party B. In case of fire or flood in the house, Party A can enter the house without the prior permission of Party B.

## ប្រការ {{nKm}}៖ សេវាកម្ម
ភាគី(ក)នឹងផ្តល់ជូននូវបណ្តាញអគ្គិសនី និងបណ្តាញទឹក ទៅភាគី(ខ)។ ភាគី(ខ)យល់ព្រមចំណាយសម្រាប់ការគិតតម្លៃសេវាកម្មដូចខាងក្រោម៖
- តម្លៃទឹក៖ {{waterChargeKm}}
- តម្លៃអគ្គិសនី៖ {{electricityChargeKm}}
- ទូរទស្សន៍ខ្សែកាប៖ ឥតគិតថ្លៃ
- អ៊ីនធឺណិត៖ ឥតគិតថ្លៃ

នៅថ្ងៃចូលស្នាក់នៅ កុងទ័រទឹកមានលេខ {{waterMeterStartKm}} និងកុងទ័រអគ្គិសនីមានលេខ {{electricityMeterStartKm}}។

### Article {{n}}: UTILITY & SERVICE
Party A will provide electricity and water systems for Party B. Party B agrees to pay for all consumption charges as follows:
- Water: {{waterCharge}}
- Electricity: {{electricityCharge}}
- Cable TV: free of charge
- Internet: free of charge

On the move-in date, the water meter reads {{waterMeterStart}} and the electricity meter reads {{electricityMeterStart}}.

## ប្រការ {{nKm}}៖ លក្ខខណ្ឌបន្ថែម
### Article {{n}}: ADDITIONAL TERMS
{{notes}}

## ប្រការ {{nKm}}៖ ច្បាប់អនុវត្ត
ភាគីទាំងពីរត្រូវធ្វើតាមលក្ខខណ្ឌនៃប្រការទាំងអស់នៅក្នុងកិច្ចព្រមព្រៀងនេះ។ ប្រសិនបើភាគីណាមួយរំលោភកិច្ចព្រមព្រៀងនេះ ភាគីនោះត្រូវទទួលខុសត្រូវចំពោះមុខច្បាប់នៃព្រះរាជាណាចក្រកម្ពុជា។

កិច្ចព្រមព្រៀងជួលផ្ទះនេះត្រូវបានធ្វើឡើងជាពីរភាសា ដែលមានន័យ និងតម្លៃស្មើគ្នា។ ការបកស្រាយទាំងជាភាសាខ្មែរ និងភាសាអង់គ្លេសមានសុពលភាពស្មើគ្នានៅក្រោមច្បាប់នៃព្រះរាជាណាចក្រកម្ពុជា។ គូភាគីត្រូវចុះហត្ថលេខាលើកិច្ចព្រមព្រៀងនេះ និងរក្សាទុកនូវឯកសារច្បាប់ដើមឲ្យបានត្រឹមត្រូវ។

### Article {{n}}: APPLICABLE LAW
Both Parties must abide by the conditions of all articles of this agreement. If either party breaches the contract, that party shall be responsible before the law of the Kingdom of Cambodia.

This lease agreement is made in two languages with the same meaning and value. Both the Khmer and English versions are equally valid under the law of the Kingdom of Cambodia. The Parties shall sign and properly keep an original copy of this contract.
`;

// ---------------------------------------------------------------------------
// Placeholder values
// ---------------------------------------------------------------------------

/** A per-unit utility price: up to 4 decimals so e.g. $0.125/kWh isn't rounded away. */
function formatRate(amountUsd: number, settings: AppSettings): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: settings.currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: settings.currency === "KHR" ? 0 : 2,
    maximumFractionDigits: settings.currency === "KHR" ? 2 : 4,
  }).format(convertFromUsd(amountUsd, settings));
}

/** Khmer-style amount: Khmer numerals followed by the currency sign, e.g. "៣០០$" / "១,២០០,០០០៛". */
function formatKhmerMoney(amountUsd: number, settings: AppSettings, maxFractionDigits = 2): string {
  const digits = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: settings.currency === "KHR" ? 0 : maxFractionDigits,
  }).format(convertFromUsd(amountUsd, settings));
  return `${toKhmerDigits(digits)}${settings.currency === "KHR" ? "៛" : "$"}`;
}

type UtilityKind = "water" | "electricity";
const UTILITY_UNITS: Record<UtilityKind, { en: string; km: string }> = {
  water: { en: "m³", km: "ម៉ែត្រគូប" },
  electricity: { en: "kWh", km: "គីឡូវ៉ាត់ម៉ោង" },
};

/** Human-readable billing terms for one utility (English), used in the agreement's utilities article. */
function describeUtilityCharge(kind: UtilityKind, fixedFee: number | null, rate: number | null, settings: AppSettings): string {
  if (fixedFee !== null) return `${formatMoney(fixedFee, settings)} per month (fixed / pre-paid)`;
  if (rate !== null) return `${formatRate(rate, settings)} per ${UTILITY_UNITS[kind].en}, billed by meter usage`;
  return "Billed by meter usage at the rate in effect for the month";
}

/** Khmer counterpart of `describeUtilityCharge`. */
function describeUtilityChargeKm(kind: UtilityKind, fixedFee: number | null, rate: number | null, settings: AppSettings): string {
  if (fixedFee !== null) return `${formatKhmerMoney(fixedFee, settings)} ក្នុងមួយខែ (តម្លៃថេរ / បង់មុន)`;
  if (rate !== null) return `${formatKhmerMoney(rate, settings, 4)} ក្នុងមួយ${UTILITY_UNITS[kind].km} គិតតាមការប្រើប្រាស់ជាក់ស្តែង`;
  return "គិតតាមការប្រើប្រាស់ជាក់ស្តែង តាមតម្លៃដែលមានសុពលភាពក្នុងខែនោះ";
}

/** Builds the `{{placeholder}}` -> value map for one contract from everything entered on the form. */
export function buildContractTemplateContext(data: ContractPdfData): Record<string, string> {
  const { contract, settings } = data;
  const fixedFees = contractFixedUtilityFees(contract);
  const leaseMonths = String(leaseLengthInMonths(contract.startDate, contract.endDate));
  const depositMonths = contract.rentalFee > 0 ? formatPlainNumber(contract.deposit / contract.rentalFee) : "";
  return {
    workspaceName: data.workspaceName,
    preparedByName: data.preparedByName,
    landlordName: data.landlord.name || data.workspaceName,
    landlordNationality: data.landlord.nationality ?? "",
    landlordIdNumber: data.landlord.idNumber ?? "",
    tenantName: contract.tenantName,
    tenantNationality: contract.tenantNationality ?? "",
    tenantPhone: contract.tenantPhone ?? "",
    tenantEmail: contract.tenantEmail ?? "",
    tenantIdNumber: contract.tenantIdNumber ?? "",
    occupants: String(contract.occupants),
    apartmentName: data.apartment.name,
    apartmentAddress: data.apartment.address ?? "",
    roomName: data.room.name,
    roomType: data.room.type,
    roomFloor: data.room.floor ?? "",
    roomSize: data.room.size ? `${data.room.size} m²` : "",
    facilities: data.facilityNames.join(", "),
    startDate: formatDate(contract.startDate, data.locale),
    endDate: formatDate(contract.endDate, data.locale),
    startDateEn: formatEnglishDate(contract.startDate),
    endDateEn: formatEnglishDate(contract.endDate),
    startDateKm: formatKhmerDate(contract.startDate),
    endDateKm: formatKhmerDate(contract.endDate),
    leaseMonths,
    leaseMonthsKm: toKhmerDigits(leaseMonths),
    rentalFee: formatMoney(contract.rentalFee, settings),
    rentalFeeKm: formatKhmerMoney(contract.rentalFee, settings),
    rentalFeeWords: moneyInEnglishWords(contract.rentalFee, settings),
    rentalFeeWordsKm: moneyInKhmerWords(contract.rentalFee, settings),
    deposit: formatMoney(contract.deposit, settings),
    depositKm: formatKhmerMoney(contract.deposit, settings),
    depositWords: moneyInEnglishWords(contract.deposit, settings),
    depositWordsKm: moneyInKhmerWords(contract.deposit, settings),
    depositMonths,
    depositMonthsKm: toKhmerDigits(depositMonths),
    waterRate: data.utilityRates.water !== null ? formatRate(data.utilityRates.water, settings) : "",
    electricityRate: data.utilityRates.electricity !== null ? formatRate(data.utilityRates.electricity, settings) : "",
    waterCharge: describeUtilityCharge("water", fixedFees.water, data.utilityRates.water, settings),
    electricityCharge: describeUtilityCharge("electricity", fixedFees.electricity, data.utilityRates.electricity, settings),
    waterChargeKm: describeUtilityChargeKm("water", fixedFees.water, data.utilityRates.water, settings),
    electricityChargeKm: describeUtilityChargeKm("electricity", fixedFees.electricity, data.utilityRates.electricity, settings),
    waterMeterStart: `${contract.waterMeterStart} units`,
    electricityMeterStart: `${contract.electricityMeterStart} units`,
    waterMeterStartKm: toKhmerDigits(formatPlainNumber(contract.waterMeterStart)),
    electricityMeterStartKm: toKhmerDigits(formatPlainNumber(contract.electricityMeterStart)),
    notes: contract.notes ?? "",
    contractId: contract.id ?? "Draft (not yet started)",
    generatedDate: formatDate(data.generatedAt, data.locale),
  };
}

// ---------------------------------------------------------------------------
// Template parsing
// ---------------------------------------------------------------------------

type TemplateNode =
  | { type: "title" | "center" | "subheading" | "paragraph" | "bullet"; text: string }
  | { type: "field"; label: string; value: string };

type TemplateDirectives = {
  subtitle: boolean;
  landlordSignature: string[];
  tenantSignature: string[];
};

type ParsedTemplate = {
  directives: TemplateDirectives;
  headerLines: string[];
  sections: { heading: string; lines: string[] }[];
};

const FIELD_LINE_RE = /^([A-Za-z][A-Za-z0-9 ()/&'".-]{0,48}):\s+(.+)$/;
const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
const SECTION_NUMBER_RE = /\{\{\s*(n|nKm)\s*\}\}/;
const DIRECTIVE_RE = /^@(subtitle|landlord-signature|tenant-signature)\s*:\s*(.*)$/i;
/** Printed in place of a placeholder that has no value, as a blank to fill in by hand. */
const FILL_IN_BLANK = "................";

/** Plain substitution — empty placeholders become empty strings. */
function substitutePlaceholders(text: string, context: Record<string, string>): string {
  return text.replace(PLACEHOLDER_RE, (_match, key: string) => context[key] ?? "");
}

/**
 * Substitution for flowing text: an empty placeholder surrounded by other text
 * prints a dotted blank, while a line made only of empty placeholders resolves
 * to "" so the caller can drop it.
 */
function fillPlaceholders(text: string, context: Record<string, string>): string {
  const hasLiteralText = text.replace(PLACEHOLDER_RE, "").replace(/\*\*/g, "").trim() !== "";
  return text.replace(PLACEHOLDER_RE, (_match, key: string) => context[key] || (hasLiteralText ? FILL_IN_BLANK : ""));
}

/** Parses the markup documented above `DEFAULT_CONTRACT_TEMPLATE`. */
function parseContractTemplate(raw: string): ParsedTemplate {
  const directives: TemplateDirectives = { subtitle: true, landlordSignature: [], tenantSignature: [] };
  const lines: string[] = [];
  for (const line of raw.replace(/\r\n/g, "\n").split("\n")) {
    const directive = line.trim().match(DIRECTIVE_RE);
    if (!directive) {
      lines.push(line);
      continue;
    }
    const value = directive[2].trim();
    switch (directive[1].toLowerCase()) {
      case "subtitle":
        directives.subtitle = !/^(off|no|false|hide|hidden|none)$/i.test(value);
        break;
      case "landlord-signature":
        if (value) directives.landlordSignature.push(value);
        break;
      case "tenant-signature":
        if (value) directives.tenantSignature.push(value);
        break;
    }
  }

  let i = 0;
  const headerLines: string[] = [];
  while (i < lines.length && !lines[i].trim().startsWith("## ")) {
    headerLines.push(lines[i]);
    i++;
  }

  const sections: { heading: string; lines: string[] }[] = [];
  while (i < lines.length) {
    const heading = lines[i].trim().slice(3).trim();
    i++;
    const bodyLines: string[] = [];
    while (i < lines.length && !lines[i].trim().startsWith("## ")) {
      bodyLines.push(lines[i]);
      i++;
    }
    sections.push({ heading, lines: bodyLines });
  }

  return { directives, headerLines, sections };
}

/**
 * Turns a block of raw template lines into renderable nodes. Consecutive plain
 * lines join into one paragraph (or continue the bullet above them) until a
 * blank line. A block that resolves to no content nodes (e.g. an Additional
 * Terms section when no notes were entered) lets the caller omit it entirely.
 */
function renderLinesToNodes(rawLines: string[], context: Record<string, string>): TemplateNode[] {
  const nodes: TemplateNode[] = [];
  let block: { type: "paragraph" | "bullet"; parts: string[] } | null = null;

  const flush = () => {
    if (block) {
      const text = block.parts.join(" ").trim();
      if (text) nodes.push({ type: block.type, text });
      block = null;
    }
  };
  const pushLine = (type: "title" | "center" | "subheading", raw: string) => {
    flush();
    const text = fillPlaceholders(raw, context).trim();
    if (text) nodes.push({ type, text });
  };

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (trimmed === "") {
      flush();
      continue;
    }
    if (trimmed.startsWith("### ")) {
      pushLine("subheading", trimmed.slice(4));
      continue;
    }
    if (trimmed.startsWith("# ")) {
      pushLine("title", trimmed.slice(2));
      continue;
    }
    if (trimmed.startsWith("^ ")) {
      pushLine("center", trimmed.slice(2));
      continue;
    }
    if (trimmed.startsWith("- ")) {
      flush();
      block = { type: "bullet", parts: [fillPlaceholders(trimmed.slice(2), context)] };
      continue;
    }

    const fieldMatch = trimmed.match(FIELD_LINE_RE);
    if (fieldMatch) {
      flush();
      const value = substitutePlaceholders(fieldMatch[2], context).trim();
      if (value) nodes.push({ type: "field", label: fieldMatch[1], value });
      continue;
    }

    const filled = fillPlaceholders(trimmed, context);
    if (filled.trim() === "") continue;
    if (block) block.parts.push(filled);
    else block = { type: "paragraph", parts: [filled] };
  }
  flush();

  return nodes;
}

// ---------------------------------------------------------------------------
// PDF drawing
// ---------------------------------------------------------------------------

function drawNode(cursor: Cursor, node: TemplateNode) {
  switch (node.type) {
    case "title":
      drawRichText(cursor, cursor.t(node.text), { size: 16, bold: true, center: true, gapAfter: 2 });
      break;
    case "center":
      drawRichText(cursor, cursor.t(node.text), { size: 11, center: true, gapAfter: 2 });
      break;
    case "subheading":
      ensureSpace(cursor, 40);
      cursor.y -= 4;
      drawRichText(cursor, cursor.t(node.text), { size: 12, bold: true, gapAfter: 5 });
      break;
    case "bullet":
      drawRichText(cursor, cursor.t(node.text), { indent: 22, bullet: "•", gapAfter: 5 });
      break;
    case "paragraph":
      drawRichText(cursor, cursor.t(node.text), { gapAfter: 8 });
      break;
    case "field": {
      const label = cursor.t(node.label);
      // drawField picks one font per string; route mixed-script fields through the rich renderer.
      if (containsKhmer(label) || containsKhmer(node.value)) drawRichText(cursor, `**${label}:** ${node.value}`, { size: 10 });
      else drawField(cursor, label, node.value);
      break;
    }
  }
}

/** Draws one signature column at `x` from the current `y`; returns how far down it reached. */
function drawSignatureColumn(cursor: Cursor, x: number, width: number, captions: string[], printedName: string): number {
  const top = cursor.y;
  const indent = x - MARGIN;
  for (const caption of captions) {
    drawRichText(cursor, caption, { size: 9.5, bold: true, color: MUTED_COLOR, indent, width, gapAfter: 0 });
  }
  cursor.y -= 30;
  cursor.page.drawLine({
    start: { x, y: cursor.y },
    end: { x: x + width, y: cursor.y },
    thickness: 0.75,
    color: MUTED_COLOR,
  });
  cursor.y -= 12;
  drawRichText(cursor, cursor.t("Signature"), { size: 8.5, color: MUTED_COLOR, indent, width, gapAfter: 2 });
  drawRichText(cursor, cursor.t("Printed name: {name}", { name: printedName }), { size: 9.5, indent, width, gapAfter: 2 });
  drawRichText(cursor, cursor.t("Date: _______________________"), { size: 9.5, indent, width, gapAfter: 0 });
  const bottom = cursor.y;
  cursor.y = top;
  return bottom;
}

function drawSignatureBlocks(cursor: Cursor, landlordCaptions: string[], landlordName: string, tenantCaptions: string[], tenantName: string) {
  const captionLines = Math.max(landlordCaptions.length, tenantCaptions.length);
  ensureSpace(cursor, 86 + captionLines * 16);
  const columnWidth = (CONTENT_WIDTH - 24) / 2;
  const leftBottom = drawSignatureColumn(cursor, MARGIN, columnWidth, landlordCaptions, landlordName);
  const rightBottom = drawSignatureColumn(cursor, MARGIN + columnWidth + 24, columnWidth, tenantCaptions, tenantName);
  cursor.y = Math.min(leftBottom, rightBottom) - 8;
}

/**
 * Builds a print-ready rental agreement PDF from everything captured on the
 * "Start contract" form — tenant details, room/apartment info, rent/deposit,
 * lease term and facilities — rendered through the workspace's contract
 * template (or `DEFAULT_CONTRACT_TEMPLATE` if none/blank is given), ending in
 * signature blocks for the landlord and the tenant.
 * Returned as raw bytes ready to write to disk or stream to the browser.
 */
export async function generateContractAgreementPdf(data: ContractPdfData, templateContent?: string | null): Promise<Uint8Array> {
  const source = templateContent?.trim() ? templateContent : DEFAULT_CONTRACT_TEMPLATE;
  const context = buildContractTemplateContext(data);
  const parsed = parseContractTemplate(source);
  const landlordPrintedName = data.landlord.name || data.preparedByName;

  // Embed the Khmer face only when something printed actually contains Khmer script.
  const referencedValues = Array.from(source.matchAll(PLACEHOLDER_RE), (match) => context[match[1]] ?? "");
  const needsKhmer = [source, data.workspaceName, landlordPrintedName, data.contract.tenantName, ...referencedValues].some(
    containsKhmer
  );
  const cursor = await createPdfCursor(data.locale, data.translations, { embedKhmer: needsKhmer });

  if (data.isPreview) {
    drawRichText(cursor, cursor.t("PREVIEW — this contract has not been started yet"), {
      size: 9.5,
      bold: true,
      center: true,
      color: PREVIEW_COLOR,
      gapAfter: 8,
    });
  }

  const drawSubtitle = () => {
    if (!parsed.directives.subtitle) return;
    cursor.y -= 2;
    drawRichText(cursor, data.workspaceName, { size: 11, center: true, color: MUTED_COLOR, gapAfter: 2 });
    drawRichText(cursor, cursor.t("Prepared on {date}", { date: formatDate(data.generatedAt, data.locale) }), {
      size: 9,
      center: true,
      color: MUTED_COLOR,
    });
  };

  const headerNodes = renderLinesToNodes(parsed.headerLines, context);
  const firstTitle = headerNodes.findIndex((node) => node.type === "title");
  if (firstTitle === -1) {
    drawRichText(cursor, cursor.t("RESIDENTIAL RENTAL AGREEMENT"), { size: 18, bold: true, center: true, gapAfter: 4 });
    drawSubtitle();
    cursor.y -= 12;
  }
  let lastTitle = firstTitle;
  while (lastTitle !== -1 && headerNodes[lastTitle + 1]?.type === "title") lastTitle++;

  headerNodes.forEach((node, index) => {
    // Separate a title block from lines above it (e.g. the "Kingdom of Cambodia" header).
    if (node.type === "title" && index > 0 && headerNodes[index - 1].type !== "title") cursor.y -= 10;
    drawNode(cursor, node);
    if (index === lastTitle) {
      drawSubtitle();
      cursor.y -= 12;
    }
  });

  let sectionNumber = 0;
  for (const section of parsed.sections) {
    const n = String(sectionNumber + 1);
    const sectionContext = { ...context, n, nKm: toKhmerDigits(n) };
    const nodes = renderLinesToNodes(section.lines, sectionContext);
    if (!nodes.some((node) => node.type !== "subheading")) continue; // e.g. Additional Terms with no notes
    sectionNumber++;

    const heading = fillPlaceholders(section.heading, sectionContext).trim();
    const numberedHeading = SECTION_NUMBER_RE.test(section.heading) ? cursor.t(heading) : `${n}. ${cursor.t(heading)}`;
    ensureSpace(cursor, 44);
    cursor.y -= 8;
    drawRichText(cursor, numberedHeading, { size: 12, bold: true, gapAfter: 5 });
    for (const node of nodes) drawNode(cursor, node);
  }
  cursor.y -= 16;

  const landlordCaptions = parsed.directives.landlordSignature.length
    ? parsed.directives.landlordSignature.map((line) => substitutePlaceholders(line, context))
    : [cursor.t("LANDLORD / PROPERTY MANAGER")];
  const tenantCaptions = parsed.directives.tenantSignature.length
    ? parsed.directives.tenantSignature.map((line) => substitutePlaceholders(line, context))
    : [cursor.t("TENANT")];
  drawSignatureBlocks(cursor, landlordCaptions, landlordPrintedName, tenantCaptions, data.contract.tenantName);

  const footerLabel = data.isPreview ? cursor.t("Draft preview") : cursor.t("Contract {id}", { id: data.contract.id ?? "" });
  drawFooters(cursor, `${footerLabel} · ${cursor.t("Generated {date}", { date: formatDate(data.generatedAt, data.locale) })}`);

  return cursor.doc.save();
}
