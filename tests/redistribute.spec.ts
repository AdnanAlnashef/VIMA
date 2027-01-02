import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const panel=(p:Page)=>p.locator(".reading-recovery");
const option=(p:Page,name:string)=>p.locator(".review-item").first().getByRole("button",{name,exact:true});
async function setup(page:Page,ar=true,end="2031-06-15"){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"قراءة كتب":"Read books").tap();
  await field(page,ar?"نهاية القراءة":"Reading ends").fill(end);
  await button(page,ar?"اختيار العناوين":"Choose titles").tap();
  await field(page,"كليلة ودمنة").check();
  await button(page,ar?"حفظ هدف القراءة":"Save reading goal").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await page.locator(".entry").first().tap();
  await button(page,(ar?"بدء ":"Start ")+"كليلة ودمنة").tap();
  await field(page,ar?"آخر صفحة أتممتها":"Last page completed").fill("40");
  await button(page,ar?"حفظ البداية":"Save starting point").tap();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await button(page,ar?"إغلاق":"Close").tap();
}
async function review(page:Page,ar=true){
  await button(page,ar?"الحصاد":"Highlights").tap();
  await button(page,ar?"مراجعة الخطوات":"Step review").tap();
}
async function due(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T18:30:00+03:00"));
  await page.reload();
  await review(page,ar);
}
async function next(page:Page,minutes:string){
  await button(page,"التقويم").tap();
  await button(page,"الأسبوع التالي").tap();
  await expect(page.locator(".step-card").first()).toContainText(minutes+" دقيقة");
}
test("ignored reminder remains pending; declining after explicit miss keeps the book and calendar",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await due(page);
  await page.locator(".reminder-trigger").tap();
  await button(page,"تجاهل التذكير").tap();
  await expect(page.locator(".reminder-sheet")).toContainText("تُركت");
  await button(page,"إغلاق").tap();
  await expect(option(page,"بانتظار الرد")).toHaveAttribute("aria-pressed","true");
  await expect(panel(page)).toHaveCount(0);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page)).toContainText("تعويض جلسة القراءة");
  await expect(panel(page)).toContainText("١٦٠");
  await expect(panel(page).locator("li")).toHaveCount(2);
  await option(page,"إبقاء الجدول").tap();
  await page.reload();
  await next(page,"٣٠");
  await page.locator(".entry").first().tap();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await expect(page.locator(".book-progress").last()).toContainText("كتب منتهية · ٠ من ٦");
});

test("approve once, reload and undo the two extensions without changing the missed session",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("li")).toHaveText([/٣٠ دقيقة تصبح ٤٥ دقيقة/,/٣٠ دقيقة تصبح ٤٥ دقيقة/]);
  await option(page,"اعتماد التعويض").tap({timeout:3000});
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await page.reload();
  await next(page,"٤٥");
  await button(page,"الأسبوع التالي").tap();
  await expect(page.locator(".step-card").first()).toContainText("٤٥ دقيقة");
  await review(page);
  await expect(option(page,"لم تُنفّذ")).toHaveAttribute("aria-pressed","true");
  await expect(option(page,"اعتماد التعويض")).toHaveCount(0);
  await option(page,"تراجع عن التعويض").tap();
  await expect(option(page,"لم تُنفّذ")).toHaveAttribute("aria-pressed","true");
  await expect(option(page,"معاينة التعويض")).toBeVisible();
  await page.reload();
  await next(page,"٣٠");
});

