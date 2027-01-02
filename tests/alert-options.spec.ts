import {test,expect,type Page} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const button=(p:Page,name:string)=>p.getByRole("button",{name,exact:true});
async function open(page:Page,calendar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T04:00:00+03:00"));
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,alarmStatus:()=>"ready",
    events:()=>"[]",sync:(payload:string)=>{localStorage.setItem("plan",payload);return true;}
  }}));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText("جاهز دون اتصال",{exact:true}).waitFor();
  if(calendar)await button(page,"التقويم").tap();
}
type Item={key:string;alarm:boolean;at:number;body?:string;title?:string;advance?:boolean;hidden:boolean};
const items=(p:Page):Promise<Item[]>=>p.evaluate(()=>JSON.parse(localStorage.getItem("plan")!).items);
const alarms=async(p:Page)=>(await items(p)).filter(x=>x.alarm).map(x=>x.key);

test("temporary sessions default to regular and permit per-date changes",async({page})=>{
  await open(page);
  await button(page,"خطة مؤقتة").tap();
  await page.getByLabel("اسم الخطة",{exact:true}).fill("Finals");
  await page.getByLabel("آخر يوم",{exact:true}).fill("2031-06-02");
  await expect(page.getByRole("radio",{name:"إشعار عادي"})).toBeChecked();
  await page.getByRole("radio",{name:"منبّه صوتي"}).check();
  const audit=await new AxeBuilder({page}).include(".temporary .alert-type").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(audit.violations).toEqual([]);
  await button(page,"معاينة الخطة").tap();
  await expect(page.locator(".plan-preview")).toContainText("منبّه صوتي");
  await button(page,"اعتماد الخطة").tap();
  await expect.poll(()=>alarms(page)).toHaveLength(2);
  await page.locator(".entry").filter({hasText:"Finals"}).first().tap();
  await page.getByRole("switch",{name:"منبّه صوتي لهذا الموعد"}).tap();
  await expect.poll(()=>alarms(page)).toHaveLength(1);
});

test("daily reading alarm at five survives offline and one silent occurrence",async({page})=>{
  await open(page,false);
  await button(page,"قراءة كتب").tap();
  const book=page.locator("form.books");
  await book.getByLabel("وقت القراءة",{exact:true}).fill("05:00");
  await book.getByLabel("نهاية القراءة",{exact:true}).fill("2031-06-07");
  for(const name of ["الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"])
    await button(page,name).tap();
  await book.getByRole("radio",{name:"منبّه صوتي"}).check({timeout:3000});
  await button(page,"حفظ هدف القراءة").tap();
  const keys=Array.from({length:7},(_,i)=>"1|2031-06-0"+(i+1)+"|05:00");
  await expect.poll(()=>alarms(page)).toEqual(keys);
  await page.context().setOffline(true);
  await page.reload();
  await page.locator(".entry").first().tap();
  const control=page.getByRole("switch",{name:"منبّه صوتي لهذا الموعد"});
  await expect(control).toHaveAttribute("aria-checked","true");
  await control.tap();
  await expect.poll(()=>alarms(page)).toEqual(keys.slice(1));
});

test("weekly alarm applies to the selected weekdays including custom times",async({page})=>{
  await open(page,false);
  await page.locator("#goal").fill("Run");
  await page.locator("#action").fill("Track");
  await page.locator("#time").fill("05:00");
  await button(page,"تكرار أسبوعي").tap();
  await button(page,"الأحد").tap();
  await button(page,"الثلاثاء").tap();
  await button(page,"تخصيص الثلاثاء").tap();
  await page.getByLabel("وقت الثلاثاء",{exact:true}).fill("06:30");
  await page.getByRole("radio",{name:"منبّه صوتي"}).check({timeout:3000});
  await button(page,"حفظ الخطوة").tap();
  await expect.poll(async()=>(await alarms(page)).slice(0,4)).toEqual([
    "1|2031-06-01|05:00","1|2031-06-03|06:30","1|2031-06-08|05:00","1|2031-06-10|06:30"]);
});

test("daily submission countdown ends on early confirmation",async({page})=>{
  await open(page);
  await button(page,"موعد جامعي").tap();
  const form=page.locator(".university-form");
  await form.getByLabel("المادة",{exact:true}).fill("البرمجة");
  await form.getByRole("radio",{name:"تسليم مشروع"}).check();
  await form.getByLabel("تاريخ الموعد").fill("2031-06-06");
  await form.getByLabel("ساعة الموعد").fill("14:00");
  await form.getByRole("switch",{name:"تذكير مسبق يومي"}).tap({timeout:3000});
  await form.getByRole("combobox").last().selectOption("5");
  await form.getByLabel("ساعة التذكير اليومية").fill("09:00");
  await button(page,"حفظ الموعد").tap();
  const countdown=async()=>(await items(page)).filter(x=>x.advance);
  await expect.poll(countdown).toHaveLength(6);
  const notices=await countdown();
  expect(notices[0].body).toContain("5 أيام");
  expect(notices[2].body).toContain("كيف يسير");
  expect(notices[4].body).toContain("غدًا");
  expect(notices[5].body).toContain("اليوم");
  expect(notices[5].at).toBe(Date.parse("2031-06-06T09:00:00+03:00"));
  await page.context().setOffline(true);
  await page.clock.setFixedTime(new Date("2031-06-03T09:00:00+03:00"));
  await page.reload();
  await page.locator(".reminder-trigger").tap();
  await expect(page.locator(".reminder-sheet")).toContainText("كيف يسير");
  await button(page,"تأكيد التسليم").tap();
  await expect.poll(()=>items(page)).toHaveLength(0);
});

