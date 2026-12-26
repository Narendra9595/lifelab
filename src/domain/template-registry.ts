import { TemplateId } from "./scenario-schema";

export interface TemplateMetadata {
  id: TemplateId;
  name: string;
  status: "ready";
  category: string;
  tagline: string;
  description: string;
  exampleGoals: string[];
  keywords: string[];
}

export const TEMPLATE_REGISTRY: readonly TemplateMetadata[] = [
  {
    id: "banking-transfer-v1",
    name: "Digital banking",
    status: "ready",
    category: "Digital banking",
    tagline: "Simulated balances, payee verification, payment flows and transfer confirmation.",
    description:
      "Practice checking lookalike handles, catching extra-zero amount typos, paying verified utility billers, and reviewing post-transfer balances.",
    exampleGoals: [
      "Send ₹450 to a neighbourhood merchant without picking a lookalike handle",
      "Pay my electricity bill and check my remaining balance",
    ],
    keywords: [
      "bank",
      "banking",
      "transfer",
      "upi",
      "pay",
      "payment",
      "balance",
      "account",
      "bill",
      "electricity",
      "beneficiary",
      "payee",
      "money",
      "send money",
      "transaction",
      "neft",
      "imps",
      "बैंक",
      "भुगतान",
      "బ్యాంక్",
      "வங்கி",
    ],
  },
  {
    id: "messaging-safety-v1",
    name: "Messaging",
    status: "ready",
    category: "Messaging",
    tagline: "Conversations, contacts, attachments and safe message interactions.",
    description:
      "Practice handling realistic incoming chats, inspecting unsaved contacts and attachments, calling trusted family, and blocking fraudulent requests.",
    exampleGoals: [
      "Handle an urgent fake KYC suspension message safely",
      "Verify a work-from-home job message asking for a deposit",
    ],
    keywords: [
      "scam",
      "fraud",
      "kyc",
      "fake",
      "otp",
      "lottery",
      "reward",
      "job offer",
      "part-time",
      "recruiter",
      "video call",
      "call",
      "message",
      "messaging",
      "whatsapp",
      "chat",
      "link",
      "phishing",
      "freeze",
      "block",
      "cyber",
      "safety",
      "sms",
      "धोखाधड़ी",
      "మోసం",
      "மோசடி",
    ],
  },
  {
    id: "appointment-booking-v1",
    name: "Government services",
    status: "ready",
    category: "Government services",
    tagline: "Multi-step forms, document uploads, slot selection and application review.",
    description:
      "Practice completing scheme, scholarship, exam, or clinic applications accurately across multi-step workflows before submitting.",
    exampleGoals: [
      "Apply for a skill grant scheme without spelling or document mistakes",
      "Book a clinic follow-up appointment without slot conflicts",
    ],
    keywords: [
      "scheme",
      "government",
      "govt",
      "scholarship",
      "grant",
      "yojana",
      "pension",
      "ration",
      "exam",
      "nta",
      "form",
      "application",
      "apply",
      "document",
      "certificate",
      "upload",
      "appointment",
      "book",
      "booking",
      "doctor",
      "clinic",
      "hospital",
      "slot",
      "schedule",
      "train",
      "ticket",
      "irctc",
      "railway",
      "sleeper",
      "passenger",
      "योजना",
      "फॉर्म",
      "దరఖాస్తు",
      "விண்ணப்பம்",
    ],
  },
  {
    id: "commerce-order-v1",
    name: "Food ordering",
    status: "ready",
    category: "Food ordering",
    tagline: "Product catalogue, cart, delivery address and itemized checkout.",
    description:
      "Practice browsing a catalogue, fixing cart quantities, checking hidden delivery & packaging fees, and reviewing checkout totals.",
    exampleGoals: [
      "Order dinner (1 dosa + 1 idli) within ₹110 and check fees",
      "Fix extra milk packets in a grocery cart before checkout",
    ],
    keywords: [
      "food",
      "dinner",
      "lunch",
      "breakfast",
      "dosa",
      "idli",
      "biryani",
      "grocery",
      "groceries",
      "milk",
      "vegetable",
      "fruit",
      "order",
      "ordering",
      "cart",
      "checkout",
      "shop",
      "shopping",
      "buy",
      "medicine",
      "pharmacy",
      "delivery",
      "budget",
      "khana",
      "खाना",
      "किराना",
      "భోజనం",
      "ஆர்டர்",
    ],
  },
];

export interface RouteIntentResult {
  matchedTemplate: TemplateMetadata | null;
  isImplemented: boolean;
  reason: string;
}

export function routeGoalDeterministically(goalText: string): RouteIntentResult {
  const normalized = goalText.trim().toLowerCase();
  if (!normalized) {
    return {
      matchedTemplate: TEMPLATE_REGISTRY[0],
      isImplemented: true,
      reason: "Defaulted to Digital banking.",
    };
  }

  let best: { tpl: TemplateMetadata; score: number } | null = null;
  for (const tpl of TEMPLATE_REGISTRY) {
    const score = tpl.keywords.reduce(
      (acc, kw) => (normalized.includes(kw) ? acc + (kw.includes(" ") ? 2 : 1) : acc),
      0
    );
    if (score > 0 && (!best || score > best.score)) {
      best = { tpl, score };
    }
  }

  if (best) {
    return {
      matchedTemplate: best.tpl,
      isImplemented: true,
      reason: `Matched verified simulator "${best.tpl.name}".`,
    };
  }

  return {
    matchedTemplate: null,
    isImplemented: false,
    reason:
      "This request is outside LifeLab's four interactive simulators (Food ordering, Messaging, Government services, and Digital banking). Pick one of the supported areas to practice.",
  };
}
