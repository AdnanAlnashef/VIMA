export const copy = {
  ar: {
    edit: "تعديل الخطوة", saveEdit: "حفظ التعديل", changed: "حُفظ التعديل",
    myYear: "عامي في VIMA", chooseYear: "فترة متابعة الأهداف",
    annual: "12 شهرًا من اليوم", december: "حتى نهاية السنة الحالية",
    startDate: "تاريخ البداية", endDate: "تاريخ النهاية", custom: "فترة مخصّصة",
    reversed: "لا يمكن أن تسبق النهاية تاريخ البداية. يمكن تعديل أيّ من التاريخين.",
    saveYear: "حفظ الفترة", yearSaved: "حُفظت الفترة", kept: "الفترة المحفوظة", proposed: "معاينة الفترة",
    loadingSteps: "جارٍ التحقّق من مواعيد الخطوات…",
    entering: "خطوات تدخل في الفترة", leaving: "خطوات تخرج من الفترة",
    inside: "خطوات ضمن الفترة", outside: "خطوات خارج الفترة",
    untouched: "تبقى مواعيد الأهداف كما هي حتى لو تجاوزت نهاية الفترة.",
    suggested: "تطبيق المظهر المقترح",
    support: "تخصيص الخطاب", saveSupport: "حفظ التخصيص", preview: "بعد حفظ خطوة",
    tone: "نبرة الدعم", balanced: "متوازنة", warm: "دافئة", firm: "حازمة",
    question: "الجنس · اختياري", male: "ذكر", female: "أنثى", neutral: "تخطّي",
    why: "لتخصيص الخطاب والمظهر. يُحفظ اختيارك على هذا الجهاز فقط.",
    language: "اللغة", ar: "العربية", en: "English", theme: "المظهر", light: "فاتح", dark: "داكن",
    palette: "الألوان", teal: "فيروزي", plum: "برقوقي",
    icons: "الأيقونات", outline: "خطّي", duotone: "ثنائي اللون",
    display: "اللغة والمظهر", system: "الجهاز", apply: "حفظ التفضيلات",
    today: "اليوم", board: "لوحتي", add: "إضافة", calendar: "التقويم", harvest: "الحصاد",
    nav: "التنقّل الرئيسي", hero: "كلّ حلم يبدأ بخطوة", goal: "الهدف", step: "الخطوة الأولى",
    goalHint: "مثلاً، قراءة ستة كتب", stepHint: "مثلاً، قراءة عشر صفحات",
    date: "التاريخ", goalStart: "تاريخ بدء العمل على الهدف", weeklyStart: "تاريخ بدء التكرار الأسبوعي", time: "الوقت", save: "حفظ الخطوة", saving: "جارٍ الحفظ…",
    title: "خطوة جديدة", close: "إغلاق", cancel: "إلغاء", details: "تفاصيل الخطوة",
    required: "هذا الحقل مطلوب للمتابعة.",
    failed: "تعذّر الحفظ على هذا الجهاز. يمكن إعادة المحاولة بعد التحقّق من مساحة التخزين.",
    unavailable: "تعذّر فتح خطتك على هذا الجهاز.", retry: "إعادة المحاولة",
    noToday: "لا خطوات مقرّرة اليوم.", noPlans: "لا توجد أهداف بعد.",
    noEvents: "لا توجد مواعيد بعد.", noHarvest: "ستظهر إنجازاتك هنا بعد تأكيدها.",
    newGoal: "إضافة هدف", privacy: "تُحفظ خطتك على هذا الجهاز فقط.",
  },
  en: {
    edit: "Edit step", saveEdit: "Save changes", changed: "Changes saved",
    myYear: "My VIMA year", chooseYear: "Goal tracking period",
    annual: "12 months from today", december: "Until the end of this year",
    startDate: "Start date", endDate: "End date", custom: "Custom dates",
    reversed: "The end date can’t be earlier than the start. Adjust either date.",
    saveYear: "Save period", yearSaved: "Period saved", kept: "Saved period", proposed: "Period preview",
    loadingSteps: "Checking scheduled steps…",
    entering: "Steps entering this period", leaving: "Steps leaving this period",
    inside: "Steps in this period", outside: "Steps outside this period",
    untouched: "Goal dates stay the same, even beyond this period.",
    suggested: "Use suggested style",
    support: "Personalise support", saveSupport: "Save choices", preview: "After saving a step",
    tone: "Support tone", balanced: "Balanced", warm: "Warm", firm: "Firm",
    question: "Gender · optional", male: "Male", female: "Female", neutral: "Skip",
    why: "For wording and style suggestions. Your choice stays on this device.",
    language: "Language", ar: "العربية", en: "English", theme: "Appearance", light: "Light", dark: "Dark",
    palette: "Colours", teal: "Teal", plum: "Plum",
    icons: "Icons", outline: "Outline", duotone: "Two-tone",
    display: "Language and appearance", system: "Device", apply: "Save preferences",
    today: "Today", board: "My board", add: "Add", calendar: "Calendar", harvest: "Highlights",
    nav: "Main navigation", hero: "Every dream starts with a step", goal: "Goal", step: "First step",
    goalHint: "Read six books", stepHint: "Read ten pages",
    date: "Date", goalStart: "Goal start date", weeklyStart: "Weekly schedule start date", time: "Time", save: "Save step", saving: "Saving…",
    title: "New step", close: "Close", cancel: "Cancel", details: "Step details",
    required: "Fill in this field to continue.",
    failed: "Couldn’t save on this device. Check your storage and try again.",
    unavailable: "Couldn’t open your plan on this device.", retry: "Try again",
    noToday: "Nothing scheduled for today.", noPlans: "No goals yet.",
    noEvents: "Nothing scheduled yet.", noHarvest: "Confirmed achievements will appear here.",
    newGoal: "Add a goal", privacy: "Your plan stays on this device.",
  },
};

export type Language = keyof typeof copy;
export const deviceLanguage = (): Language => navigator.language.startsWith("en") ? "en" : "ar";

export const locales = { ar: "ar-EG-u-nu-latn", en: "en-GB" };

// Stored dates are local ISO calendar values. Format their parts directly
// so rendering cannot move them into yesterday in another time zone.
export function numericDate(date:string){
  const [year,month,day]=date.split("-");
  return day?day+"/"+month+"/"+year:"";
}

export function monthLabel(month:string){
  const [year,number]=month.split("-");
  return number+"/"+year;
}

export function numericStamp(stamp:string){
  const [date,time]=stamp.split("T");
  return numericDate(date)+(time?" "+time.slice(0,5):"");
}

export function dayLabel(date:string,lang:Language,weekday=false){
  const label=numericDate(date);
  if(!weekday || !label)return label;
  const name=new Date(date+"T12:00").toLocaleDateString(locales[lang],{weekday:"long"});
  return name+(lang==="ar"?"، ":", ")+label;
}

export function timeLabel(time: string, lang: Language) {
  return new Date("2000-01-01T" + time).toLocaleTimeString(locales[lang], {
    hour: "numeric", minute: "2-digit", hour12: true,
  });
}
export const skippedLabel={ar:"لم تُنفّذ",en:"Not done"};

export function skipText(planned:string|undefined,lang:Language){
  return planned?(lang==="ar"?"توقّف مخطّط":"Planned break"):skippedLabel[lang];
}
