export const SUPPORTED_LOCALES = [
  "en-IN",
  "hi-IN",
  "te-IN",
  "ta-IN",
  "kn-IN",
  "bn-IN",
  "mr-IN",
  "gu-IN",
  "ml-IN",
  "pa-IN",
  "od-IN",
] as const;

export type LocaleCode = (typeof SUPPORTED_LOCALES)[number];

export interface LocaleInfo {
  code: LocaleCode;
  englishName: string;
  nativeName: string;
  /** Bulbul v4-flash persona voice verified naming convention */
  bulbulV4Speaker: string;
  /** Bulbul v3 fallback speaker name */
  bulbulV3Speaker: string;
  supports105b: boolean;
  supportsSaaras: boolean;
  supportsBulbulV4: boolean;
  supportsMayura: boolean;
}

export const LOCALE_CATALOG: Record<LocaleCode, LocaleInfo> = {
  "en-IN": {
    code: "en-IN",
    englishName: "English (India)",
    nativeName: "English",
    bulbulV4Speaker: "simran_en_customer",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "hi-IN": {
    code: "hi-IN",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "te-IN": {
    code: "te-IN",
    englishName: "Telugu",
    nativeName: "తెలుగు",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "ta-IN": {
    code: "ta-IN",
    englishName: "Tamil",
    nativeName: "தமிழ்",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "kn-IN": {
    code: "kn-IN",
    englishName: "Kannada",
    nativeName: "ಕನ್ನಡ",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "bn-IN": {
    code: "bn-IN",
    englishName: "Bengali",
    nativeName: "বাংলা",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "mr-IN": {
    code: "mr-IN",
    englishName: "Marathi",
    nativeName: "मराठी",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "gu-IN": {
    code: "gu-IN",
    englishName: "Gujarati",
    nativeName: "ગુજરાતી",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "ml-IN": {
    code: "ml-IN",
    englishName: "Malayalam",
    nativeName: "മലയാളം",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "pa-IN": {
    code: "pa-IN",
    englishName: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
  "od-IN": {
    code: "od-IN",
    englishName: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    bulbulV4Speaker: "shubh_enhi_ads",
    bulbulV3Speaker: "anushka",
    supports105b: true,
    supportsSaaras: true,
    supportsBulbulV4: true,
    supportsMayura: true,
  },
};

export interface UiCopy {
  tagline: string;
  askPlaceholder: string;
  startPractice: string;
  speakGoal: string;
  stopRecording: string;
  simBanner: string;
  reviewBill: string;
  placeSimOrder: string;
  askHint: string;
  playVoice: string;
  rewindFix: string;
  tryVariant: string;
  retryFresh: string;
  deliveryAddress: string;
  paymentMethod: string;
  yourTask: string;
  billSummary: string;
  backHome: string;
}

const EN_COPY: UiCopy = {
  tagline: "Learn from mistakes before they happen in real life.",
  askPlaceholder: "e.g. Teach me to order dinner safely under ₹120",
  startPractice: "Create practice",
  speakGoal: "Speak goal",
  stopRecording: "Stop recording",
  simBanner: "SIMULATION — NO REAL TRANSACTION",
  reviewBill: "Inspect full bill",
  placeSimOrder: "Place simulated order",
  askHint: "Get coach hint",
  playVoice: "Listen to coach",
  rewindFix: "Rewind to mistake & fix",
  tryVariant: "Try a fresh variant",
  retryFresh: "Start fresh attempt",
  deliveryAddress: "Choose delivery address",
  paymentMethod: "Choose simulated payment option",
  yourTask: "Your goal",
  billSummary: "Itemized bill",
  backHome: "All lessons",
};

const LOCALIZED_UI: Partial<Record<LocaleCode, Partial<UiCopy>>> = {
  "hi-IN": {
    tagline: "असली जीवन में होने से पहले गलतियों से सीखें।",
    askPlaceholder: "उदा. मुझे ₹120 के अंदर खाना ऑर्डर करना सिखाएँ",
    startPractice: "अभ्यास शुरू करें",
    speakGoal: "बोलकर बताएँ",
    stopRecording: "रिकॉर्डिंग रोकें",
    simBanner: "केवल अभ्यास — कोई असली भुगतान नहीं",
    reviewBill: "पूरा बिल जाँचें",
    placeSimOrder: "अभ्यास ऑर्डर करें",
    askHint: "कोच से मदद लें",
    playVoice: "कोच की आवाज़ सुनें",
    rewindFix: "गलती पर वापस जाएँ",
    tryVariant: "नया अभ्यास करें",
    retryFresh: "फिर से शुरू करें",
    deliveryAddress: "डिलीवरी पता चुनें",
    paymentMethod: "अभ्यास भुगतान विकल्प चुनें",
    yourTask: "आपका लक्ष्य",
    billSummary: "पूरा बिल विवरण",
    backHome: "सभी पाठ",
  },
  "te-IN": {
    tagline: "నిజ జీవితంలో జరిగే ముందు తప్పుల నుండి నేర్చుకోండి.",
    askPlaceholder: "ఉదా. ₹120 లోపు భోజనం ఆర్డర్ చేయడం నేర్పండి",
    startPractice: "అభ్యాసం ప్రారంభించండి",
    speakGoal: "మాట్లాడి చెప్పండి",
    stopRecording: "రికార్డింగ్ ఆపండి",
    simBanner: "అభ్యాసం మాత్రమే — నిజమైన చెల్లింపు లేదు",
    reviewBill: "పూర్తి బిల్లు చూడండి",
    placeSimOrder: "అభ్యాస ఆర్డర్ చేయండి",
    askHint: "కోచ్ సహాయం పొందండి",
    playVoice: "కోచ్ మాట వినండి",
    rewindFix: "తప్పు దగ్గరకు వెళ్లి సరిదిద్దండి",
    tryVariant: "కొత్త వేరియంట్ ప్రయత్నించండి",
    retryFresh: "మళ్ళీ ప్రారంభించండి",
    deliveryAddress: "డెలివరీ చిరునామా ఎంచుకోండి",
    paymentMethod: "అభ్యాస చెల్లింపు ఎంపిక",
    yourTask: "మీ లక్ష్యం",
    billSummary: "బిల్లు వివరాలు",
    backHome: "అన్ని పాఠాలు",
  },
  "ta-IN": {
    tagline: "நிஜ வாழ்க்கையில் நடக்கும் முன் தவறுகளிலிருந்து கற்றுக்கொள்ளுங்கள்.",
    askPlaceholder: "எ.கா. ₹120-க்குள் உணவு ஆர்டர் செய்ய கற்றுக்கொடுங்கள்",
    startPractice: "பயிற்சியைத் தொடங்கு",
    speakGoal: "பேசிச் சொல்லுங்கள்",
    stopRecording: "பதிவை நிறுத்து",
    simBanner: "பயிற்சி மட்டும் — உண்மையான பணப்பரிமாற்றம் இல்லை",
    reviewBill: "முழு பில்லைப் பார்",
    placeSimOrder: "பயிற்சி ஆர்டர் செய்",
    askHint: "பயிற்சியாளர் உதவி",
    playVoice: "பயிற்சியாளர் குரல் கேள்",
    rewindFix: "தவறான இடத்திற்குத் திரும்பு",
    tryVariant: "புதிய பயிற்சி முயற்சி",
    retryFresh: "புதிதாகத் தொடங்கு",
    deliveryAddress: "டெலிவரி முகவரியைத் தேர்ந்தெடு",
    paymentMethod: "பயிற்சி கட்டண முறை",
    yourTask: "உங்கள் இலக்கு",
    billSummary: "பில் விவரம்",
    backHome: "அனைத்து பாடங்கள்",
  },
  "kn-IN": {
    tagline: "ನಿಜ ಜೀವನದಲ್ಲಿ ಆಗುವ ಮುನ್ನ ತಪ್ಪುಗಳಿಂದ ಕಲಿಯಿರಿ.",
    startPractice: "ಅಭ್ಯಾಸ ಪ್ರಾರಂಭಿಸಿ",
    speakGoal: "ಮಾತನಾಡಿ ಹೇಳಿ",
    simBanner: "ಅಭ್ಯಾಸ ಮಾತ್ರ — ಯಾವುದೇ ನಿಜವಾದ ಪಾವತಿ ಇಲ್ಲ",
    reviewBill: "ಪೂರ್ಣ ಬಿಲ್ ಪರಿಶೀಲಿಸಿ",
    placeSimOrder: "ಅಭ್ಯಾಸ ಆರ್ಡರ್ ಮಾಡಿ",
    askHint: "ಕೋಚ್ ಸಹಾಯ ಪಡೆಯಿರಿ",
    playVoice: "ಕೋಚ್ ಧ್ವನಿ ಕೇಳಿ",
    rewindFix: "ತಪ್ಪಿನ ಹಂತಕ್ಕೆ ಹಿಂತಿರುಗಿ",
    tryVariant: "ಹೊಸ ಅಭ್ಯಾಸ ಪ್ರಯತ್ನಿಸಿ",
    yourTask: "ನಿಮ್ಮ ಗುರಿ",
    backHome: "ಎಲ್ಲಾ ಪಾಠಗಳು",
  },
  "bn-IN": {
    tagline: "বাস্তব জীবনে ঘটার আগেই ভুল থেকে শিখুন।",
    startPractice: "অনুশীলন শুরু করুন",
    speakGoal: "বলে জানান",
    simBanner: "শুধুমাত্র অনুশীলন — কোনো আসল লেনদেন নয়",
    reviewBill: "সম্পূর্ণ বিল দেখুন",
    placeSimOrder: "অনুশীলন অর্ডার দিন",
    askHint: "কোচের সাহায্য নিন",
    playVoice: "কোচের কথা শুনুন",
    rewindFix: "ভুলের ধাপে ফিরে যান",
    tryVariant: "নতুন অনুশীলন চেষ্টা করুন",
    yourTask: "আপনার লক্ষ্য",
    backHome: "সব পাঠ",
  },
  "mr-IN": {
    tagline: "खऱ्या आयुष्यात घडण्यापूर्वी चुकांमधून शिका.",
    startPractice: "सराव सुरू करा",
    speakGoal: "बोलून सांगा",
    simBanner: "फक्त सराव — कोणताही खरा व्यवहार नाही",
    reviewBill: "संपूर्ण बिल तपासा",
    placeSimOrder: "सराव ऑर्डर द्या",
    askHint: "कोचची मदत घ्या",
    playVoice: "कोचचा आवाज ऐका",
    rewindFix: "चुकीच्या टप्प्यावर परत जा",
    tryVariant: "नवीन सराव करून पहा",
    yourTask: "तुमचे ध्येय",
    backHome: "सर्व धडे",
  },
  "gu-IN": {
    tagline: "વાસ્તવિક જીવનમાં બને તે પહેલાં ભૂલોમાંથી શીખો.",
    startPractice: "અભ્યાસ શરૂ કરો",
    speakGoal: "બોલીને જણાવો",
    simBanner: "માત્ર અભ્યાસ — કોઈ વાસ્તવિક વ્યવહાર નથી",
    reviewBill: "સંપૂર્ણ બિલ તપાસો",
    placeSimOrder: "અભ્યાસ ઓર્ડર મૂકો",
    askHint: "કોચની મદદ લો",
    playVoice: "કોચનો અવાજ સાંભળો",
    rewindFix: "ભૂલના પગલા પર પાછા જાઓ",
    tryVariant: "નવો અભ્યાસ અજમાવો",
    yourTask: "તમારું લક્ષ્ય",
    backHome: "બધા પાઠ",
  },
  "ml-IN": {
    tagline: "യഥാർത്ഥ ജീവിതത്തിൽ സംഭവിക്കുന്നതിനു മുമ്പ് തെറ്റുകളിൽ നിന്ന് പഠിക്കുക.",
    startPractice: "പരിശീലനം തുടങ്ങുക",
    simBanner: "പരിശീലനം മാത്രം — യഥാർത്ഥ ഇടപാടൊന്നുമില്ല",
    reviewBill: "മുഴുവൻ ബിൽ പരിശോധിക്കുക",
    placeSimOrder: "പരിശീലന ഓർഡർ നൽകുക",
    askHint: "കോച്ചിന്റെ സഹായം തേടുക",
    playVoice: "കോച്ചിന്റെ ശബ്ദം കേൾക്കുക",
    rewindFix: "തെറ്റിയ ഘട്ടത്തിലേക്ക് മടങ്ങുക",
    yourTask: "നിങ്ങളുടെ ലക്ഷ്യം",
    backHome: "എല്ലാ പാഠങ്ങളും",
  },
  "pa-IN": {
    tagline: "ਅਸਲ ਜ਼ਿੰਦਗੀ ਵਿੱਚ ਵਾਪਰਨ ਤੋਂ ਪਹਿਲਾਂ ਗਲਤੀਆਂ ਤੋਂ ਸਿੱਖੋ।",
    startPractice: "ਅਭਿਆਸ ਸ਼ੁਰੂ ਕਰੋ",
    simBanner: "ਸਿਰਫ਼ ਅਭਿਆਸ — ਕੋਈ ਅਸਲ ਲੈਣ-ਦੇਣ ਨਹੀਂ",
    reviewBill: "ਪੂਰਾ ਬਿੱਲ ਜਾਂਚੋ",
    placeSimOrder: "ਅਭਿਆਸ ਆਰਡਰ ਦਿਓ",
    askHint: "ਕੋਚ ਤੋਂ ਮਦਦ ਲਓ",
    playVoice: "ਕੋਚ ਦੀ ਆਵਾਜ਼ ਸੁਣੋ",
    rewindFix: "ਗਲਤੀ ਵਾਲੇ ਕਦਮ ਤੇ ਵਾਪਸ ਜਾਓ",
    yourTask: "ਤੁਹਾਡਾ ਟੀਚਾ",
    backHome: "ਸਾਰੇ ਪਾਠ",
  },
  "od-IN": {
    tagline: "ବାସ୍ତବ ଜୀବନରେ ଘଟିବା ପୂର୍ବରୁ ଭୁଲରୁ ଶିଖନ୍ତୁ।",
    startPractice: "ଅଭ୍ୟାସ ଆରମ୍ଭ କରନ୍ତୁ",
    simBanner: "କେବଳ ଅଭ୍ୟାସ — କୌଣସି ପ୍ରକୃତ ଦେଣନେଣ ନାହିଁ",
    reviewBill: "ସମ୍ପୂର୍ଣ୍ଣ ବିଲ୍ ଯାଞ୍ଚ କରନ୍ତୁ",
    placeSimOrder: "ଅଭ୍ୟାସ ଅର୍ଡର ଦିଅନ୍ତୁ",
    askHint: "କୋଚ୍ ସହାୟତା ନିଅନ୍ତୁ",
    playVoice: "କୋଚ୍ ସ୍ୱର ଶୁଣନ୍ତୁ",
    rewindFix: "ଭୁଲ୍ ପଦକ୍ଷେପକୁ ଫେରନ୍ତୁ",
    yourTask: "ଆପଣଙ୍କ ଲକ୍ଷ୍ୟ",
    backHome: "ସମସ୍ତ ପାଠ",
  },
};

export function getUiCopy(locale: LocaleCode): UiCopy {
  return {
    ...EN_COPY,
    ...(LOCALIZED_UI[locale] ?? {}),
  };
}

export function isSupportedLocale(value: string): value is LocaleCode {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

export function formatPaise(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const rupees = safe / 100;
  if (safe % 100 === 0) {
    return `₹${Math.round(rupees)}`;
  }
  return `₹${rupees.toFixed(2)}`;
}
