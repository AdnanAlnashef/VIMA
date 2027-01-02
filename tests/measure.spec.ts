import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
async function start(page:Page, ar=true){
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill(ar?"إطلاق مشروعي":"Launch my project");
  await page.locator("#action").fill(ar?"مراجعة الخطة":"Review the plan");
}

test("four choices preserve drafts and only the selected measurement is saved",async({page})=>{
  await start(page);
  await field(page,"تاريخ بدء العمل على الهدف").fill("2040-05-12");
  await expect(button(page,"إنجاز واحد")).toHaveAttribute("aria-pressed","true");
  await button(page,"كمية").tap();
  await field(page,"اسم القياس").fill("القراءة");
  await field(page,"الوحدة").fill("كتاب");
  await field(page,"الكمية المنجزة").fill("2");
  await button(page,"تكرار أسبوعي").tap();
  await expect(field(page,"تاريخ بدء التكرار الأسبوعي")).toHaveValue("2040-05-12");
  await button(page,"الأحد").tap();
  await button(page,"مراحل").tap();
  await expect(field(page,"تاريخ بدء العمل على الهدف")).toHaveValue("2040-05-12");
  await button(page,"تكرار أسبوعي").tap();
  await expect(button(page,"الأحد")).toHaveAttribute("aria-pressed","true");
  await button(page,"كمية").tap();
  await expect(field(page,"الوحدة")).toHaveValue("كتاب");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByText("2 كتاب",{exact:true})).toBeVisible();
  await button(page,"التقويم").tap();
  await expect(button(page,"الأسبوع التالي")).toHaveCount(0);
});

async function project(page:Page, ar=true){
  await start(page,ar);
  await button(page,ar?"مراحل":"Stages").tap();
  await field(page,ar?"المرحلة 1":"Stage 1").fill(ar?"التصميم":"Design",{timeout:3000});
  await field(page,ar?"المرحلة 2":"Stage 2").fill(ar?"التنفيذ":"Build");
  await button(page,ar?"إضافة مرحلة":"Add stage").tap();
  await field(page,ar?"المرحلة 3":"Stage 3").fill(ar?"الإطلاق":"Launch");
}
test("a stage closes independently of other stages and step completion offline",async({page,context})=>{
  await project(page);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"إتمام التنفيذ").tap();
  await expect(page.getByText("مكتملة 1 · متبقية 2")).toBeVisible();
  await expect(button(page,"إتمام التصميم")).toBeVisible();
  await expect(button(page,"إتمام الإطلاق")).toBeVisible();
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByText("مكتملة 1 · متبقية 2")).toBeVisible();
  await expect(page.getByRole("meter")).toHaveCount(0);
  await button(page,"إعادة فتح التنفيذ").tap();
  await expect(page.getByText("مكتملة 0 · متبقية 3")).toBeVisible();
  await expect(button(page,"تراجع")).toBeVisible();
});

test("getting a passport requires its own confirmation even after completing the step",async({page})=>{
  await start(page);
  await page.locator("#goal").fill("استخراج جواز");
  await page.locator("#action").fill("تقديم الطلب");
  await button(page,"إنجاز واحد").tap();
  await button(page,"حفظ الخطوة").tap();
  await button(page,"أنجزت").tap();
  await expect(button(page,"تراجع")).toBeVisible();
  await button(page,"لوحتي").tap();
  await button(page,"تأكيد تحقّق الهدف").tap({timeout:3000});
  await expect(button(page,"التراجع عن تحقّق الهدف")).toBeVisible();
  await button(page,"تراجع").tap();
  await expect(button(page,"أنجزت")).toBeVisible();
  await page.reload();
  await button(page,"لوحتي").tap();
  await button(page,"التراجع عن تحقّق الهدف").tap();
  await expect(button(page,"تأكيد تحقّق الهدف")).toBeVisible();
  await expect(button(page,"أنجزت")).toBeVisible();
});

async function edit(page:Page){
  await page.getByRole("button",{name:/مراجعة الخطة/}).first().tap();
  await button(page,"تعديل الخطوة").tap();
}

