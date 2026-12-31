import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const home = "http://localhost:4186/VIMA/";
const button = (page:Page,name:string)=>page.getByRole("button",{name,exact:true});
async function start(page:Page, ar=true) {
  await page.clock.setFixedTime(new Date("2031-06-01T10:00:00+03:00"));
  await page.goto(home);
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
}
async function add(page:Page,goal:string,time:string,{ar=true,dream="",date="2031-06-01",photo=undefined as Buffer|undefined}={}) {
  await button(page,ar?"إضافة":"Add").tap();
  await page.locator("#goal").fill(goal);
  if(dream) {
    await button(page,"ربط بحلم").tap();
    await page.getByLabel("اسم الحلم",{exact:true}).fill(dream);
  }
  await page.locator("#action").fill((ar?"جلسة ":"Session ")+time);
  await page.locator("#date").fill(date);
  await page.locator("#time").fill(time);
  if(photo) {
    const chooser=page.waitForEvent("filechooser");
    await button(page,ar?"المعرض":"Gallery").tap();
    await (await chooser).setFiles({name:"sky.png",mimeType:"image/png",buffer:photo});
    await button(page,ar?"استخدام الصورة":"Use photo").tap();
  }
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

test("today separates a pinned dream from the next public step and masks it offline",async({page,context})=>{
  await start(page);
  await add(page,"CEDAR","17:00",{photo:Buffer.from(await page.screenshot())});
  await add(page,"IRIS","11:30");
  const cover=page.getByRole("region",{name:"غلاف اليوم"});
  await expect(cover).toContainText("IRIS");
  await page.getByRole("button",{name:/CEDAR/}).tap();
  await button(page,"تثبيت على غلاف اليوم").tap();
  await expect(button(page,"إلغاء التثبيت")).toBeVisible();
  await button(page,"إغلاق").tap();
  await expect(cover).toContainText("CEDAR");
  await expect(cover).not.toContainText("11:30");
  await expect(page.locator(".step-card").first()).toContainText("IRIS");
  await context.setOffline(true);
  await page.reload();
  await expect(cover.getByRole("img")).toBeVisible();
  await button(page,"فتح لوحتي").tap();
  await page.getByRole("button",{name:/CEDAR/}).tap();
  await button(page,"جعل الحلم خاصًا").tap();
  await button(page,"تأكيد الإخفاء").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(cover).toContainText("IRIS");
  await expect(page.locator("img")).toHaveCount(0);
  expect(await page.locator("body").ariaSnapshot()).not.toContain("CEDAR");
});

test("failed pin retries, unpin persists and completion never invents a task",async({page})=>{
  await start(page);
  await add(page,"Water","09:00");
  await add(page,"Music","11:30");
  const cover=page.locator(".day-cover");
  await expect(cover).toContainText("Music");
  await expect(page.getByText("بانتظار المراجعة",{exact:true})).toBeVisible();
  await page.getByRole("button",{name:/Water/}).tap();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value){
      IDBObjectStore.prototype.put=put;
      const result=put.call(this,value);
      result.onsuccess=()=>this.transaction.abort();
      return result;
    };
  });
  const pin=button(page,"تثبيت على غلاف اليوم");
  await pin.tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(cover).toContainText("Music");
  await pin.tap();
  await expect(cover).toContainText("Water");
  await button(page,"إلغاء التثبيت").tap();
  await expect(pin).toBeVisible();
  await page.reload();
  await expect(cover).toContainText("Music");
  await button(page,"أنجزت").last().tap();
  await expect(cover).toContainText("راجع ما أنجزته");
  await button(page,"أنجزت").tap();
  await expect(cover).toContainText("اكتملت خطوات اليوم");
  await button(page,"تراجع").first().tap();
  await expect(cover).toContainText("Water");
});

