import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

async function open(page:Page,ar=true){
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"لوحتي":"My board").tap();
  await button(page,ar?"ملفي المهني":"Career profile").tap();
  await expect(button(page,ar?"إضافة خبرة":"Add entry")).toBeVisible();
}
async function entry(p:Page,kind:string,title:string,ar=true,status="",year=""){
  await button(p,ar?"إضافة خبرة":"Add entry").tap();
  await field(p,ar?"القسم":"Category").selectOption(kind);
  await field(p,ar?"العنوان":"Title").fill(title);
  if(status)await field(p,ar?"حالة الخبرة":"Entry status").selectOption(status,{timeout:2000});
  if(year)await field(p,ar?"سنة التخرج المتوقعة":"Expected graduation year").fill(year);
  await button(p,ar?"حفظ الخبرة":"Save entry").tap();
  await expect(button(p,ar?"إضافة خبرة":"Add entry")).toBeVisible();
}
async function create(p:Page,name:string,purpose:string,ar=true){
  await button(p,ar?"نسخة جديدة":"New CV").tap({timeout:2500});
  await field(p,ar?"اسم النسخة":"CV name").fill(name);
  await field(p,ar?"الغرض":"Purpose").selectOption(purpose);
}
test("AC-073 named versions have separate order and share live entries offline",async({page,context})=>{
  await open(page);await entry(page,"education","University");await entry(page,"projects","Lab");await entry(page,"research","Study");
  await context.setOffline(true);
  await create(page,"تدريب في تطوير البرمجيات","internship");
  await button(page,"إدراج التعليم").tap();await button(page,"إدراج المشاريع").tap();
  await button(page,"تقديم المشاريع").tap();
  await button(page,"حفظ النسخة").tap();
  const headings=page.locator(".cv-preview h4");
  await expect(headings).toHaveText(["المشاريع","التعليم"]);
  await button(page,"إغلاق المعاينة").tap();
  await create(page,"منحة دراسية","scholarship");
  for(const name of ["التعليم","الأبحاث","المشاريع"])await button(page,"إدراج "+name).tap();
  await button(page,"حفظ النسخة").tap();
  await expect(headings).toHaveText(["التعليم","الأبحاث","المشاريع"]);
  await open(page);await button(page,"تعديل Lab").tap();
  await field(page,"العنوان").fill("Lab booking");await button(page,"حفظ الخبرة").tap();
  for(const name of ["تدريب في تطوير البرمجيات","منحة دراسية"]){
    await button(page,"معاينة "+name).tap();
    await expect(page.locator(".cv-preview")).toContainText("Lab booking");
    await expect(headings.first()).toHaveText(name.startsWith("تدريب")?"المشاريع":"التعليم");
    await button(page,"إغلاق المعاينة").tap();
  }
});

test("AC-075 explicit states never inflate achievements",async({page})=>{
  test.setTimeout(80000);
  await open(page);
  await entry(page,"education","University",true,"studying","٢٠٣٥");
  await entry(page,"research","AI",true,"ongoing");
  await entry(page,"courses","Data",true,"completed");
  await entry(page,"scholarships","Grant",true,"goal");
  await create(page,"Academic","study");
  for(const name of ["التعليم","الأبحاث","الدورات","المنح"])await button(page,"إدراج "+name).tap();
  await button(page,"حفظ النسخة").tap();
  const cv=page.locator(".cv-preview");
  await expect(cv).toContainText("قيد الدراسة");
  await expect(cv).toContainText("التخرج المتوقع · 2035");
  await expect(cv).toContainText("بحث جارٍ");
  await expect(cv).toContainText("دورة مكتملة");
  await expect(cv).toContainText("هدف الحصول على منحة");
  await expect(cv).not.toContainText(/منشور|شهادة|تخرّجت|منحة حصلت عليها/);
});

