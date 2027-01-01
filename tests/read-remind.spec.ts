import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";
import {open,start} from "./editionSetup";

const sheet=(page:Page)=>page.locator(".reminder-sheet");
const bell=(page:Page)=>page.locator(".reminder-trigger");
const tap=(page:Page,name:string)=>sheet(page).getByRole("button",{name,exact:true}).tap({timeout:4000});
const title="كليلة ودمنة";
async function setup(page:Page,ar=true,hidden=false){
  await open(page,ar);
  await start(page,ar);
  await field(page,ar?"آخر صفحة أتممتها":"Last page completed").fill("40");
  await button(page,ar?"حفظ البداية":"Save starting point").tap();
  await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  if(hidden){
    await button(page,"جعل الحلم خاصًا").tap();
    await button(page,"تأكيد الإخفاء").tap();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }else await button(page,ar?"إغلاق":"Close").tap();
}
async function due(page:Page){
  await page.clock.setFixedTime(new Date("2031-06-01T18:01:00+03:00"));
  await page.reload();
  await bell(page).tap({timeout:5000});
}
test("done once, defer offline and save only explicitly entered pages",async({page,context})=>{
  await setup(page);
  await context.setOffline(true);
  await due(page);
  await expect(sheet(page)).toContainText(title);
  await expect(sheet(page)).toContainText("٣٠ دقيقة");
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("استكمل الصفحات عندما يناسبك");
  await tap(page,"استكمال الصفحات "+title);
  await tap(page,"تحديث الصفحات "+title);
  await field(page,"آخر صفحة أتممتها").fill("60");
  await tap(page,"إلغاء");
  await expect(sheet(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await page.reload();
  await bell(page).tap();
  await expect(sheet(page).getByRole("button",{name:"أنجزت",exact:true})).toHaveCount(0);
  await tap(page,"استكمال الصفحات "+title);
  await tap(page,"تحديث الصفحات "+title);
  await field(page,"آخر صفحة أتممتها").fill("55");
  await tap(page,"حفظ التقدّم");
  await expect(sheet(page)).toContainText("صفحات جديدة في الفترة · ١٥");
  await tap(page,"إغلاق");
  await expect(bell(page)).toHaveCount(0);
  await page.locator(".entry").first().tap();
  await expect(page.locator("dialog .book-progress")).toContainText("الجلسات المؤكدة · ١ من ١");
});

async function bridge(page:Page){
  await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
    status:()=>"on",exact:()=>true,hasStartupSettings:()=>false,
    sync:(payload:string)=>{localStorage.setItem("plan",payload);return true;},
    events:()=>localStorage.getItem("queue")??"[]",ack:()=>localStorage.removeItem("queue")
  }}));
}
const item=(page:Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem("plan")!).items.find(
  (s:{key:string})=>s.key==="1|2031-06-01|18:00"));
