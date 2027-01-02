import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function period(page:Page,from:string,to:string,busy=false,ar=true){
  await button(page,ar?"إضافة فترة":"Add period").tap();
  if(busy) await button(page,ar?"التزام ثابت":"Fixed commitment").tap();
  await field(page,ar?"من الساعة":"From").fill(from);
  await field(page,ar?"إلى الساعة":"Until").fill(to);
  await button(page,ar?"حفظ الفترة":"Save period").tap();
}
test("shared time merges overlaps and subtracts a commitment offline",async({page,context})=>{
  await open(page);
  await button(page,"التقويم").tap();
  await button(page,"توزيع الوقت").tap({timeout:3000});
  await period(page,"10:00","12:00");
  await period(page,"11:00","13:00");
  await period(page,"11:00","11:30",true);
  await expect(page.getByText("المتاح ١٥٠ دقيقة")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await button(page,"التقويم").tap();
  await button(page,"توزيع الوقت").tap();
  await expect(page.getByText("المتاح ١٥٠ دقيقة")).toBeVisible();
});

async function goal(page:Page,name:string){
  await page.locator("#goal").fill(name);
  await page.locator("#action").fill("جلسة "+name);
  await page.locator("#date").fill("2031-06-01");
  await button(page,"توزيع الوقت").tap({timeout:3000});
}
test("a booked hour is unavailable to the next goal until moved",async({page})=>{
  await open(page);
  await goal(page,"الرسم");
  await period(page,"10:00","12:00");
  await page.locator(".free-list button").first().tap();
  await expect(page.locator("#time")).toHaveValue("10:00");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved[role=status]")).toBeVisible();
  await button(page,"إضافة").tap();
  await goal(page,"القراءة");
  await expect(page.getByText("المتاح ٦٠ دقيقة")).toBeVisible();
  await expect(page.locator(".free-list button")).toHaveCount(1);
  await page.locator(".free-list button").tap();
  await expect(page.locator("#time")).toHaveValue("11:00");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved[role=status]")).toBeVisible();
  await button(page,"التقويم").tap();
  await button(page,"توزيع الوقت").tap();
  await expect(page.getByText("المتاح ٠ دقيقة")).toBeVisible();
  await button(page,"تفاصيل التوقيت").first().tap();
  await button(page,"نقل الموعد").tap();
  await field(page,"الوقت الجديد").fill("15:00");
  await button(page,"تأكيد نقل الموعد").tap();
  await expect(page.getByText("المتاح ٦٠ دقيقة")).toBeVisible();
  await expect(page.locator(".free-list")).toContainText("١٠:٠٠ ص");
});

test("weekly choices keep Friday independent and reserve only the chosen duration",async({page})=>{
  await open(page);
  await goal(page,"المشي");
  await button(page,"تكرار أسبوعي").tap();
  await button(page,"الجمعة").tap();
  await button(page,"تخصيص الجمعة").tap();
  await field(page,"وقت الجمعة").fill("08:00");
  await field(page,"دقائق الجمعة").fill("45");
  await button(page,"إضافة فترة").tap();
  await field(page,"من الساعة").fill("10:00");
  await field(page,"إلى الساعة").fill("12:00");
  await button(page,"تكرار كل أسبوع").tap();
  await button(page,"حفظ الفترة").tap();
  await field(page,"مدة الحجز بالدقائق").fill("60");
  await page.locator(".free-list button").tap();
  await expect(button(page,"الأحد")).toHaveAttribute("aria-pressed","true");
  await expect(field(page,"دقائق الجمعة")).toHaveValue("45");
  await expect(field(page,"وقت الجمعة")).toHaveValue("08:00");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByText("١٠٥ دقيقة",{exact:true})).toBeVisible();
  await button(page,"توزيع الوقت").tap();
  await field(page,"يوم التخطيط").fill("2031-06-08");
  await expect(page.getByText("المتاح ٦٠ دقيقة")).toBeVisible();
});

test("a stale window cannot book a suggested hour twice",async({page,context})=>{
  await open(page);
  await goal(page,"الرسم");
  await period(page,"10:00","12:00");
  await page.locator(".free-list button").tap();
  const other=await context.newPage();
  await open(other);
  await goal(other,"القراءة");
  await other.locator(".free-list button").tap();
  await button(other,"حفظ الخطوة").tap();
  await expect(other.getByRole("status")).toBeVisible();
  await page.bringToFront();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("لم يعد");
  await expect(page.locator("#goal")).toHaveValue("الرسم");
  await expect(page.getByText("المتاح ٦٠ دقيقة")).toBeVisible();
});

test("period write failure keeps inputs, deletion is reversible",async({page})=>{
  await open(page);
  await goal(page,"الرسم");
  await page.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key!=="vima.availability.v1")return write.call(this,key,value);
      Storage.prototype.setItem=write;
      throw new DOMException("Full","QuotaExceededError");
    };
  });
  await period(page,"10:00","11:30");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(field(page,"إلى الساعة")).toHaveValue("11:30");
  await button(page,"حفظ الفترة").tap();
  await expect(page.getByText("المتاح ٩٠ دقيقة")).toBeVisible();
  await page.locator(".period-row button").tap();
  await expect(page.getByText("المتاح ٠ دقيقة")).toBeVisible();
  await button(page,"استعادة الفترة").tap({timeout:3000});
  await expect(page.getByText("المتاح ٩٠ دقيقة")).toBeVisible();
});