for(const lang of ["ar","en"]) for(const colorScheme of ["light","dark"] as const) {
  test.describe(lang+" "+colorScheme,()=>{
    test.use({locale:lang,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("today cover in bright and dark scenes",async({page},info)=>{
      test.setTimeout(80000);
      const ar = lang==="ar";
      const shot = async(name:string)=>{
        await page.evaluate(()=>document.fonts.ready);
        await expect.poll(()=>page.evaluate(()=>Array.from(document.images).every(img=>img.complete && img.naturalWidth>0))).toBe(true);
        await page.screenshot({path:info.outputPath(name+".png")});
        const audit = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        expect(await page.evaluate(()=>document.body.scrollWidth <= innerWidth+1)).toBe(true);
      };
      await page.setViewportSize({width:375,height:812});

      await page.goto("about:blank");
      const solid=async(color:string)=>{
        await page.setContent('<body style="background:'+color+'"></body>');
        return page.screenshot({clip:{x:0,y:0,width:375,height:250}});
      };
      const bright=await solid("#ffffff"), dark=await solid("#010101");
      await start(page,ar);
      await add(page,"Future","11:30",{ar,date:"2031-06-03"});
      await button(page,ar?"اليوم":"Today").tap();
      await expect(page.locator(".day-cover")).toContainText(ar?"يوم هادئ":"quiet day");
      await expect(page.locator(".step-card")).toHaveCount(0);
      await shot("rest");
      const title=ar?"رحلتي الأولى":"First journey";
      await add(page,title,"16:00",{ar});
      await shot("text");
      await add(page,ar?"مهارات التصوير":"Photography","13:00",{ar,photo:dark});
      await shot("dark");
      await add(page,ar?"مكتبة المنزل":"Home library","11:00",{ar,photo:bright});
      await expect(page.locator(".day-cover img")).toBeVisible();
      await shot("bright");
      await page.getByRole("button",{name:ar?/رحلتي الأولى/:/First journey/}).tap();
      await button(page,ar?"تثبيت على غلاف اليوم":"Pin to today’s cover").tap();
      await expect(button(page,ar?"إلغاء التثبيت":"Unpin")).toBeVisible();
      await shot("pin");
      await button(page,ar?"إغلاق":"Close").tap();
      await button(page,ar?"اللغة والمظهر":"Language and appearance").tap();
      await page.getByRole("radio",{name:ar?"برقوقي":"Plum"}).check();
      await button(page,ar?"حفظ التفضيلات":"Save preferences").tap();
      await page.setViewportSize({width:320,height:640});
      await page.addStyleTag({content:":root{font-size:200%}"});
      await page.evaluate(()=>window.scrollTo(0,0));
      await shot("zoom");
      await button(page,ar?"فتح لوحتي":"Open my board").tap();
      await expect(page.getByText("Future",{exact:true})).toBeVisible();
    });
  });
}
test("pin belongs to the dream when a member moves away",async({page})=>{
  await start(page);
  await add(page,"Piano","14:00",{dream:"Music"});
  await add(page,"Flute","16:00",{dream:"Music"});
  await page.getByRole("button",{name:/Piano/}).tap();
  await button(page,"تثبيت على غلاف اليوم").tap();
  await expect(button(page,"إلغاء التثبيت")).toBeVisible();
  await button(page,"تعديل الخطوة").tap();
  await page.getByLabel("اسم الحلم",{exact:true}).fill("Perform");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".day-cover")).toContainText("Music");
  await expect(page.locator(".day-cover")).toContainText("الحلم المثبّت");
});

test("review priority is named once and rest overrides a future pin at midnight",async({page})=>{
  await start(page);
  await add(page,"First","08:00");
  await add(page,"Second","09:00");
  await expect(page.getByRole("button",{name:/أولوية المراجعة.*Second/})).toHaveCount(1);
  await add(page,"Future","10:30",{date:"2031-06-03"});
  await page.getByRole("button",{name:/Future/}).tap();
  await button(page,"تثبيت على غلاف اليوم").tap();
  await expect(button(page,"إلغاء التثبيت")).toBeVisible();
  await button(page,"إغلاق").tap();
  await button(page,"اليوم").tap();
  await expect(page.locator(".day-cover")).toContainText("Future");
  await page.clock.setFixedTime(new Date("2031-06-02T00:01:00+03:00"));
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".day-cover")).toContainText("يوم هادئ");
  await expect(page.locator(".step-card")).toHaveCount(0);
  await button(page,"إضافة").tap();
  await expect(page.locator("#goal")).toBeVisible();
});