test("change preview explains history, cancel is safe and switching back restores stages",async({page})=>{
  await project(page);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"إتمام التنفيذ").tap();
  await expect(button(page,"إعادة فتح التنفيذ")).toBeVisible();
  await edit(page);
  await button(page,"إنجاز واحد").tap();
  const impact=page.getByRole("region",{name:"أثر تغيير القياس"});
  await expect(impact).toContainText("مكتملة 1 · متبقية 2");
  await expect(impact).toContainText("الخطوة");
  await button(page,"إلغاء").tap();
  await button(page,"إغلاق").tap();
  await expect(button(page,"إعادة فتح التنفيذ")).toBeVisible();
  await edit(page);
  await button(page,"إنجاز واحد").tap();
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await edit(page);
  await button(page,"مراحل").tap();
  await expect(field(page,"المرحلة 2")).toHaveValue("التنفيذ");
  await button(page,"حفظ التعديل").tap();
  await expect(button(page,"إعادة فتح التنفيذ")).toBeVisible();
  await expect(button(page,"أنجزت")).toBeVisible();
});

test("failed stage confirmation changes nothing and retry changes just that stage",async({page})=>{
  await project(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(button(page,"إتمام التنفيذ")).toBeVisible();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value){
      IDBObjectStore.prototype.put=put;
      const request=put.call(this,value);
      request.addEventListener("success",()=>this.transaction.abort());
      return request;
    };
  });
  await button(page,"إتمام التنفيذ").tap();
  await expect(page.getByRole("alert")).toContainText("تعذّر");
  await expect(page.getByText("مكتملة 0 · متبقية 3")).toBeVisible();
  await button(page,"إتمام التنفيذ").tap();
  await expect(page.getByText("مكتملة 1 · متبقية 2")).toBeVisible();
});

test("a stale editor cannot erase a stage confirmed in another window",async({page,context})=>{
  await project(page);
  await button(page,"حفظ الخطوة").tap();
  await edit(page);
  await button(page,"إنجاز واحد").tap();
  const other=await context.newPage();
  await other.goto(page.url());
  await button(other,"إتمام التصميم").tap();
  await expect(button(other,"إعادة فتح التصميم")).toBeVisible();
  await page.bringToFront();
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("alert")).toContainText("نافذة أخرى");
  await page.reload();
  await expect(button(page,"إعادة فتح التصميم")).toBeVisible();
});

test("private stages are only announced inside the private dream",async({page})=>{
  await project(page);
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"لوحتي").tap();
  expect(await page.locator("body").ariaSnapshot()).not.toContain("التنفيذ");
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص 1").tap();
  await button(page,"إتمام التنفيذ").tap();
  await expect(button(page,"إعادة فتح التنفيذ")).toBeVisible();
  await button(page,"إغلاق").tap();
  expect(await page.locator("body").ariaSnapshot()).not.toContain("التنفيذ");
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("measurement picker and stage actions at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=lang==="ar";
      await page.setViewportSize({width:375,height:1100});
      const shot=async(selector:string,name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await page.locator(selector).screenshot({path:info.outputPath(name+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
        const audit=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await project(page,ar);
      await shot(".method","choice");
      await field(page,ar?"المرحلة 2":"Stage 2").fill(" ");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await expect(page.getByRole("alert")).toBeVisible();
      await shot(".stage-fields","error");
      await field(page,ar?"المرحلة 2":"Stage 2").fill(ar?"التنفيذ":"Build");
      await button(page,ar?"حفظ الخطوة":"Save step").tap();
      await button(page,ar?"إتمام التنفيذ":"Complete Build").tap();
      await expect(button(page,ar?"إعادة فتح التنفيذ":"Reopen Build")).toBeVisible();
      await shot(".stage-list","stages");
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum",exact:true}).check();
      await page.getByRole("radio",{name:ar?"ثنائي اللون":"Two-tone",exact:true}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await page.setViewportSize({width:320,height:1250});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await shot(".stage-list","zoom");
      await page.getByRole("button",{name:ar?/مراجعة الخطة/:/Review the plan/}).first().tap();
      await button(page,ar?"تعديل الخطوة":"Edit step").tap();
      await button(page,ar?"إنجاز واحد":"One outcome").tap();
      await shot("dialog .method","large");
      await shot(".impact-method","impact");
    });
  });
}

test("removing an open stage previews the new remaining count before saving",async({page})=>{
  await project(page);
  await button(page,"حفظ الخطوة").tap();
  await button(page,"إتمام التنفيذ").tap();
  await expect(button(page,"إعادة فتح التنفيذ")).toBeVisible();
  await edit(page);
  await button(page,"إزالة المرحلة 3").tap();
  await expect(page.getByRole("region",{name:"أثر تغيير القياس"})).toContainText("مكتملة 1 · متبقية 1");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByText("مكتملة 1 · متبقية 1",{exact:true})).toBeVisible();
  await expect(button(page,"إعادة فتح التنفيذ")).toBeVisible();
});