test("entry selection, validation, rename, delete and restore without changing the profile",async({page})=>{
  await open(page);await entry(page,"projects","Public");await entry(page,"projects","Personal");
  await create(page,"Developer","work");
  const save=button(page,"حفظ النسخة");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toBeVisible();
  await button(page,"إدراج المشاريع").tap();
  await page.getByRole("checkbox",{name:"Personal",exact:true}).uncheck();
  await save.tap();await expect(page.locator(".cv-preview")).toContainText("Public");
  await expect(page.locator(".cv-preview")).not.toContainText("Personal");
  await button(page,"تعديل النسخة").tap();await field(page,"اسم النسخة").fill("Software");
  await save.tap();await button(page,"إغلاق المعاينة").tap();
  await button(page,"حذف النسخة Software").tap();await button(page,"استعادة النسخة").tap();
  await expect(page.locator(".cv-preview")).toContainText("Software");
  await expect(page.locator(".career article")).toHaveCount(2);
});
test("failed write retains draft and stale edits cannot overwrite another window",async({page,context})=>{
  await open(page);await entry(page,"skills","Testing");await create(page,"QA","work");
  await button(page,"إدراج المهارات").tap();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const req=put.apply(this,args);this.transaction.abort();return req;
    };
  });
  const save=button(page,"حفظ النسخة");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toBeVisible();
  await expect(field(page,"اسم النسخة")).toHaveValue("QA");
  await save.tap();await button(page,"تعديل النسخة").tap();
  const other=await context.newPage();await open(other);
  await button(other,"معاينة QA").tap();await button(other,"تعديل النسخة").tap();
  await field(other,"اسم النسخة").fill("New");await button(other,"حفظ النسخة").tap();
  await expect(other.locator(".cv-preview")).toContainText("New");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toContainText("تغيّرت النسخة");
  await open(page);await expect(button(page,"معاينة New")).toBeVisible();
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("CV order and preview accessibility",async({page},info)=>{
      test.setTimeout(90000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      await entry(page,"education",ar?"هندسة البرمجيات":"Software engineering",ar,"studying","2035");
      await entry(page,"research",ar?"تحليل البيانات":"Data analysis",ar,"ongoing");
      await entry(page,"projects",ar?"حجز المختبرات":"Lab booking",ar);
      await create(page,ar?"منحة دراسية":"Study grant","scholarship",ar);
      for(const name of ar?["التعليم","الأبحاث","المشاريع"]:["Education","Research","Projects"])
        await button(page,(ar?"إدراج ":"Include ")+name).tap();
      const panel=page.locator(".cv");
      async function audit(name:string){
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".cv").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const target of await panel.locator("button:enabled,input,select").all()){
          await target.evaluate(el=>el.scrollIntoView({block:"center"}));
          await target.tap({trial:true,timeout:12000});
        }
      }
      await audit("order");
      await button(page,ar?"حفظ النسخة":"Save CV").focus();await page.keyboard.press("Enter");
      await expect(page.locator(".cv-preview")).toContainText("2035");
      await audit("preview");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await button(page,ar?"تعديل النسخة":"Edit CV").tap();
      await audit("edit-zoom");
    });
  });
}

test("draft survives folding and entry edits, missing entries are explained",async({page})=>{
  await open(page);await entry(page,"projects","Lab");await create(page,"Draft","work");
  await button(page,"إدراج المشاريع").tap();
  await button(page,"ملفي المهني").tap();await button(page,"ملفي المهني").tap();
  await expect(field(page,"اسم النسخة")).toHaveValue("Draft",{timeout:1500});
  await button(page,"تعديل Lab").tap();await button(page,"إلغاء التعديل").tap();
  await expect(field(page,"اسم النسخة")).toHaveValue("Draft");
  await button(page,"حفظ النسخة").tap();
  await expect(page.locator(".cv-preview")).toContainText("Lab");
  await button(page,"حذف Lab").tap();
  await expect(page.locator(".cv-preview [role=status]")).toContainText("لم تعد");
  await button(page,"استعادة الخبرة").tap();
  await expect(page.locator(".cv-preview")).toContainText("Lab");
  await expect(page.locator(".cv-preview [role=status]")).toHaveCount(0);
});

