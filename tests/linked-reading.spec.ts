import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const title="Little Women";
const reading=(page:Page)=>page.locator(".step-card").filter({hasText:title}).first();
const goal=(page:Page)=>page.locator(".step-card").filter({hasText:"Vocabulary"}).first();
const editor=(page:Page)=>reading(page).locator(".language-link");
async function setup(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill("My English");
  await page.locator("#action").fill("Vocabulary");
  await page.locator("#date").fill("2031-06-01");
  await page.locator("#time").fill("10:00");
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,ar?"إضافة":"Add").tap();
  await button(page,ar?"قراءة كتب":"Read books").tap();
  await button(page,ar?"اختيار العناوين":"Choose titles").tap();
  await field(page,title).check();
  await button(page,ar?"حفظ هدف القراءة":"Save reading goal").tap();
  await expect(reading(page)).toContainText(ar?"٣٠ دقيقة":"30 min");
  await reading(page).getByRole("button",{name:ar?"أنجزت":"Done",exact:true}).tap();
  await expect(reading(page).locator(".finished")).toBeVisible();
}
async function link(page:Page,ar=true){
  await editor(page).getByRole("button",{name:ar?"ربط بهدف اللغة":"Link to a language goal"}).tap({timeout:3500});
  await field(page,ar?"هدف اللغة":"Language goal").selectOption({label:"My English · Vocabulary"});
  await field(page,ar?"عدد الكلمات المراجَعة":"Words reviewed").fill("٥");
}
test("pages stay in the book; five words on the chosen goal and just thirty minutes offline",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await reading(page).locator(".entry").tap();
  await button(page,"بدء "+title).tap();
  const last=field(page,"آخر صفحة أتممتها");
  await last.fill("40");
  await button(page,"حفظ البداية").tap();
  await button(page,"تحديث الصفحات "+title).tap();
  await last.fill("55");
  await button(page,"حفظ التقدّم").tap();
  await expect(page.locator(".edition")).toContainText("صفحات جديدة في الفترة · ١٥");
  await button(page,"إغلاق").tap();
  await expect(goal(page).locator(".language-total")).toHaveCount(0);
  await expect(goal(page)).not.toContainText("صفحات");
  await link(page);
  await button(page,"حفظ الربط").tap();
  await expect(goal(page)).toContainText("كلمات راجعتها أثناء القراءة · ٥");
  await expect(goal(page).locator(".finished")).toHaveCount(0);
  await expect(reading(page)).toContainText("وقت القراءة في هذا اليوم · ٣٠ دقيقة");
  await page.reload();
  await button(page,"التقويم").tap();
  await expect(goal(page)).toContainText("كلمات راجعتها أثناء القراءة · ٥");
  await expect(page.locator(".step-card")).toHaveCount(2);
  await expect(page.locator(".finished")).toHaveCount(1);
  await expect(reading(page)).toContainText("وقت القراءة في هذا اليوم · ٣٠ دقيقة");
  await reading(page).locator(".entry").tap();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","55");
});

