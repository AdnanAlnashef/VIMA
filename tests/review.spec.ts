import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
async function open(page:Page){
  await page.clock.setFixedTime(new Date("2026-12-31T12:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.locator("#goal").waitFor();
}
async function add(page:Page,index:number,time="10:00",ar=true){
  if(index) await button(page,ar?"إضافة":"Add").tap();
  await page.locator("#goal").fill(ar?"مكتبتي":"My library");
  await page.locator("#action").fill((ar?"قراءة فصل ":"Read chapter ")+index);
  await page.locator("#date").fill("2026-12-31");
  await page.locator("#time").fill(time);
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

test("only appointments due by the current local minute enter review",async({page})=>{
  await open(page);
  await add(page,0,"12:01");
  await button(page,"الحصاد").tap();
  await expect(page.getByText("لا توجد خطوات مستحقة حتى الآن")).toBeVisible();
  await add(page,1,"12:00");
  await button(page,"الحصاد").tap();
  await expect(page.getByText("بانتظار الرد ١")).toBeVisible();
  await expect(page.getByText("نسبة الالتزام معلّقة")).toBeVisible();
});

test("six done, two skipped and two pending defer only adherence until resolved",async({page,context})=>{
  test.setTimeout(90000);
  await open(page);
  for(let i=0;i<10;i++) await add(page,i);
  await button(page,"الحصاد").tap();
  const review=page.getByRole("region",{name:"مراجعة الخطوات"});
  await button(page,"مراجعة الخطوات").tap({timeout:3000});
  const mark=async(i:number,status:string)=>{
    const row=review.getByRole("group",{name:new RegExp("قراءة فصل "+i)});
    const choice=row.getByRole("button",{name:status,exact:true});
    await choice.tap();
    await expect(choice).toHaveAttribute("aria-pressed","true");
  };
  for(let i=0;i<8;i++) await mark(i,i<6?"منجزة":"لم تُنفّذ");
  await expect(review).toContainText("منجزة ٦");
  await expect(review).toContainText("لم تُنفّذ ٢");
  await expect(review).toContainText("بانتظار الرد ٢");
  await expect(review).toContainText("نسبة الالتزام معلّقة");
  await expect(review).not.toContainText(/[٪%]/);
  await mark(8,"منجزة");
  await mark(9,"لم تُنفّذ");
  await expect(review).toContainText("٧٠٪");
  await mark(9,"منجزة");
  await expect(review).toContainText("٨٠٪");
  await context.setOffline(true);
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(review).toContainText("٨٠٪");
  await button(page,"مراجعة الخطوات").tap();
  await mark(9,"بانتظار الرد");
  await expect(review).toContainText("نسبة الالتزام معلّقة");
});

test("weekly review includes past weeks and preserves a skipped session by date",async({page})=>{
  await open(page);
  await page.locator("#goal").fill("المشي");
  await page.locator("#action").fill("جولة");
  await page.locator("#date").fill("2026-12-20");
  await page.locator("#time").fill("10:00");
  await button(page,"تكرار أسبوعي").tap();
  for(const name of ["الأحد","الخميس"]) await button(page,name).tap();
  await page.getByLabel("مدة الجلسة بالدقائق").fill("20");
  await button(page,"حفظ الخطوة").tap();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("بانتظار الرد ٤")).toBeVisible();
  await button(page,"مراجعة الخطوات").tap();
  await button(page,"لم تُنفّذ").first().tap();
  await expect(page.getByText("لم تُنفّذ ١")).toBeVisible();
  await button(page,"اليوم").tap();
  await expect(page.locator(".step-state")).toContainText("لم تُنفّذ");
  await expect(page.getByText("اكتملت خطوات اليوم")).toHaveCount(0);
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("بانتظار الرد ٣")).toBeVisible();
  await button(page,"التقويم").tap();
  await page.getByRole("button",{name:/جولة/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await button(page,"الخميس").tap();
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await button(page,"الحصاد").tap();
  await button(page,"مراجعة الخطوات").tap();
  await button(page,"بانتظار الرد").first().tap();
  await expect(page.getByText("بانتظار الرد ٣")).toBeVisible();
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("بانتظار الرد ٣")).toBeVisible();
});

test("private decisions stay within the private dream",async({page})=>{
  await open(page);
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await add(page,0);
  await button(page,"الحصاد").tap();
  await expect(page.getByText("لا توجد خطوات مستحقة حتى الآن")).toBeVisible();
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ١").tap();
  await button(page,"مراجعة الخطوات").tap({timeout:3000});
  await button(page,"لم تُنفّذ").tap();
  await expect(page.getByText("لم تُنفّذ ١")).toBeVisible();
  await button(page,"إغلاق").tap();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("لا توجد خطوات مستحقة حتى الآن")).toBeVisible();
  await expect(page.getByText("لم تُنفّذ ١")).toHaveCount(0);
});

test("failed review preserves the pending step and a stale window cannot overwrite a reply",async({page,context})=>{
  await open(page);
  await add(page,0);
  await button(page,"الحصاد").tap();
  await button(page,"مراجعة الخطوات").tap();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await button(page,"لم تُنفّذ").tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(button(page,"بانتظار الرد")).toHaveAttribute("aria-pressed","true");
  await button(page,"لم تُنفّذ").tap();
  await expect(button(page,"لم تُنفّذ")).toHaveAttribute("aria-pressed","true");
  const other=await context.newPage();
  await openExisting(other);
  await button(other,"أنجزت").tap();
  await expect(button(other,"تراجع")).toBeVisible();
  await page.bringToFront();
  await button(page,"بانتظار الرد").tap();
  await expect(page.getByRole("alert")).toContainText("تغيّرت");
  await page.reload();
  await button(page,"الحصاد").tap();
  await expect(page.getByText("منجزة ١")).toBeVisible();
});
async function openExisting(page:Page){
  await page.clock.setFixedTime(new Date("2026-12-31T12:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await button(page,"لوحتي").tap();
}

for(const locale of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1});
    test("review icons and text in both palettes",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar";
      await open(page);
      await add(page,0,"10:00",ar);
      await page.setViewportSize({width:375,height:812});
      await button(page,ar?"الحصاد":"Highlights").tap();
      await button(page,ar?"مراجعة الخطوات":"Step review").tap();
      const review=page.locator(".review");
      async function inspect(name:string){
        await review.screenshot({path:info.outputPath(name+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(".review").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      }
      for(const palette of ["sea","plum"]){
        if(palette==="plum"){
          await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
          await page.getByRole("radio",{name:ar?"برقوقي":"Plum",exact:true}).check();
          await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
        }
        await inspect(palette);
        await button(page,ar?"لم تُنفّذ":"Not done").tap();
        await expect(review).toContainText(ar?"٠٪":"0%");
        await inspect(palette+"-zero");
        await button(page,ar?"بانتظار الرد":"Awaiting reply").tap();
        await expect(review).toContainText(ar?"نسبة الالتزام معلّقة":"Adherence pending");
      }
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await inspect("zoom");
    });
  });
}
test("a skipped dream step is not recommended and known goal progress stays visible",async({page})=>{
  await open(page);
  await button(page,"ربط بحلم").tap();
  await page.getByLabel("اسم الحلم",{exact:true}).fill("القراءة");
  await page.getByLabel("تقدّم الهدف",{exact:true}).fill("40");
  await add(page,0);
  await button(page,"الحصاد").tap();
  await button(page,"مراجعة الخطوات").tap();
  const meter=page.locator(".review").getByRole("meter");
  await expect(meter).toHaveAttribute("aria-valuenow","40");
  await button(page,"لم تُنفّذ").tap();
  await expect(page.getByText("لم تُنفّذ ١")).toBeVisible();
  await expect(meter).toHaveAttribute("aria-valuenow","40");
  await button(page,"لوحتي").tap();
  await expect(page.getByText("لا توجد خطوة مجدولة أخرى")).toBeVisible();
});