async function phrases(page:Page,ar=true){
  await open(page,ar);await entry(page,"projects",ar?"حجز المختبرات":"Lab booking",ar);
  await create(page,"Lab","work",ar);
  await button(page,ar?"إدراج المشاريع":"Include Projects").tap();
  await button(page,ar?"صياغة حجز المختبرات":"Write about Lab booking").tap({timeout:3000});
}
test("AC-074 compose a factual sentence, remove the number, edit and save offline",async({page,context})=>{
  await phrases(page);await context.setOffline(true);
  await field(page,"العمل").fill("طوّرتُ خدمة حجز المواعيد");
  await field(page,"الأداة").fill("ASP.NET Core");
  await field(page,"الدور أو السياق").fill("ضمن فريق جامعي");
  await field(page,"فعل النتيجة").fill("كتبتُ");
  await field(page,"العدد الاختياري").fill("12");
  await field(page,"النتيجة").fill("اختبارًا آليًا");
  const sentence=field(page,"العبارة");
  await expect(sentence).toHaveValue("طوّرتُ خدمة حجز المواعيد باستخدام ASP.NET Core ضمن فريق جامعي، وكتبتُ 12 اختبارًا آليًا");
  await field(page,"العدد الاختياري").fill("");
  await expect(sentence).toHaveValue("طوّرتُ خدمة حجز المواعيد باستخدام ASP.NET Core ضمن فريق جامعي، وكتبتُ اختبارًا آليًا");
  await sentence.fill("طوّرتُ خدمة حجز المختبرات");
  await button(page,"حفظ النسخة").tap();
  await expect(page.locator(".cv-preview")).toContainText("طوّرتُ خدمة حجز المختبرات");
  await open(page);await button(page,"معاينة Lab").tap();
  await expect(page.locator(".cv-preview")).not.toContainText(/12|قيادة|تحسّن|%/);
});

test("AC-076 Arabic interface keeps both manual versions and never translates profile data",async({page,context})=>{
  await phrases(page);
  await field(page,"العبارة").fill("أنجزتُ المشروع");
  const language=field(page,"لغة السيرة");
  await language.selectOption("en",{timeout:2000});
  await expect(field(page,"العبارة")).toHaveValue("");
  await field(page,"العمل").fill("Built a booking service");
  await field(page,"الأداة").fill("ASP.NET Core");
  await expect(field(page,"العبارة")).toHaveValue("Built a booking service using ASP.NET Core");
  await field(page,"العبارة").fill("Built the booking API");
  await language.selectOption("ar");
  await expect(field(page,"العبارة")).toHaveValue("أنجزتُ المشروع");
  await language.selectOption("en");
  await context.setOffline(true);
  await button(page,"حفظ النسخة").tap();
  const cv=page.locator(".cv-preview");
  await expect(cv.locator("h4")).toHaveText("Projects");
  await expect(cv).toContainText("حجز المختبرات");
  await expect(cv).not.toContainText(/أنجزتُ|Skills|fluent|Lab booking/);
  await open(page);await button(page,"معاينة Lab").tap();
  await expect(cv.locator(".cv-statement")).toHaveText("Built the booking API");
  await button(page,"تعديل النسخة").tap();
  await language.selectOption("ar");await button(page,"حفظ النسخة").tap();
  await expect(cv.locator(".cv-statement")).toHaveText("أنجزتُ المشروع");
  await expect(cv.locator("h4")).toHaveText("المشاريع");
});