async function save(page:Page){
  await link(page);
  await button(page,"حفظ الربط").tap();
  await expect(goal(page).locator(".language-total")).toContainText("٥");
}
test("cancel, correct, unlink and undo completion independently",async({page})=>{
  await setup(page);
  await link(page);
  await editor(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await expect(goal(page).locator(".language-total")).toHaveCount(0);
  await save(page);
  await button(page,"تعديل الربط").tap();
  await field(page,"عدد الكلمات المراجَعة").fill("۷");
  await button(page,"حفظ الربط").tap();
  await expect(goal(page).locator(".language-total")).toHaveText("كلمات راجعتها أثناء القراءة · ٧");
  await button(page,"تعديل الربط").tap();
  await button(page,"إلغاء الربط").tap();
  await expect(goal(page).locator(".language-total")).toHaveCount(0);
  await expect(reading(page).locator(".finished")).toHaveCount(1);
  await save(page);
  await reading(page).getByRole("button",{name:"تراجع",exact:true}).tap();
  await expect(goal(page).locator(".language-total")).toHaveCount(0);
  await reading(page).getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(editor(page)).toBeVisible();
  await expect(goal(page).locator(".language-total")).toHaveCount(0);
});
test("two reading occurrences performed today count twice, not once per goal",async({page})=>{
  await setup(page);
  await save(page);
  await button(page,"الأسبوع التالي").tap();
  await reading(page).getByRole("button",{name:"أنجزت",exact:true}).tap();
  await link(page);
  await button(page,"حفظ الربط").tap();
  await expect(editor(page)).toContainText("حُفظت نتيجة اللغة");
  await expect(editor(page)).toContainText("وقت القراءة في هذا اليوم · ٦٠ دقيقة");
  await button(page,"الأسبوع السابق").tap();
  await expect(goal(page).locator(".language-total")).toHaveText("كلمات راجعتها أثناء القراءة · ١٠");
  await expect(editor(page)).toContainText("وقت القراءة في هذا اليوم · ٦٠ دقيقة");
  await button(page,"الحصاد").tap();
  await expect(page.locator(".step-card")).toHaveCount(2);
});
test("failed write keeps the draft and retry creates only one entry",async({page})=>{
  await setup(page);
  await link(page);
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  await button(page,"حفظ الربط").tap();
  await expect(editor(page).getByRole("alert")).toContainText("تعذّر");
  await expect(field(page,"عدد الكلمات المراجَعة")).toHaveValue("٥");
  await expect(goal(page).locator(".language-total")).toHaveCount(0);
  await button(page,"حفظ الربط").tap();
  await expect(goal(page).locator(".language-total")).toHaveText("كلمات راجعتها أثناء القراءة · ٥");
});
test("a stale editor cannot replace another tab's result",async({page,context})=>{
  await setup(page);
  await link(page);
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"التقويم").tap();
  await link(other);
  await field(other,"عدد الكلمات المراجَعة").fill("9");
  await button(other,"حفظ الربط").tap();
  await expect(goal(other).locator(".language-total")).toContainText("٩");
  await button(page,"حفظ الربط").tap();
  await expect(editor(page).getByRole("alert")).toContainText("تغيّرت");
  await page.reload();
  await button(page,"التقويم").tap();
  await expect(goal(page).locator(".language-total")).toHaveText("كلمات راجعتها أثناء القراءة · ٩");
});
test("hiding the language goal masks the target on the public reading session",async({page})=>{
  await setup(page);
  await save(page);
  await goal(page).locator(".entry").tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await button(page,"التقويم").tap();
  await expect(editor(page)).toContainText("الهدف المرتبط غير متاح");
  await button(page,"تعديل الربط").tap();
  await expect(page.locator("body")).not.toContainText("Vocabulary");
  await expect(page.locator("body")).not.toContainText("My English");
  await button(page,"إلغاء الربط").tap();
  await expect(editor(page)).toContainText("أُلغي الربط");
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("link controls, errors and summary at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",form=editor(page);
      await setup(page,ar);
      const audit=async(name:string)=>{
        await form.screenshot({path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".language-link,.language-total")
          .withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button,input,select").all())await target.tap({trial:true,timeout:10000});
      };
      await link(page,ar);
      await audit("editor");
      const save=button(page,ar?"حفظ الربط":"Save link");
      const input=field(page,ar?"عدد الكلمات المراجَعة":"Words reviewed");
      for(const bad of ["0","-1","2.5",""]){
        await input.fill(bad);
        await save.tap();
        await expect(form.getByRole("alert")).toBeVisible();
      }
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
      await input.fill("5");
      await save.tap();
      await expect(goal(page).locator(".language-total")).toContainText(ar?"٥":"5");
      await audit("saved");
    });
  });
}

test("two identical goal and action labels can be distinguished by appointment",async({page})=>{
  await setup(page);
  await button(page,"إضافة").tap();
  await page.locator("#goal").fill("My English");
  await page.locator("#action").fill("Vocabulary");
  await page.locator("#date").fill("2031-06-01");
  await page.locator("#time").fill("11:00");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"التقويم").tap();
  await button(page,"ربط بهدف اللغة").tap();
  const select=editor(page).getByRole("combobox");
  const names=await select.locator("option").allTextContents();
  expect(names).toHaveLength(3);
  expect(names[1]).not.toBe(names[2]);
  await select.selectOption({index:2});
  await field(page,"عدد الكلمات المراجَعة").fill("5");
  await button(page,"حفظ الربط").tap();
  await expect(editor(page)).toContainText("Vocabulary");
  await expect(page.locator(".language-total")).toHaveCount(1);
  await expect(page.locator(".step-card").nth(1)).toContainText("كلمات راجعتها أثناء القراءة · ٥");
});
async function hide(page:Page,card:ReturnType<typeof reading>){
  await card.locator(".entry").tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
}
test("keyboard focus when there is no public goal to link",async({page})=>{
  await setup(page);
  await hide(page,goal(page));
  await button(page,"التقويم").tap();
  const trigger=button(page,"ربط بهدف اللغة");
  await trigger.press("Enter");
  const cancel=editor(page).getByRole("button",{name:"إلغاء",exact:true});
  await expect(cancel).toBeFocused();
  await expect(cancel).toHaveAccessibleDescription(/أضف هدف اللغة/);
  await cancel.press("Enter");
  await expect(trigger).toBeFocused();
});
test("private links synchronize across tabs and stay off public cards",async({page,context})=>{
  await setup(page);
  await hide(page,goal(page));
  await button(page,"التقويم").tap();
  await hide(page,reading(page));
  await button(page,"لوحتي").tap();
  await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص ٢").tap();
  const other=await context.newPage();
  await other.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await other.goto("http://localhost:4186/VIMA/");
  await button(other,"لوحتي").tap();
  await button(other,"الأحلام الخاصة").tap();
  await button(other,"فتح الحلم الخاص ١").tap();
  await link(page);
  await button(page,"حفظ الربط").tap();
  await expect(editor(page)).toContainText("حُفظت نتيجة اللغة");
  await expect(goal(other).locator(".language-total")).toContainText("٥");
  await button(page,"إغلاق").tap();
  await expect(page.locator("body")).not.toContainText("My English");
  await expect(page.locator("body")).not.toContainText(title);
});