async function notify(page:Page,hidden:boolean,book?:string){
  await page.clock.setFixedTime(new Date("2031-06-01T18:01:00+03:00"));
  await page.evaluate(({hidden,book})=>{
    const event={key:"1|2031-06-01|18:00",hidden,token:"read",type:"done",when:Date.now(),book,minutes:30};
    localStorage.setItem("queue",JSON.stringify([event,event]));
    window.dispatchEvent(new Event("vima-alerts"));
  },{hidden,book});
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem("queue"))).toBeNull();
}
test("Android reading action validates the book, deduplicates delivery and persists pending pages",async({page})=>{
  await bridge(page);
  await setup(page);
  await expect.poll(()=>item(page)).toMatchObject({body:"كليلة ودمنة · ٣٠ دقيقة",book:title,minutes:30,hidden:false});
  await notify(page,false);
  await expect(page.locator(".finished")).toHaveCount(0);
  await notify(page,false,"Little Women");
  await expect(page.locator(".finished")).toHaveCount(0);
  await notify(page,false,title);
  await expect(bell(page)).toContainText("استكمال الصفحات");
  await page.reload();
  await bell(page).tap();
  await tap(page,"استكمال الصفحات "+title);
  await expect(sheet(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await tap(page,"إغلاق");
  await page.locator(".entry").first().tap();
  await expect(page.locator("dialog .book-progress")).toContainText("الجلسات المؤكدة · ١ من ١");
});
test("private notification cannot confirm or disclose, internal private follow-up stays masked",async({page})=>{
  await bridge(page);
  await setup(page,true,true);
  await expect.poll(()=>item(page)).toEqual({key:"1|2031-06-01|18:00",hidden:true,at:expect.any(Number),alarm:false});
  await notify(page,true);
  await due(page);
  await expect(sheet(page)).not.toContainText(title);
  await expect(sheet(page).getByRole("button",{name:"أنجزت"})).toHaveCount(0);
  await tap(page,"فتح الخطوة");
  await expect(sheet(page)).toContainText(title);
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("تم تأكيد الإنجاز");
  await expect(sheet(page)).not.toContainText(title);
  await tap(page,"إغلاق");
  await page.reload();
  await expect(bell(page)).toContainText("تذكير خاص");
  await bell(page).tap();
  await expect(sheet(page)).not.toContainText(title);
  await tap(page,"فتح المتابعة الخاصة");
  await expect(sheet(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await tap(page,"إغلاق");
  await expect(page.locator("body")).not.toContainText(title);
});
test("undo while page tool is open removes its follow-up and allows reconfirmation",async({page})=>{
  await setup(page);
  await due(page);
  await tap(page,"أنجزت");
  await tap(page,"استكمال الصفحات "+title);
  await tap(page,"تراجع");
  await expect(sheet(page)).toContainText("تم التراجع");
  await expect(sheet(page).locator(".page-followup")).toHaveCount(0);
  await tap(page,"أنجزت");
  await expect(sheet(page).locator(".page-followup")).toHaveCount(1);
});

test("failed page write keeps the request; saving and undoing a review never changes position",async({page})=>{
  await setup(page);
  await due(page);
  await tap(page,"أنجزت");
  await tap(page,"استكمال الصفحات "+title);
  await tap(page,"تحديث الصفحات "+title);
  await tap(page,"إعادة قراءة");
  await page.evaluate(()=>{
    const put=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(...args){
      const request=put.apply(this,args);
      IDBObjectStore.prototype.put=put;
      this.transaction.abort();
      return request;
    };
  });
  await tap(page,"حفظ المراجعة");
  await expect(sheet(page).getByRole("alert")).toContainText("تعذّر");
  await expect(sheet(page)).toContainText("استكمل الصفحات");
  await tap(page,"حفظ المراجعة");
  await expect(sheet(page)).toContainText("تم تسجيل القراءة");
  await expect(sheet(page).getByRole("meter")).toHaveAttribute("aria-valuenow","40");
  await tap(page,"تراجع عن آخر تسجيل "+title);
  await expect(sheet(page)).toContainText("استكمل الصفحات");
  await page.reload();
  await expect(bell(page)).toContainText("استكمال الصفحات");
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("reminder result and reading tool at phone size and large print",async({page},info)=>{
      test.setTimeout(80000);
      const ar=locale==="ar";
      await setup(page,ar);
      await due(page);
      await tap(page,ar?"أنجزت":"Done");
      const form=sheet(page);
      await expect(form.locator(".page-followup")).toBeVisible();
      const audit=async(name:string)=>{
        await form.screenshot({path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".reminder-sheet").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button,input").all())await target.tap({trial:true,timeout:10000});
      };
      await audit("followup");
      await tap(page,(ar?"استكمال الصفحات ":"Update reading ")+title);
      await tap(page,(ar?"تحديث الصفحات ":"Update pages ")+title);
      await field(page,ar?"آخر صفحة أتممتها":"Last page completed").fill("55");
      await audit("preview");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await audit("zoom");
    });
  });
}

test("private reconfirmation never reopens a previously expanded follow-up",async({page})=>{
  await setup(page,true,true);
  await due(page);
  await tap(page,"فتح الخطوة");
  await tap(page,"أنجزت");
  await tap(page,"فتح المتابعة الخاصة");
  await expect(sheet(page)).toContainText(title);
  await tap(page,"تراجع");
  await tap(page,"فتح الخطوة");
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("تم تأكيد الإنجاز");
  await expect(sheet(page)).not.toContainText(title);
});
test("old page draft does not answer a new reminder from another window",async({page,context})=>{
  await setup(page);
  await page.locator(".entry").first().tap();
  await button(page,"تحديث الصفحات "+title).tap();
  await field(page,"آخر صفحة أتممتها").fill("55");
  const other=await context.newPage();
  await other.goto("http://localhost:4186/VIMA/");
  await due(other);
  await tap(other,"أنجزت");
  await expect(sheet(other)).toContainText("تم تأكيد الإنجاز");
  await button(page,"حفظ التقدّم").tap();
  await expect(page.locator(".edition").first()).toContainText("صفحات جديدة في الفترة · ١٥");
  await page.reload();
  await expect(bell(page)).toContainText("استكمال الصفحات");
});
test("an unanswered placeholder requires explicit selection instead of consuming unrelated pages",async({page})=>{
  await setup(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite"),store=tx.objectStore("steps");
      const read=store.get(1);
      read.onsuccess=()=>{
        const row=read.result;
        row.reading.plan={dates:["2031-05-30","2031-05-31","2031-06-01","2031-06-08","2031-06-15","2031-06-22"],
          end:"2031-06-22",from:"2031-05-01T08:00",placeholder:"كتاب"};
        store.put(row);
      };
      tx.oncomplete=()=>resolve();
    };
  }));
  await due(page);
  await expect(sheet(page)).toContainText("كتاب 3");
  await tap(page,"أنجزت");
  await expect(sheet(page)).toContainText("تم تأكيد الإنجاز");
  await tap(page,"إغلاق");
  await page.locator(".entry").first().tap();
  await button(page,"تحديث الصفحات "+title).tap();
  await field(page,"آخر صفحة أتممتها").fill("45");
  await button(page,"حفظ التقدّم").tap();
  await expect(page.locator(".edition").first()).toContainText("صفحات جديدة في الفترة · ٥");
  await button(page,"إغلاق").tap();
  await expect(bell(page)).toContainText("استكمال الصفحات");
  await bell(page).tap();
  await tap(page,"استكمال الصفحات كتاب 3");
  await tap(page,"تحديث الصفحات "+title);
  await field(page,"آخر صفحة أتممتها").fill("50");
  await tap(page,"حفظ التقدّم");
  await expect(sheet(page)).toContainText("تم تسجيل القراءة");
});
