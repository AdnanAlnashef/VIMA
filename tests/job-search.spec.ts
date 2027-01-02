import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const links="https://jobs.example/open\nhttps://careers.example/list?q=developer";
const sites=(page:Page,ar=true)=>field(page,ar?"روابط البحث (اختياري)":"Search links (optional)");
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"بحث عن عمل":"Job search").tap();
  await expect(sites(page,ar)).toBeVisible({timeout:2000});
  await sites(page,ar).fill(links);
  await page.locator("#time").fill("08:00");
}
async function save(page:Page,ar=true){
  await button(page,ar?"حفظ الخطوة":"Save step").tap();
  await expect(page.locator(".saved")).toBeVisible();
}
test("AC-068 manual navigation only, never confirms or applies",async({page,context})=>{
  const requests:string[]=[];
  await context.route("https://*.example/**",route=>{
    requests.push(route.request().url());
    return route.fulfill({contentType:"text/html",body:"<title>Selected</title>"});
  });
  await open(page);
  await expect(field(page,"الدخل الشهري")).toHaveCount(0);
  await save(page);
  await expect(page.locator(".job-sites a")).toHaveCount(2);
  expect(requests).toEqual([]);
  const popup=context.waitForEvent("page");
  await page.locator(".job-sites a").last().tap();
  const target=await popup;
  await expect(target).toHaveTitle("Selected");
  expect(requests).toEqual(["https://careers.example/list?q=developer"]);
  await target.close();
  await expect(button(page,"أنجزت")).toBeVisible();
  await context.setOffline(true);
  await page.locator(".job-sites a").first().tap();
  await expect(page.locator(".job-sites [role=alert]")).toBeVisible();
  await expect(button(page,"أنجزت")).toBeVisible();
});

test("AC-069 confirmed zero offline stays distinct from the next ignored reminder",async({page,context})=>{
  await open(page);
  await button(page,"تكرار أسبوعي").tap();
  for(const day of ["الأحد","الثلاثاء"])await button(page,day).tap();
  await field(page,"مدة الجلسة بالدقائق").fill("20");
  await save(page);
  await button(page,"اليوم").tap();
  await context.setOffline(true);
  await button(page,"أنجزت").tap();
  await expect(button(page,"تسجيل الحصيلة")).toBeVisible({timeout:1600});
  await button(page,"تسجيل الحصيلة").tap();
  await field(page,"عدد الفرص المناسبة").fill("٠");
  await button(page,"حفظ الحصيلة").tap();
  const result=page.locator(".job-result");
  await expect(result).toContainText("الفرص المناسبة · 0");
  await page.reload();
  await expect(result).toContainText("هدف التوظيف مفتوح");
  await expect(result).toContainText("جلسة منجزة");
  await expect(result).toContainText("الفرص المناسبة · 0");
  await page.clock.setFixedTime(new Date("2031-06-03T08:01:00+03:00"));
  await page.reload();
  await page.locator(".reminder-trigger").tap({timeout:4000});
  await expect(page.locator(".reminder-sheet .job-sites a")).toHaveCount(2);
  await button(page,"تجاهل التذكير").tap();
  await expect(page.locator(".reminder-result")).toContainText("تُركت الخطوة دون تأكيد");
  await page.keyboard.press("Escape");
  await page.clock.setFixedTime(new Date("2031-06-03T09:00:00+03:00"));
  await page.reload();
  await expect(result).toContainText("جلسة غير مؤكدة");
  await expect(result).toContainText("الحصيلة مجهولة");
  await expect(result).not.toContainText("الفرص المناسبة · 0");
  await button(page,"التقويم").tap();
  await expect(result).toHaveCount(2);
  await expect(result.first()).toContainText("الفرص المناسبة · 0");
  await expect(result.last()).toContainText("الحصيلة مجهولة");
});