test("AC-074 isolation between entries, manual reset, cancel and retry",async({page})=>{
  await open(page);await entry(page,"projects","A");await entry(page,"projects","B");
  await create(page,"QA","work");await button(page,"إدراج المشاريع").tap();
  await button(page,"صياغة A").tap();
  await field(page,"العمل").fill("اختبرتُ النظام");
  await field(page,"العدد الاختياري").fill("١٢");
  await expect(field(page,"العبارة")).toHaveValue("اختبرتُ النظام");
  await field(page,"النتيجة").fill("اختبارًا");
  await field(page,"العبارة").fill("صياغة يدوية");
  await expect(field(page,"العمل")).toBeDisabled();
  await button(page,"إلغاء التعديل اليدوي والعودة إلى الحقول").tap();
  await expect(field(page,"العبارة")).toHaveValue("اختبرتُ النظام، و12 اختبارًا");
  await button(page,"صياغة A").tap();await button(page,"صياغة B").tap();
  await expect(field(page,"العبارة")).toHaveValue("");
  await field(page,"العمل").fill("حلّلتُ النتائج");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const req=put.apply(this,args);this.transaction.abort();return req;
    };
  });
  const save=button(page,"حفظ النسخة");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toBeVisible();
  await expect(field(page,"العبارة")).toHaveValue("حلّلتُ النتائج");
  await save.tap();await expect(page.locator(".cv-statement")).toHaveCount(2);
  await button(page,"تعديل النسخة").tap();await button(page,"صياغة B").tap();
  await field(page,"العبارة").fill("ملغاة");
  await button(page,"إلغاء النسخة").tap();await button(page,"معاينة QA").tap();
  await expect(page.locator(".cv-preview")).toContainText("حلّلتُ النتائج");
  await expect(page.locator(".cv-preview")).not.toContainText("ملغاة");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("AC-076 phrase editor and preview accessibility",async({page},info)=>{
      test.setTimeout(90000);
      const ar=locale==="ar-SY";
      await phrases(page,ar);
      await field(page,ar?"العمل":"Work performed").fill(ar?"طوّرتُ خدمة حجز المواعيد":"Developed a booking service");
      await field(page,ar?"الأداة":"Tool").fill("ASP.NET Core");
      await field(page,ar?"الدور أو السياق":"Role or context").fill(ar?"ضمن فريق جامعي":"on a student team");
      await field(page,ar?"فعل النتيجة":"Result verb").fill(ar?"كتبتُ":"wrote");
      await field(page,ar?"العدد الاختياري":"Optional count").fill("12");
      await field(page,ar?"النتيجة":"Result").fill(ar?"اختبارًا آليًا":"automated tests");
      async function audit(selector:string,name:string){
        const panel=page.locator(selector);
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const target of await panel.locator("button:enabled,input,textarea,select").all()){
          await target.evaluate(el=>el.scrollIntoView({block:"center"}));
          await target.tap({trial:true,timeout:12000});
        }
      }
      await audit(".cv-phrase","editor");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit(".cv-phrase","zoom");
      await button(page,ar?"حفظ النسخة":"Save CV").focus();await page.keyboard.press("Enter");
      await expect(page.locator(".cv-statement")).toContainText("12");
      await audit(".cv-preview","large");
      await page.evaluate(()=>document.documentElement.style.fontSize="100%");
      await audit(".cv-preview","preview");
    });
  });
}

test("AC-076 warn before dropping excluded statements and preserve both on reselect",async({page})=>{
  await open(page);await entry(page,"projects","A");await entry(page,"projects","B");
  await create(page,"QA","work");await button(page,"إدراج المشاريع").tap();
  await button(page,"صياغة A").tap();
  await field(page,"العبارة").fill("تجربة");
  await field(page,"لغة السيرة").selectOption("en");
  await field(page,"العبارة").fill("Example");
  const check=page.getByRole("checkbox",{name:"A",exact:true});
  await check.uncheck();
  await expect(page.locator(".cv [role=status]")).toContainText("باللغتين",{timeout:1800});
  await check.check();await button(page,"صياغة A").tap();
  await expect(field(page,"العبارة")).toHaveValue("Example");
  await field(page,"لغة السيرة").selectOption("ar");
  await expect(field(page,"العبارة")).toHaveValue("تجربة");
  await expect(page.locator(".cv [role=status]")).toHaveCount(0);
});

async function disclosure(page:Page,ar=true){
  await open(page,ar);
  await button(page,ar?"إضافة خبرة":"Add entry").tap();
  await field(page,ar?"القسم":"Category").selectOption("projects");
  await field(page,ar?"العنوان":"Title").fill(ar?"حجز المختبرات":"Lab booking");
  await field(page,ar?"التفاصيل":"Details").fill("PRIVATE NOTE 97425 https://hidden.example/");
  await button(page,ar?"حفظ الخبرة":"Save entry").tap();
  await create(page,"QA","work",ar);
  await button(page,ar?"إدراج المشاريع":"Include Projects").tap();
  await button(page,ar?"صياغة حجز المختبرات":"Write about Lab booking").tap();
  await field(page,ar?"العبارة":"Statement").fill("Built a booking service");
}
test("AC-077 proof and stored CV omit private details before any disclosure",async({page,context})=>{
  await disclosure(page);
  await context.setOffline(true);
  const proof=page.locator(".cv-proof .cv-content");
  await expect(proof).toContainText("Built a booking service",{timeout:2000});
  await expect(proof).not.toContainText(/PRIVATE|97425|hidden.example/);
  const before=await proof.innerText();
  await button(page,"حفظ النسخة").tap();
  const saved=page.locator(".cv-preview .cv-content");
  expect(await saved.innerText()).toBe(before);
  await open(page);await button(page,"معاينة QA").tap();
  expect(await saved.innerText()).toBe(before);
  await expect(saved.locator("img,a")).toHaveCount(0);
});