test("private overnight appointments block only the remaining minutes",async({page})=>{
  await open(page);
  await goal(page,"خاص");
  await page.locator("#time").fill("23:40");
  await page.getByRole("switch",{name:"حفظ كخاص"}).tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"التقويم").tap();
  await button(page,"توزيع الوقت").tap();
  await field(page,"يوم التخطيط").fill("2031-06-02");
  await period(page,"00:00","01:00");
  await expect(page.getByText("المتاح ٢٠ دقيقة")).toBeVisible();
  await expect(page.locator(".time-allocation:visible").filter({hasText:"خاص"})).toHaveCount(0);
});

for(const locale of ["ar","en"]) for(const colorScheme of ["light","dark"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1});
    test("allocation, errors and slots at phone size and large text",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar";
      await page.setViewportSize({width:375,height:812});
      await open(page,ar);
      await button(page,ar?"توزيع الوقت":"Time allocation").tap();
      const planner=page.locator(".time-allocation:visible");
      const audit=async(name:string)=>{
        await planner.screenshot({path:info.outputPath(name+".png")});
        expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".time-allocation").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await period(page,"10:00","14:00",false,ar);
      await button(page,ar?"إضافة فترة":"Add period").tap();
      await button(page,ar?"التزام ثابت":"Fixed commitment").tap();
      await field(page,ar?"من الساعة":"From").fill("12:00");
      await field(page,ar?"إلى الساعة":"Until").fill("11:00");
      await expect(page.getByRole("alert")).toBeVisible();
      await audit("error");
      await field(page,ar?"إلى الساعة":"Until").fill("13:00");
      await button(page,ar?"حفظ الفترة":"Save period").tap();
      await audit("slots");
      await planner.locator(".free-list button").last().tap();
      await expect(page.locator("#time")).toHaveValue("13:00");
      await expect(planner.getByText(ar?"اختيارك":"Your selection",{exact:true})).toBeVisible();
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
    });
  });
}

test("weekly options exclude a future Sunday already taken by another goal",async({page})=>{
  await open(page);
  await page.locator("#goal").fill("موعد");
  await page.locator("#action").fill("زيارة");
  await page.locator("#date").fill("2031-06-08");
  await page.locator("#time").fill("10:00");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved[role=status]")).toBeVisible();
  await button(page,"إضافة").tap();
  await goal(page,"القراءة");
  await period(page,"10:00","12:00");
  await button(page,"تكرار أسبوعي").tap();
  await expect(page.getByText("المتاح ٦٠ دقيقة")).toBeVisible();
  await page.locator(".free-list button").tap();
  await expect(field(page,"وقت الأحد")).toHaveValue("11:00");
});

test("switching methods keeps a short booking and its save check",async({page})=>{
  await open(page);
  await goal(page,"القراءة");
  await period(page,"10:00","11:00");
  await field(page,"مدة الحجز بالدقائق").fill("15");
  await page.locator(".free-list button").tap();
  await button(page,"تكرار أسبوعي").tap();
  await button(page,"إنجاز واحد").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"التقويم").tap();
  await button(page,"توزيع الوقت").tap();
  await expect(page.getByText("المتاح ٤٥ دقيقة")).toBeVisible();
});

test("typing a booked hour cannot bypass shared availability",async({page})=>{
  await open(page);
  await goal(page,"الرسم");
  await period(page,"10:00","12:00");
  await page.locator(".free-list button").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved[role=status]")).toBeVisible();
  await button(page,"إضافة").tap();
  await goal(page,"القراءة");
  await page.locator("#time").fill("10:30");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("لم يعد");
  await expect(page.locator("#goal")).toHaveValue("القراءة");
  await page.locator(".free-list button").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".saved[role=status]")).toBeVisible();
});

test("a stale edit cannot shorten a booking changed in another window",async({page,context})=>{
  await open(page);
  await goal(page,"الرسم");
  await period(page,"10:00","12:00");
  await field(page,"مدة الحجز بالدقائق").fill("30");
  await page.locator(".free-list button").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  const other=await context.newPage();
  await open(other);
  for(const tab of [page,other]){
    await tab.bringToFront();
    await button(tab,"لوحتي").tap();
    await tab.getByRole("button",{name:/جلسة الرسم/}).first().tap();
    await button(tab,"تعديل الخطوة").tap();
  }
  await button(other,"توزيع الوقت").tap();
  await field(other,"مدة الحجز بالدقائق").fill("60");
  await other.locator(".free-list button").tap();
  await button(other,"حفظ التعديل").tap();
  await expect(other.getByRole("dialog")).toHaveCount(0);
  await page.bringToFront();
  await page.locator("#edit-goal").fill("الخزف");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("alert")).toContainText("نافذة أخرى");
});

test("duplicate free time on Saturday is rejected",async({page})=>{
  await open(page);
  await button(page,"التقويم").tap();
  await button(page,"توزيع الوقت").tap();
  await field(page,"يوم التخطيط").fill("2031-06-07");
  await period(page,"10:00","12:00");
  await period(page,"10:00","12:00");
  await expect(page.locator(".period-row")).toHaveCount(1);
  await expect(page.getByRole("alert")).toContainText("مسجّلة");
  await field(page,"من الساعة").fill("12:00");
  await field(page,"إلى الساعة").fill("14:00");
  await button(page,"حفظ الفترة").tap();
  await expect(page.locator(".period-row")).toHaveCount(2);
});