test("fix invalid sites, deduplicate and correct, clear or undo a result",async({page})=>{
  await open(page);
  await sites(page).fill("https://me:pass@jobs.example");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.locator(".job-fields [role=alert]")).toBeVisible();
  await sites(page).fill("https://jobs.example\nhttps://JOBS.example/");
  await save(page);
  await expect(page.locator(".job-sites a")).toHaveCount(1);
  await button(page,"أنجزت").tap();
  const result=page.locator(".job-result");
  const input=field(page,"عدد الفرص المناسبة");
  const submit=button(page,"حفظ الحصيلة");
  await button(page,"تسجيل الحصيلة").tap();
  for(const invalid of ["","-1","1.4"]){
    await input.fill(invalid);await expect(submit).toBeDisabled();
  }
  await input.fill("۳");await submit.tap();
  await expect(result).toContainText("الفرص المناسبة · 3");
  await button(page,"تعديل الحصيلة").tap();
  await button(page,"مسح الحصيلة").tap();
  await expect(result).toContainText("الحصيلة مجهولة");
  await button(page,"تسجيل الحصيلة").tap();
  await input.fill("1");await submit.tap();
  await expect(result).toContainText("الفرص المناسبة · 1");
  await button(page,"تراجع").tap();
  await expect(result).toContainText("جلسة غير مؤكدة");
  await page.reload();
  await expect(result).toContainText("الحصيلة مجهولة");
});
for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("job links and results at phone size and large text",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await open(page,ar);
      const audit=async(selector:string,name:string)=>{
        const panel=page.locator(selector);
        await panel.screenshot({path:info.outputPath(name+".png"),style:"nav{visibility:hidden}"});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(selector).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const item of await panel.locator("button:enabled,a,textarea,input").all())await item.tap({trial:true,timeout:6000});
      };

      await audit(".job-fields","editor");
      await save(page,ar);
      await audit(".job-sites","sites");
      await button(page,ar?"أنجزت":"Done").tap();
      await button(page,ar?"تسجيل الحصيلة":"Record result").tap();
      await field(page,ar?"عدد الفرص المناسبة":"Suitable openings").fill("0");
      await audit(".job-result","form");
      await page.keyboard.press("Enter");
      await expect(page.locator(".job-result")).toContainText(ar?"الفرص المناسبة · 0":"Suitable openings · 0");
      await audit(".job-result","result");
      await page.setViewportSize({width:320,height:740});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit(".job-sites","links-zoom");
      await audit(".job-result","zoom");
    });
  });
}

test("stale result cannot overwrite another window's correction",async({page,context})=>{
  await open(page);await save(page);
  await button(page,"أنجزت").tap();
  await button(page,"تسجيل الحصيلة").tap();
  const stale=await context.newPage();
  await stale.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await stale.goto(page.url());
  await button(stale,"تسجيل الحصيلة").tap();
  await field(stale,"عدد الفرص المناسبة").fill("0");
  await field(page,"عدد الفرص المناسبة").fill("2");
  await button(page,"حفظ الحصيلة").tap();
  await expect(page.locator(".job-result")).toContainText("الفرص المناسبة · 2");
  await button(stale,"حفظ الحصيلة").tap();
  await expect(stale.locator(".job-result [role=alert]")).toBeVisible();
  await stale.reload();
  await expect(stale.locator(".job-result")).toContainText("الفرص المناسبة · 2");
});

async function series(page:Page){
  await open(page);
  await button(page,"تكرار أسبوعي").tap();
  for(const day of ["الأحد","الاثنين","الثلاثاء"])await button(page,day).tap();
  await field(page,"مدة الجلسة بالدقائق").fill("20");
  await save(page);await button(page,"اليوم").tap();
}
async function record(page:Page,count:string){
  await button(page,"أنجزت").tap();
  await button(page,"تسجيل الحصيلة").tap();
  await field(page,"عدد الفرص المناسبة").fill(count);
  await button(page,"حفظ الحصيلة").tap();
  await expect(button(page,"تعديل الحصيلة")).toBeVisible();
}
async function advance(page:Page,day:number){
  await page.clock.setFixedTime(new Date("2031-06-0"+day+"T08:01:00+03:00"));
  await page.reload();
}
test("AC-070 repeated explicit zeros count completed sessions, unknown and undo do not",async({page,context})=>{
  await series(page);await context.setOffline(true);
  await record(page,"0");
  const result=page.locator(".job-result");
  await expect(result).not.toContainText("جرّب مسمّى آخر",{timeout:1500});
  await advance(page,2);
  await button(page,"أنجزت").tap();
  await expect(result).toContainText("الحصيلة مجهولة");
  await expect(result).not.toContainText("جرّب مسمّى آخر");
  await advance(page,3);await record(page,"٠");
  await page.reload();
  await expect(result).toContainText("جرّب مسمّى آخر");
  await expect(result).toContainText("جلسات البحث المنجزة دون فرص مناسبة · 2");
  await button(page,"تراجع").tap();
  await expect(result).not.toContainText("جرّب مسمّى آخر");
});

test("AC-070 waiting requires explicit input and survives offline, later zero and correction",async({page,context})=>{
  await series(page);
  await record(page,"1");
  const result=page.locator(".job-result");
  await expect(result).not.toContainText("رسالة متابعة");
  await context.setOffline(true);
  await button(page,"أرسلت طلبًا وأنتظر الرد").tap({timeout:2000});
  await expect(result).toContainText("رسالة متابعة");
  await page.reload();
  await expect(result).toContainText("طلب بانتظار الرد");
  await advance(page,2);await record(page,"0");
  await advance(page,3);await record(page,"0");
  await expect(result).toContainText("رسالة متابعة");
  await expect(result).not.toContainText("جرّب مسمّى آخر");
  await button(page,"التقويم").tap();
  await expect(result).toHaveCount(3);
  await expect(page.locator("main button time")).toHaveCount(3);
  await expect(result.last()).toContainText("جلسات البحث المنجزة دون فرص مناسبة · 2");
  await expect(result.first()).not.toContainText("دون فرص مناسبة");
  await button(page,"إنهاء انتظار الرد").tap();
  await expect(result.last()).toContainText("جرّب مسمّى آخر");
  await page.reload();await expect(result).not.toContainText("رسالة متابعة");
  await expect(result).toContainText("جرّب مسمّى آخر");
});