async function storedCV(page:Page){
  return page.evaluate(()=>new Promise<string>(resolve=>{
    const db=indexedDB.open("vima-cv");
    db.onsuccess=()=>{
      const read=db.result.transaction("entries").objectStore("entries").getAll();
      read.onsuccess=()=>{resolve(JSON.stringify(read.result));db.result.close();};
    };
  }));
}
test("AC-077 opt-in contact and project URL are removed from storage when excluded",async({page,context})=>{
  await disclosure(page);await context.setOffline(true);
  const check=(name:string)=>page.getByRole("checkbox",{name,exact:true});
  await check("إظهار البريد الإلكتروني").check({timeout:2000});
  await field(page,"البريد الإلكتروني").fill("qa@example.org");
  await check("إظهار الهاتف").check();
  await field(page,"الهاتف").fill("+963 555555555");
  const link=check("إظهار رابط العرض لمشروع حجز المختبرات");
  await link.check();
  const url=field(page,"رابط العرض لمشروع حجز المختبرات");
  await url.fill("https://user:pass@example.org");
  const save=button(page,"حفظ النسخة");
  await save.tap();
  await expect(page.locator(".cv [role=alert]")).toBeVisible();
  expect(await storedCV(page)).toBe("[]");
  await url.fill("https://demo.example.org/lab");
  const proof=page.locator(".cv-proof .cv-content");
  await expect(proof).toContainText("https://demo.example.org/lab");
  await link.uncheck();await check("إظهار الهاتف").uncheck();
  await expect(proof).toContainText("qa@example.org");
  await expect(proof).not.toContainText(/demo.example|555555555|PRIVATE/);
  const before=await proof.innerText();
  await save.tap();
  const saved=page.locator(".cv-preview .cv-content");
  expect(await saved.innerText()).toBe(before);
  expect(await storedCV(page)).not.toMatch(/demo.example|555555555|PRIVATE|hidden.example|97425/);
  await open(page);await button(page,"معاينة QA").tap();
  expect(await saved.innerText()).toBe(before);
  await button(page,"تعديل النسخة").tap();
  await link.check();await expect(url).toHaveValue("");
  await url.fill("https://demo.example.org/lab");await save.tap();
  await expect(saved).toContainText("https://demo.example.org/lab");
  await button(page,"تعديل النسخة").tap();await link.uncheck();await save.tap();
  await expect(saved).not.toContainText("demo.example");
  expect(await storedCV(page)).not.toContain("demo.example");
});