test("full-screen access is optional and user controlled",async({page})=>{
  await open(page,false);
  await page.evaluate(()=>Object.assign(window.VimaAlerts!,{
    fullScreenAllowed:()=>false,fullScreenSettings:()=>localStorage.setItem("full-screen","opened")
  }));
  await button(page,"قراءة كتب").tap();
  await page.getByRole("radio",{name:"منبّه صوتي"}).check();
  await button(page,"إعدادات شاشة المنبّه").tap({timeout:3000});
  expect(await page.evaluate(()=>localStorage.getItem("full-screen"))).toBe("opened");
});

test("custom exam reminder respects deadline and can be disabled",async({page})=>{
  await open(page);
  await button(page,"موعد جامعي").tap();
  const form=page.locator(".university-form");
  await form.getByLabel("المادة",{exact:true}).fill("جبر");
  await form.getByLabel("تاريخ الموعد").fill("2031-06-05");
  await form.getByLabel("ساعة الموعد").fill("08:00");
  await form.getByRole("switch").tap();
  await form.locator("select").selectOption("custom");
  const field=form.getByLabel("عدد الأيام",{exact:true});
  await field.fill("0");
  await button(page,"حفظ الموعد").tap();
  await expect(form.getByRole("alert")).toBeVisible();
  await field.fill("٤");
  await form.getByLabel("ساعة التذكير اليومية").fill("09:00");
  await button(page,"حفظ الموعد").tap();
  const countdown=async()=>(await items(page)).filter(x=>x.advance);
  await expect.poll(countdown).toHaveLength(4);
  expect((await countdown())[0].body).toContain("امتحان");
  await page.locator(".entry").filter({hasText:"جبر"}).first().tap();
  await button(page,"تعديل الخطوة").tap();
  await page.locator("dialog[open] .university-form").getByRole("switch").tap();
  await button(page,"حفظ التعديل").tap();
  await expect.poll(countdown).toHaveLength(0);
});

test("a recurring alarm carries the next date past the projection window and snoozes just one day",async({page})=>{
  await open(page,false);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-01",time:"05:00",goal:"Private book",action:"Private reading",
        isPrivate:true,weekly:{days:[0],minutes:"30",exceptions:{}},soundAlarm:true,alarms:{"2031-09-14":false}});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await expect.poll(async()=>(await items(page)).filter(i=>"roll" in i)).toHaveLength(1);
  const plan=await items(page);
  expect(JSON.stringify(plan)).not.toMatch(/Private book|Private reading/);
  expect(plan.find(i=>i.key.includes("2031-09-14"))?.alarm).toBe(false);
  const later=Date.parse("2031-06-01T05:01:00+03:00");
  async function send(type:string){
    await page.evaluate(({type,later})=>{
      const bridge=window.VimaAlerts!;
      bridge.events=()=>JSON.stringify([{key:"1|2031-06-01|05:00",type,when:later,token:type,hidden:true}]);
      bridge.ack=()=>{bridge.events=()=>"[]";};
      window.dispatchEvent(new Event("vima-alerts"));
    },{type,later});
  }
  await send("later");
  await expect.poll(async()=>(await items(page))[0].at).toBe(later+900000);
  await send("dismiss");
  await expect.poll(async()=>(await items(page))[0].key).toBe("1|2031-06-08|05:00");
  expect((await items(page))[0].alarm).toBe(true);
});

test("warns before saving a muted alarm and opens channel settings",async({page})=>{
  await open(page);
  await page.evaluate(()=>Object.assign(window.VimaAlerts!,{
    alarmStatus:()=>"muted",alarmSettings:()=>localStorage.setItem("channel","opened")
  }));
  await button(page,"خطة مؤقتة").tap();
  await page.getByRole("radio",{name:"منبّه صوتي"}).check();
  await expect(page.locator(".alert-type")).toContainText("مكتوم");
  await button(page,"إعدادات صوت المنبّه").tap();
  expect(await page.evaluate(()=>localStorage.getItem("channel"))).toBe("opened");
});

test("private countdown never leaves the app with details and expires at the deadline",async({page})=>{
  await open(page,false);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-02",time:"14:00",goal:"Hidden course",action:"Secret exam",
        university:"exam",isPrivate:true,advance:{days:1,time:"09:00"}});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.clock.setFixedTime(new Date("2031-06-01T10:00:00+03:00"));
  await page.reload();
  const countdown=async()=>(await items(page)).filter(x=>x.advance);
  await expect.poll(countdown).toHaveLength(2);
  expect(JSON.stringify(await items(page))).not.toMatch(/Hidden course|Secret exam/);
  await page.locator(".reminder-trigger").tap();
  const sheet=page.locator(".reminder-sheet");
  await expect(sheet).not.toContainText("Hidden course");
  await sheet.getByRole("button",{name:"فتح الخطوة"}).tap();
  await expect(sheet).toContainText("Hidden course");
  await page.clock.setFixedTime(new Date("2031-06-02T14:00:00+03:00"));
  await page.reload();
  await expect.poll(countdown).toHaveLength(0);
});
