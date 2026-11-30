import type { MeetupLang } from "./rules";

/**
 * Every string the public meetup pages render, in one place, keyed by
 * language. The Alexandria audience gets Arabic by default (`?lang=en` is the
 * English alternate); the rest of the product stays English until the full
 * localisation pass — this file is deliberately scoped to the public funnel so
 * it never becomes a half-translated app.
 */

export type MeetupCopy = {
  dir: "rtl" | "ltr";
  htmlLang: "ar" | "en";
  metaTitle: string;
  metaDescription: string;
  heroKicker: string;
  ctaAttend: string;
  seatsLabel: (left: number, capacity: number) => string;
  seatsFull: string;
  eventDetails: string;
  whenLabel: string;
  whereLabel: string;
  aboutLabel: string;
  formTitle: string;
  formSubtitle: string;
  nameLabel: string;
  namePlaceholder: string;
  phoneLabel: string;
  phoneHint: string;
  phonePlaceholder: string;
  interestsLabel: string;
  interestsHint: string;
  submitLabel: string;
  submittingLabel: string;
  successTitle: string;
  successBody: (when: string, place: string) => string;
  shareLabel: string;
  errorGeneric: string;
  closedTitle: string;
  closedBody: string;
  notFoundTitle: string;
  notFoundBody: string;
  langToggleLabel: string;
  backToTribly: string;
  footerNote: string;
};

export const MEETUP_COPY: Record<MeetupLang, MeetupCopy> = {
  ar: {
    dir: "rtl",
    htmlLang: "ar",
    metaTitle: "أول لقاء Tribly في سموحة",
    metaDescription:
      "Tribly — بنجمع الناس في إسكندرية حوالين اهتمامات مشتركة علشان يتعرفوا ويعملوا صداقات حقيقية على أرض الواقع. أول meetup فعلي: سموحة، 7 ديسمبر.",
    heroKicker: "أول meetup فعلي من Tribly",
    ctaAttend: "هحضر! احجز مكاني",
    seatsLabel: (left, capacity) =>
      left === 0 ? "المقاعد خلصت" : `فاضل ${left} من ${capacity} مكان`,
    seatsFull: "المقاعد خلصت",
    eventDetails: "تفاصيل الفعالية",
    whenLabel: "الميعاد",
    whereLabel: "المكان",
    aboutLabel: "إيه اللي هيحصل؟",
    formTitle: "سجّل حضورك",
    formSubtitle: "بياناتك بتتبعت على واتساب بس عشان نتأكد من ميعادك. مفيش حساب مطلوب.",
    nameLabel: "الاسم بالكامل",
    namePlaceholder: "مثال: أحمد محمد",
    phoneLabel: "رقم الواتساب",
    phoneHint: "رقم موبايل مصري — هنستخدمه للتأكيد وتذكيرك بالميعاد.",
    phonePlaceholder: "01xxxxxxxxx",
    interestsLabel: "اختار اهتماماتك",
    interestsHint: "اختار لحد 5 اهتمامات — بنستخدمها عشان تعرف مين في المكان بيشاركك نفس الهواية.",
    submitLabel: "تأكيد الحضور",
    submittingLabel: "بنأكد…",
    successTitle: "تمام! مقعدك مؤكد 🎉",
    successBody: (when, place) =>
      `يوم ${when} — ${place}. هنذكّرك على الواتساب قبلها بيوم وساعتين. لو احتجت تلغي، راسلنا على نفس الرقم.`,
    shareLabel: "ابعت اللينك لصاحبك",
    errorGeneric: "حصلت مشكلة، جرّب تاني.",
    closedTitle: "الفعالية دي مش متاحة للتسجيل",
    closedBody: "يمكن خلاص اتلغت أو العدد وقف. تابع Tribly للإعلانات الجاية.",
    notFoundTitle: "الفعالية مش موجودة",
    notFoundBody: "يمكن اللينك قديم أو مكتوب غلط. شوف فعاليات Tribly الجاية.",
    langToggleLabel: "English",
    backToTribly: "Tribly — الإسكندرية",
    footerNote:
      "Tribly مش تطبيق مواعدة ولا سوشيال ميديا — بنجمع الناس في إسكندرية حوالين اهتمامات مشتركة علشان يتعرفوا ويعملوا صداقات حقيقية على أرض الواقع.",
  },
  en: {
    dir: "ltr",
    htmlLang: "en",
    metaTitle: "Tribly Smouha Meetup",
    metaDescription:
      "Tribly is not a dating app or social media — we bring people in Alexandria together around shared interests to make real-life friends. First meetup: Smouha, December 7.",
    heroKicker: "The first real Tribly meetup",
    ctaAttend: "I'll attend — save my seat",
    seatsLabel: (left, capacity) =>
      left === 0 ? "All seats taken" : `${left} of ${capacity} seats left`,
    seatsFull: "All seats taken",
    eventDetails: "Event details",
    whenLabel: "When",
    whereLabel: "Where",
    aboutLabel: "What happens",
    formTitle: "RSVP",
    formSubtitle:
      "Your details go to WhatsApp only so we can confirm your spot. No account needed.",
    nameLabel: "Full name",
    namePlaceholder: "e.g. Ahmed Mohamed",
    phoneLabel: "WhatsApp number",
    phoneHint: "An Egyptian mobile number — used only to confirm and remind you.",
    phonePlaceholder: "01xxxxxxxxx",
    interestsLabel: "Pick your interests",
    interestsHint: "Choose up to 5 — we use them to match you with people who share them.",
    submitLabel: "Confirm my spot",
    submittingLabel: "Confirming…",
    successTitle: "You're in! 🎉",
    successBody: (when, place) =>
      `${when} — ${place}. We'll remind you on WhatsApp a day before and two hours before. To cancel, just message us back.`,
    shareLabel: "Send the link to a friend",
    errorGeneric: "Something went wrong, please try again.",
    closedTitle: "Registration is closed for this event",
    closedBody: "It may have been cancelled or filled up. Follow Tribly for the next one.",
    notFoundTitle: "Event not found",
    notFoundBody: "The link may be old or mistyped. Check Tribly's upcoming events.",
    langToggleLabel: "العربية",
    backToTribly: "Tribly — Alexandria",
    footerNote:
      "Tribly is not a dating app or social media — we bring people in Alexandria together around shared interests to make real-life friends.",
  },
};

export function meetupLang(searchParams: Record<string, string | string[] | undefined>): MeetupLang {
  const raw = Array.isArray(searchParams.lang) ? searchParams.lang[0] : searchParams.lang;
  return raw === "en" ? "en" : "ar";
}

export function otherLang(lang: MeetupLang): MeetupLang {
  return lang === "ar" ? "en" : "ar";
}