test("AC-077 two versions keep separate contacts and links; cancel and failed writes retain choices",async({page})=>{
  await disclosure(page);
  await page.getByRole("checkbox",{name:"إظهار الموقع المهني"}).check();
  await field(page,"الموقع المهني").fill("https://work.example/");
  await button(page,"حفظ النسخة").tap();await button(page,"إغلاق المعاينة").tap();
  await create(page,"Study","study");await button(page,"إدراج المشاريع").tap();
  await expect(page.getByRole("checkbox",{name:"إظهار الموقع المهني"})).not.toBeChecked();
  await page.getByRole("checkbox",{name:/إظهار رابط العرض/}).check();
  await field(page,"رابط العرض لمشروع حجز المختبرات").fill("https://study.example/");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const req=put.apply(this,args);this.transaction.abort();return req;
    };
  });
  const save=button(page,"حفظ النسخة");
  await save.tap();await expect(page.locator(".cv [role=alert]")).toBeVisible();
  expect(await storedCV(page)).not.toContain("study.example");
  await expect(field(page,"رابط العرض لمشروع حجز المختبرات")).toHaveValue("https://study.example/");
  await save.tap();
  const cv=page.locator(".cv-preview .cv-content");
  await expect(cv).toContainText("study.example");await expect(cv).not.toContainText("work.example");
  await button(page,"تعديل النسخة").tap();
  await page.getByRole("checkbox",{name:/إظهار رابط العرض/}).uncheck();
  await button(page,"إلغاء النسخة").tap();
  await button(page,"معاينة Study").tap();await expect(cv).toContainText("study.example");
  await button(page,"إغلاق المعاينة").tap();await button(page,"معاينة QA").tap();
  await expect(cv).toContainText("work.example");await expect(cv).not.toContainText("study.example");
});
test("AC-077 real budget, photo and memory never enter the CV",async({page})=>{
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  await page.locator("#goal").fill("PRIVATE FINANCE");await page.locator("#action").fill("Budget");
  await button(page,"هدف مالي").tap();await field(page,"الدخل الشهري").fill("87431");
  await button(page,"حفظ الخطوة").tap();await expect(page.locator(".saved")).toBeVisible();
  await button(page,"أنجزت").tap();await button(page,"إضافة ذكرى").tap();
  await page.getByRole("textbox").fill("SECRET MEMORY");
  const chooser=page.waitForEvent("filechooser");
  await button(page,"المعرض").tap();await (await chooser).setFiles("public/vima-192.png");
  await button(page,"استخدام الصورة").tap();await button(page,"حفظ الذكرى").tap();
  await expect(page.getByText("حُفظت الذكرى")).toBeVisible();
  await disclosure(page);await button(page,"حفظ النسخة").tap();
  const output=page.locator(".cv-preview .cv-content");
  await expect(output).toContainText("Built a booking service");
  await expect(output.locator("img,canvas,video")).toHaveCount(0);
  expect(await output.innerHTML()+await storedCV(page)).not.toMatch(/87431|٨٧٤٣١|PRIVATE|SECRET|data:image|blob:|photo|memory|finance/i);
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("AC-077 review accessibility in both languages",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await disclosure(page,ar);
      await page.getByRole("checkbox",{name:ar?"إظهار الاسم":"Show Name",exact:true}).check();
      await field(page,ar?"الاسم":"Name").fill(ar?"نور سعيد":"Nour Said");
      await page.getByRole("checkbox",{name:ar?"إظهار البريد الإلكتروني":"Show Email"}).check();
      await field(page,ar?"البريد الإلكتروني":"Email").fill("nour@example.org");
      await page.getByRole("checkbox",{name:ar?/إظهار رابط العرض/:/Show demo URL/}).check();
      await field(page,ar?"رابط العرض لمشروع حجز المختبرات":"Demo URL for Lab booking").fill("https://demo.example.org/booking");
      async function audit(name:string){
        const panel=page.locator(".cv-proof");
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".cv").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const target of await page.locator(".cv-disclosure input").all()){
          await target.evaluate(el=>el.scrollIntoView({block:"center"}));await target.tap({trial:true,timeout:10000});
        }
      }
      await audit("proof");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      const content=await page.locator(".cv-proof .cv-content").innerText();
      await button(page,ar?"حفظ النسخة":"Save CV").focus();await page.keyboard.press("Enter");
      expect(await page.locator(".cv-preview .cv-content").innerText()).toBe(content);
    });
  });
}

test("AC-077 two projects identify invalid links and warn before losing an excluded URL",async({page})=>{
  await open(page);await entry(page,"projects","First");await entry(page,"projects","Second");
  await create(page,"Demo","work");await button(page,"إدراج المشاريع").tap();
  for(const name of ["First","Second"]){
    await page.getByRole("checkbox",{name:"إظهار رابط العرض لمشروع "+name}).check();
    await field(page,"رابط العرض لمشروع "+name).fill(name==="First"?"https://one.example":"bad",{timeout:2000});
  }
  await button(page,"حفظ النسخة").tap();
  await expect(field(page,"رابط العرض لمشروع Second")).toHaveAttribute("aria-invalid","true");
  await expect(field(page,"رابط العرض لمشروع Second")).toHaveAccessibleDescription(/HTTPS/);
  await field(page,"رابط العرض لمشروع Second").fill("https://two.example");
  await button(page,"حفظ النسخة").tap();await button(page,"تعديل النسخة").tap();
  const first=page.getByRole("checkbox",{name:"First",exact:true});
  await first.uncheck();
  await expect(page.locator(".cv [role=status]")).toContainText("روابط");
  await first.check();await expect(field(page,"رابط العرض لمشروع First")).toHaveValue("https://one.example");
  await first.uncheck();await button(page,"حفظ النسخة").tap();
  await expect(page.locator(".cv-preview")).toContainText("two.example");
  expect(await storedCV(page)).not.toContain("one.example");
});
