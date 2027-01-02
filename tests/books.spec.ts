import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const form=(page:Page)=>page.locator("form.books");
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"قراءة كتب":"Read books").tap({timeout:5000});
}
async function pick(page:Page){
  await button(page,"اختيار العناوين").tap();
  await form(page).getByLabel("كليلة ودمنة",{exact:true}).check();
  await field(page,"عنوان جديد").fill("رحلة في الفضاء");
  await button(page,"إضافة إلى مكتبتي").tap();
}
test("two titles out of six remain open after a session and are reusable offline",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await expect(page.locator("#goal")).not.toBeVisible();
  await expect(form(page)).not.toContainText("الدخل");
  await pick(page);
  await expect(form(page)).toContainText("عناوين مفتوحة · 4");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  const card=page.locator(".step-card").first();
  await expect(card).toContainText("كليلة ودمنة");
  await card.getByRole("button",{name:"أنجزت",exact:true}).tap();
  await expect(card.locator(".finished")).toBeVisible();
  await expect(card).toContainText("كتب منتهية · 0 من 6");
  await page.reload();
  await button(page,"إضافة").tap();
  await button(page,"قراءة كتب").tap();
  await button(page,"اختيار العناوين").tap();
  await form(page).getByLabel("رحلة في الفضاء",{exact:true}).check();
  await expect(form(page)).toContainText("عناوين مفتوحة · 5");
});
test("custom days end on the selected date and the reading list can be edited",async({page})=>{
  await open(page);
  await pick(page);
  await field(page,"نهاية القراءة").fill("2031-06-03");
  await button(page,"الثلاثاء").tap();
  await button(page,"تخصيص الثلاثاء").tap();
  await field(page,"وقت الثلاثاء").fill("15:30");
  await field(page,"دقائق الثلاثاء").fill("45");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await expect(page.locator(".step-card")).toHaveCount(2);
  await expect(page.locator(".step-card").last()).toContainText("45 دقيقة");
  await button(page,"الأسبوع التالي").tap();
  await expect(page.locator(".step-card")).toHaveCount(0);
  await button(page,"الأسبوع السابق").tap();
  await page.locator(".entry").first().tap();
  await button(page,"تعديل الخطوة").tap();
  await field(page,"عدد الكتب").fill("٨");
  await button(page,"حفظ التعديل").tap();
  await expect(page.locator(".step-card").first()).toContainText("كتب منتهية · 0 من 8");
});
test("duplicate titles are not counted and the target cannot be smaller than the selection",async({page})=>{
  await open(page);
  await pick(page);
  await field(page,"عنوان جديد").fill("  رحلة  في الفضاء ");
  await button(page,"إضافة إلى مكتبتي").tap();
  await expect(form(page).getByRole("alert")).toContainText("موجود");
  await field(page,"عدد الكتب").fill("1");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(form(page).getByRole("alert")).toContainText("العناوين");
});
test("switching templates preserves the custom draft",async({page})=>{
  await open(page);
  await button(page,"العودة للهدف المخصّص").tap();
  await page.locator("#goal").fill("هدف آخر");
  await button(page,"قراءة كتب").tap();
  await button(page,"العودة للهدف المخصّص").tap();
  await expect(page.locator("#goal")).toHaveValue("هدف آخر");
});
test("corrupt availability never authorizes a booking",async({page})=>{
  await open(page);
  await page.evaluate(()=>localStorage.setItem("vima.availability.v1","{"));
  await button(page,"حفظ هدف القراءة").tap();
  await expect(form(page).getByRole("alert")).toBeVisible();
  await page.evaluate(()=>localStorage.removeItem("vima.availability.v1"));
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
});
test("a break covering the last session has no later session",async({page})=>{
  await open(page);
  await field(page,"نهاية القراءة").fill("2031-06-01");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"تخفيف نشاط أو إيقافه").tap();
  await page.getByRole("combobox",{name:"النشاط",exact:true}).selectOption("1");
  await field(page,"نهاية التوقّف").fill("2031-06-01");
  await button(page,"معاينة الجلسات").tap();
  await expect(page.locator(".break-slots button")).toHaveCount(1);
  await expect(page.locator(".activity-break")).not.toContainText("أول جلسة بعد الفترة");
});
test("failed library write keeps the title for retry and a saved title survives cancelling the goal",async({page})=>{
  await open(page);
  await button(page,"اختيار العناوين").tap();
  await field(page,"عنوان جديد").fill("كتاب تجريبي");
  await page.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="vima.books.v1"){Storage.prototype.setItem=write;throw Error("quota");}
      write.call(this,key,value);
    };
  });
  await button(page,"إضافة إلى مكتبتي").tap();
  await expect(form(page).getByRole("alert")).toContainText("المكتبة");
  await expect(field(page,"عنوان جديد")).toHaveValue("كتاب تجريبي");
  await button(page,"إضافة إلى مكتبتي").tap();
  await expect(form(page).getByLabel("كتاب تجريبي")).toBeChecked();
  await button(page,"العودة للهدف المخصّص").tap();
  await button(page,"قراءة كتب").tap();
  await button(page,"اختيار العناوين").tap();
  await expect(form(page).getByLabel("كتاب تجريبي")).not.toBeChecked();
});
test("shared time is reserved only inside the reading period",async({page})=>{
  await open(page);
  await field(page,"نهاية القراءة").fill("2031-06-07");
  await button(page,"توزيع الوقت").tap();
  await button(page,"إضافة فترة").tap();
  await field(page,"من الساعة").fill("10:00");
  await field(page,"إلى الساعة").fill("11:00");
  await button(page,"تكرار كل أسبوع").tap();
  await button(page,"حفظ الفترة").tap();
  await page.locator(".gap-row button").tap();
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await button(page,"إضافة").tap();
  await button(page,"قراءة كتب").tap();
  await field(page,"وقت القراءة").fill("10:00");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(form(page).getByRole("alert")).toContainText("يتعارض");
  await field(page,"بداية القراءة").fill("2031-06-08");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("reading template and library at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar",area=form(page);
      await open(page,ar);
      const audit=async(name:string)=>{
        await area.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await area.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include("form.books").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await area.locator("button,input").all())await target.tap({trial:true,timeout:10000});
      };
      await audit("phone");
      await button(page,ar?"اختيار العناوين":"Choose titles").tap();
      await area.getByLabel("Little Women").check();
      await field(page,ar?"عنوان جديد":"New title").fill(ar?"رحلة في الفضاء":"Journey into Space");
      await button(page,ar?"إضافة إلى مكتبتي":"Add to my library").tap();
      await audit("library");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
    });
  });
}
test("Android receives the reading title and duration within the chosen period only",async({page})=>{
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,events:()=>"[]",
    sync:(s:string)=>{localStorage.setItem("projection",s);return true;}
  }}));
  await open(page);
  await pick(page);
  await field(page,"نهاية القراءة").fill("2031-06-07");
  await button(page,"حفظ هدف القراءة").tap();
  await expect(page.locator(".saved")).toBeVisible();
  const projection=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("projection")!).items);
  await expect.poll(projection).toEqual([expect.objectContaining({key:"1|2031-06-01|18:00",body:"كليلة ودمنة · 30 دقيقة"})]);
});