test("AC-070 correcting a zero resets the suggestion without changing session completion",async({page})=>{
  await series(page);await record(page,"0");
  await advance(page,2);await record(page,"0");
  const advice=page.locator(".job-advice");
  await expect(advice).toContainText("جرّب مسمّى آخر");
  await button(page,"تعديل الحصيلة").tap();
  await field(page,"عدد الفرص المناسبة").fill("2");
  await button(page,"حفظ الحصيلة").tap();
  await expect(advice).toHaveCount(0);
  await advance(page,3);await record(page,"0");
  await expect(advice).toHaveCount(0);
  await expect(button(page,"تراجع")).toBeVisible();
});

test("AC-070 storage failure and stale waiting updates cannot erase an application",async({page,context})=>{
  await open(page);await save(page);await button(page,"أنجزت").tap();
  const apply=(p:Page)=>button(p,"أرسلت طلبًا وأنتظر الرد");
  await expect(apply(page)).toBeVisible();
  const stale=await context.newPage();
  await stale.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await stale.goto(page.url());await expect(apply(stale)).toBeVisible();
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      IDBObjectStore.prototype.put=put;
      const request=put.apply(this,args);
      this.transaction.abort();return request;
    };
  });
  await apply(page).tap();
  await expect(page.locator(".job-result [role=alert]")).toBeVisible();
  await expect(page.locator(".job-advice")).toHaveCount(0);
  await apply(page).tap();
  await expect(page.locator(".job-advice")).toBeVisible();
  await apply(stale).tap();
  await expect(stale.locator(".job-result [role=alert]")).toBeVisible();
  await button(stale,"تراجع").tap();
  await expect(stale.getByText("تعذّر حفظ التغيير. حاول مرة أخرى.",{exact:true})).toBeVisible();
  await stale.reload();
  await expect(stale.locator(".job-advice")).toBeVisible();
  await button(stale,"تراجع").tap();
  await expect(stale.locator(".job-advice")).toHaveCount(0);
  await stale.reload();await expect(button(stale,"أنجزت")).toBeVisible();
});

test("AC-070 a private application stays out of public advice",async({page})=>{
  await open(page);await save(page);await button(page,"أنجزت").tap();
  await button(page,"أرسلت طلبًا وأنتظر الرد").tap();
  await expect(page.locator(".job-advice")).toBeVisible();
  await button(page,"لوحتي").tap();
  await page.locator(".entry").first().tap();
  await button(page,"جعل الحلم خاصًا").tap({timeout:3000});
  await button(page,"تأكيد الإخفاء").tap();
  await expect(page.locator(".job-advice")).toHaveCount(0);
  await button(page,"إضافة").tap();await button(page,"بحث عن عمل").tap();
  await page.locator("#time").fill("09:00");await save(page);
  await expect(page.locator(".job-result")).toHaveCount(1);
  await expect(page.locator(".job-advice")).toHaveCount(0);
  await button(page,"لوحتي").tap();await button(page,"الأحلام الخاصة").tap();
  await button(page,"فتح الحلم الخاص 1").tap();
  await expect(page.getByRole("dialog").locator(".job-advice")).toContainText("رسالة متابعة");
});

for(const locale of ["ar-SY","en-GB"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,reducedMotion:"reduce",deviceScaleFactor:1});
    test("AC-070 follow-up prompt at phone size and large text",async({page,context},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar-SY";
      await open(page,ar);await save(page,ar);await context.setOffline(true);
      await button(page,ar?"أنجزت":"Done").tap();
      const apply=button(page,ar?"أرسلت طلبًا وأنتظر الرد":"I applied and am waiting for a reply");
      await apply.focus();await page.keyboard.press("Enter");
      const result=page.locator(".job-result");
      await expect(result).toContainText(ar?"رسالة متابعة":"short follow-up");
      await expect(result).toContainText(ar?"الحصيلة مجهولة":"Result unknown");
      for(const size of ["normal","zoom"]){
        if(size==="zoom"){
          await page.setViewportSize({width:320,height:740});
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
        }
        await result.screenshot({path:info.outputPath(size+".png"),style:"nav{visibility:hidden}"});
        expect(await result.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const report=await new AxeBuilder({page}).include(".job-result").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(report.violations.map(v=>v.id)).toEqual([]);
        for(const item of await result.locator("button").all()){
          await item.evaluate(el=>el.scrollIntoView({block:"center"}));
          await item.tap({trial:true});
        }
      }
      await button(page,ar?"إنهاء انتظار الرد":"End wait for reply").tap();
      await expect(apply).toBeVisible();
      await expect(page.locator(".job-advice")).toHaveCount(0);
    });
  });
}