async function busy(page:Page,date:string,start:number,end:number){
  await page.evaluate(({date,start,end})=>{
    localStorage.setItem("vima.availability.v1",JSON.stringify([{id:"blocked",date,start,end,busy:true,weekly:false}]));
  },{date,start,end});
}
test("private appointment limits capacity without exposing details, partial offer is explicit",async({page})=>{
  await setup(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-08",time:"18:35",isPrivate:true,goal:"Hidden",action:"Secret"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await busy(page,"2031-06-15",1110,1200);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("li")).toHaveCount(1);
  await expect(panel(page)).toContainText("٣٥ دقيقة");
  await expect(panel(page)).toContainText("وقت لم يتّسع له الجدول · ٢٥ دقيقة");
  await expect(page.locator("body")).not.toContainText("Secret");
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await page.reload();
  await next(page,"٣٥");
});
test("a newly busy period invalidates a preview before the transaction",async({page})=>{
  await setup(page);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("li")).toHaveCount(2);
  await busy(page,"2031-06-08",1110,1200);
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page).getByRole("alert")).toContainText("تغيّر");
  await page.reload();
  await next(page,"٣٠");
});
test("no future sessions never invent a new appointment",async({page})=>{
  await setup(page,true,"2031-06-01");
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page)).toContainText("لا توجد جلسات");
  await expect(option(page,"اعتماد التعويض")).toHaveCount(0);
  await option(page,"بانتظار الرد").tap();
  await expect(panel(page)).toHaveCount(0);
});
test("an aborted write retries once, then correcting the decision restores future durations",async({page})=>{
  await setup(page);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("li")).toHaveCount(2);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page).getByRole("alert")).toContainText("تعذّر");
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await option(page,"منجزة").tap();
  await expect(option(page,"منجزة")).toHaveAttribute("aria-pressed","true");
  await page.reload();
  await next(page,"٣٠");
});
test("approved book deadline protects the next title",async({page})=>{
  await setup(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite"),store=tx.objectStore("steps");
      const request=store.get(1);
      request.onsuccess=()=>{
        const row=request.result;
        row.reading.target=2;
        row.reading.titles.push("Little Women");
        row.reading.plan={from:"2031-06-01T07:00",end:"2031-06-15",dates:["2031-06-08","2031-06-15"],placeholder:"كتاب"};
        store.put(row);
      };
      tx.oncomplete=()=>resolve();
    };
  }));
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("li")).toHaveCount(1);
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await next(page,"٦٠");
  await button(page,"تفاصيل التوقيت").first().tap();
  await button(page,"نقل الموعد").tap();
  await field(page,"التاريخ الجديد").fill("2031-06-09");
  await button(page,"تأكيد نقل الموعد").tap();
  await expect(page.locator(".step-card").first()).toContainText("Little Women");
  await expect(page.locator(".step-card").first()).toContainText("٣٠ دقيقة");
  await button(page,"الأسبوع التالي").tap();
  await expect(page.locator(".step-card").first()).toContainText("Little Women");
  await expect(page.locator(".step-card").first()).toContainText("٣٠ دقيقة");
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("preview and approval are legible at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",form=panel(page);
      await setup(page,ar);
      await due(page,ar);
      await option(page,ar?"لم تُنفّذ":"Not done").tap();
      await expect(form.locator("li")).toHaveCount(2);
      const audit=async(name:string)=>{
        await form.screenshot({path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".reading-recovery").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button").all())await target.tap({trial:true,timeout:10000});
      };
      await audit("preview");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await option(page,ar?"اعتماد التعويض":"Apply changes").tap();
      await expect(form.getByRole("status")).toBeVisible();
      await audit("done");
    });
  });
}

test("partial undo never redistributes the elapsed share twice",async({page})=>{
  await setup(page);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await page.clock.setFixedTime(new Date("2031-06-08T19:00:00+03:00"));
  await page.reload();
  await review(page);
  await button(page,"تراجع عن التعويض").tap();
  await button(page,"معاينة التعويض").tap();
  await expect(panel(page).locator("li")).toHaveText([/٣٠ دقيقة تصبح ٤٥ دقيقة/]);
});
test("reassigning a future date cannot transfer recovery minutes to another book",async({page})=>{
  await setup(page);
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"عدد الكتب").fill("2");
  await button(page,"اختيار العناوين").tap();
  await field(page,"Little Women").check();
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await next(page,"٤٥");
  await page.locator(".entry").first().tap();
  await button(page,"مواعيد الكتب").tap();
  await button(page,"تحديد المواعيد يدويًا").tap();
  const dates=page.locator(".book-deadline input");
  await dates.first().fill("2031-06-08");
  await dates.last().fill("2031-06-15");
  await button(page,"اعتماد المواعيد").tap();
  await expect(page.locator(".reading-deadlines")).toContainText("اعتُمدت المواعيد");
  await button(page,"إغلاق").tap();
  await button(page,"الأسبوع التالي").tap();
  await expect(page.locator(".step-card").first()).toContainText("Little Women");
  await expect(page.locator(".step-card").first()).toContainText("٣٠ دقيقة");
});

test("private recovery stays inside the private goal",async({page})=>{
  await setup(page);
  await page.locator(".entry").first().tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2031-06-01T18:30:00+03:00"));
  await page.reload();
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await button(page,"مراجعة الخطوات").tap();
  await option(page,"لم تُنفّذ").tap();
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page)).toContainText("اعتُمد التعويض");
  await button(page,"إغلاق").tap();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("كليلة ودمنة");
});
test("another tab correcting a miss invalidates the pending offer",async({page,context})=>{
  await setup(page);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("li")).toHaveCount(2);
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T18:30:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await review(other);
  await option(other,"منجزة").tap();
  await expect(option(other,"منجزة")).toHaveAttribute("aria-pressed","true");
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page).getByRole("alert")).toContainText("تغيّر");
  await page.reload();
  await next(page,"٣٠");
});
test("focus follows preview, refusal, reopening, approval and undo",async({page})=>{
  await setup(page);
  await due(page);
  await option(page,"لم تُنفّذ").tap();
  await expect(panel(page).locator("strong")).toBeFocused();
  await option(page,"إبقاء الجدول").tap();
  await expect(option(page,"معاينة التعويض")).toBeFocused();
  await button(page,"مراجعة الخطوات").tap();
  await button(page,"مراجعة الخطوات").tap();
  await option(page,"معاينة التعويض").tap({timeout:3000});
  await expect(panel(page).locator("strong")).toBeFocused();
  await option(page,"اعتماد التعويض").tap();
  await expect(panel(page).getByRole("status")).toBeFocused();
  await option(page,"تراجع عن التعويض").tap();
  await expect(option(page,"معاينة التعويض")).toBeFocused();
});
