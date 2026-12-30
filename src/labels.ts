export const copy = {
  ar: {
    language: "اللغة", ar: "العربية", en: "English", theme: "المظهر", light: "فاتح", dark: "داكن",
    palette: "الألوان", teal: "فيروزي", plum: "برقوقي",
    icons: "الأيقونات", outline: "خطّي", duotone: "ثنائي اللون",
    display: "اللغة والمظهر", system: "الجهاز", apply: "حفظ التفضيلات",
    today: "اليوم", board: "لوحتي", add: "إضافة", calendar: "التقويم", harvest: "الحصاد",
    nav: "التنقّل الرئيسي", hero: "كلّ حلم يبدأ بخطوة", goal: "الهدف", step: "الخطوة الأولى",
    goalHint: "مثلاً، قراءة ستة كتب", stepHint: "مثلاً، قراءة عشر صفحات",
    date: "التاريخ", time: "الوقت", save: "حفظ الخطوة", saving: "جارٍ الحفظ…",
    title: "خطوة جديدة", close: "إغلاق", cancel: "إلغاء", details: "تفاصيل الخطوة",
    saved: "حُفظت الخطوة", required: "أكمل هذا الحقل للمتابعة.",
    failed: "تعذّر الحفظ على هذا الجهاز. تحقّق من مساحة التخزين وأعِد المحاولة.",
    unavailable: "تعذّر فتح خطتك على هذا الجهاز.", retry: "إعادة المحاولة",
    noToday: "لا خطوات مقرّرة اليوم.", noPlans: "لم تُضف أيّ هدف بعد.",
    noEvents: "لم تحدّد أيّ مواعيد بعد.", noHarvest: "ستظهر إنجازاتك هنا بعد تأكيدها.",
    newGoal: "إضافة هدف", privacy: "تُحفظ خطتك على هذا الجهاز فقط.",
  },
  en: {
    language: "Language", ar: "العربية", en: "English", theme: "Appearance", light: "Light", dark: "Dark",
    palette: "Colours", teal: "Teal", plum: "Plum",
    icons: "Icons", outline: "Outline", duotone: "Two-tone",
    display: "Language and appearance", system: "Device", apply: "Save preferences",
    today: "Today", board: "My board", add: "Add", calendar: "Calendar", harvest: "Highlights",
    nav: "Main navigation", hero: "Every dream starts with a step", goal: "Goal", step: "First step",
    goalHint: "Read six books", stepHint: "Read ten pages",
    date: "Date", time: "Time", save: "Save step", saving: "Saving…",
    title: "New step", close: "Close", cancel: "Cancel", details: "Step details",
    saved: "Step saved", required: "Fill in this field to continue.",
    failed: "Couldn’t save on this device. Check your storage and try again.",
    unavailable: "Couldn’t open your plan on this device.", retry: "Try again",
    noToday: "Nothing scheduled for today.", noPlans: "No goals yet.",
    noEvents: "Nothing scheduled yet.", noHarvest: "Confirmed achievements will appear here.",
    newGoal: "Add a goal", privacy: "Your plan stays on this device.",
  },
};

export type Language = keyof typeof copy;
export const deviceLanguage = (): Language => navigator.language.startsWith("en") ? "en" : "ar";

const locales = { ar: "ar-EG", en: "en-GB" };

export function dayLabel(date: string, lang: Language, weekday = false) {
  return new Date(date + "T12:00").toLocaleDateString(locales[lang], {
    weekday: weekday ? "long" : undefined, day: "numeric", month: "long", year: "numeric",
  });
}

export function timeLabel(time: string, lang: Language) {
  return new Date("2000-01-01T" + time).toLocaleTimeString(locales[lang], {
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}
