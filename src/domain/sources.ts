export interface CredibleSource {
  id: string;
  organization: string;
  title: string;
  factSummary: string;
  url: string;
  category: "digital-safety" | "consumer-services" | "forms-schemes" | "learning-science";
}

/**
 * Verified public references documented in the project brief.
 * Strictly factual framing — no fabricated metrics or unsupported extrapolation.
 */
export const CREDIBLE_SOURCES: Record<string, CredibleSource> = {
  "pib-cyber-fraud": {
    id: "pib-cyber-fraud",
    organization: "Press Information Bureau (PIB), Govt. of India",
    title: "Financial Cyber-Fraud Complaints (2021–2025)",
    factSummary:
      "Over 65.89 lakh financial cyber-fraud complaints with ₹55,050+ crore in reported amounts were logged across 2021–2025 (reported figures, not audited net losses).",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2287039&lang=1&reg=48",
    category: "digital-safety",
  },
  "pib-consumer-grievances": {
    id: "pib-consumer-grievances",
    organization: "Press Information Bureau (PIB), Govt. of India",
    title: "Monthly Consumer Grievances (Dec 24, 2026)",
    factSummary:
      "Reported ~2.18 lakh monthly consumer grievances in 2026 compared to 1.12 lakh in 2024, highlighting everyday friction in online orders, fees, and service fulfillment.",
    url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2354786&lang=2&reg=48",
    category: "consumer-services",
  },
  "cert-in-compass": {
    id: "cert-in-compass",
    organization: "CERT-In (Indian Computer Emergency Response Team)",
    title: "Digital Safety Compass",
    factSummary:
      "Documents impersonation, fake KYC, and recruitment fraud patterns and advises verifying offers via official channels rather than acting on urgent links or requests.",
    url: "https://www.cert-in.org.in/PDF/CSH_Booklet25.pdf",
    category: "digital-safety",
  },
  "nta-correction-window": {
    id: "nta-correction-window",
    organization: "National Testing Agency (NTA)",
    title: "Application Correction Window Guidance",
    factSummary:
      "Official exam and public portals require dedicated correction windows because small mismatches in name, dates, or uploaded document details commonly cause form issues.",
    url: "https://examination.nta.gov.in/help/",
    category: "forms-schemes",
  },
  "unicef-india-safety": {
    id: "unicef-india-safety",
    organization: "UNICEF India",
    title: "Stay Safe Online Guidance",
    factSummary:
      "Provides age-appropriate online safety habits: verifying unknown contacts, protecting personal details, and escalating suspicious messages to trusted adults or official helplines.",
    url: "https://www.unicef.org/india/stay-safe-online",
    category: "digital-safety",
  },
  "csbc-up-field-study": {
    id: "csbc-up-field-study",
    organization: "CSBC (Ashoka University) Field Study, 2025",
    title: "Pause and Practice: Rural Uttar Pradesh Study (N=444)",
    factSummary:
      "In a 2025 preprint with 444 rural UP participants, embedded hands-on practice improved immediate task accuracy from 64% to 82% vs video-only instruction (context supporting practice-first design, not a claim about LifeLab).",
    url: "https://csbc.org.in/upload/Pause-and-Practice-A-Field-Experiment.pdf",
    category: "learning-science",
  },
};

export function getSourcesByIds(ids: readonly string[]): CredibleSource[] {
  return ids
    .map((id) => CREDIBLE_SOURCES[id])
    .filter((s): s is CredibleSource => Boolean(s));
}
