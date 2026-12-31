import {propose} from "../src/temporary";
import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:4000});
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T08:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(async()=>{
    const date="2031-06-01";
    localStorage.setItem("vima.availability.v1",JSON.stringify([
      {id:"a",date,start:600,end:780,busy:false,weekly:false},
      {id:"b",date,start:660,end:720,busy:true,weekly:false}
    ]));
    await new Promise<void>((resolve,reject)=>{
      const db=indexedDB.open("vima");
      db.onsuccess=()=>{
        const tx=db.result.transaction("steps","readwrite");
        tx.objectStore("steps").add({goal:"Art",action:"Draw",date:"2031-05-25",time:"10:00",
          weekly:{days:[0,1,2],minutes:"60",exceptions:{}}});
        tx.oncomplete=()=>resolve();
        tx.onabort=reject;
      };
    });
  });
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
}
async function draft(page:Page,ar=true){
  await tap(page,ar?"خطة مؤقتة":"Temporary plan");
  await page.getByLabel(ar?"اسم الخطة":"Plan name",{exact:true}).fill("Finals");
  await page.getByLabel(ar?"آخر يوم":"Last day",{exact:true}).fill("2031-06-02");
  await tap(page,ar?"معاينة الخطة":"Preview plan");
}
test("temporary plan cancellation, offline approval and return to normal",async({page,context})=>{
  await open(page);
  await draft(page);
  const preview=page.locator(".plan-preview");
  await expect(preview).toContainText("١٢:٠٠");
  await expect(preview).toContainText("تخطّي");
  await expect(page.locator(".entries")).not.toContainText("Finals");
  await tap(page,"إلغاء الخطة");
  await expect(page.locator(".entries")).not.toContainText("Finals");
  await draft(page);
  await context.setOffline(true);
  await tap(page,"اعتماد الخطة");
  await expect(page.locator(".entries")).toContainText("١٢:٠٠");
  await page.clock.setFixedTime(new Date("2031-06-03T08:00:00+03:00"));
  await page.reload();
  await tap(page,"التقويم");
  const entries=page.locator(".entries");
  await expect(entries.getByText("Finals",{exact:true})).toHaveCount(2);
  await expect(entries.getByText("Draw",{exact:true})).toHaveCount(3);
  await expect(entries.locator(".step-card").last()).toContainText("١٠:٠٠");
  await expect(entries).toContainText("توقّف مخطّط");
});

test("an unseen conflict invalidates approval without changing other sessions",async({page})=>{
  await open(page);
  await draft(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-02",time:"10:30",action:"Swim",goal:"Sport"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await tap(page,"اعتماد الخطة");
  await expect(page.getByRole("alert")).toContainText("تغيّر");
  await expect(page.getByLabel("اسم الخطة")).toHaveValue("Finals");
  await tap(page,"معاينة الخطة");
  await expect(page.locator(".plan-preview")).toContainText("Swim");
  await page.reload();
  await tap(page,"التقويم");
  await expect(page.locator(".entries")).not.toContainText("Finals");
  await expect(page.locator(".entries")).not.toContainText("١٢:٠٠");
});

test("aborting the second write rolls back all exceptions and allows one retry",async({page})=>{
  await open(page);
  await draft(page);
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add;
    let count=0;
    IDBObjectStore.prototype.add=function(value){
      if(++count===2){
        IDBObjectStore.prototype.add=add;
        throw new DOMException("Full","QuotaExceededError");
      }
      return add.call(this,value);
    };
  });
  await tap(page,"اعتماد الخطة");
  await expect(page.getByRole("alert")).toBeVisible();
  await tap(page,"اعتماد الخطة");
  await expect(page.locator(".entries").getByText("Finals",{exact:true})).toHaveCount(2);
});

for(const locale of ["ar","en"]) for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1});
    test("temporary plan editing, protected times and large-text preview",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar";
      await open(page,ar);
      await draft(page,ar);
      const panel=page.locator(".temporary");
      const audit=async(name:string)=>{
        await panel.screenshot({path:info.outputPath(name+".png")});
        expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include(".temporary").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
      };
      await expect(panel.locator(".plan-preview")).toBeVisible();
      await audit("preview");
      for(const button of await panel.locator("button").all()){
        await button.evaluate(el=>el.scrollIntoView({block:"center"}));
        await button.tap({trial:true,timeout:4000});
      }
      await tap(page,ar?"تعديل الخطة":"Edit plan");
      const time=page.getByLabel(ar?"بداية الجلسة":"Session start",{exact:true});
      await time.fill("07:00");
      await tap(page,ar?"معاينة الخطة":"Preview plan");
      await expect(panel.getByRole("alert")).toContainText(ar?"المستقبل":"future");
      await time.fill("11:00");
      await tap(page,ar?"معاينة الخطة":"Preview plan");
      await expect(panel.getByRole("alert")).toContainText(ar?"يتعارض":"protected");
      await audit("error");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await time.fill("10:00");
      await audit("inputs");
      await tap(page,ar?"معاينة الخطة":"Preview plan");
      await expect(panel.locator(".plan-preview")).toBeVisible();
      await audit("zoom");
      await tap(page,ar?"اعتماد الخطة":"Approve plan");
      await expect(panel.getByRole("status")).toContainText("Finals");
    });
  });
}

test("temporary breaks survive completion undo",async({page})=>{
  await open(page);
  await draft(page);
  await tap(page,"اعتماد الخطة");
  const card=page.locator(".step-card").filter({hasText:"Draw"}).nth(1);
  await expect(card).toContainText("توقّف مخطّط");
  await card.getByRole("button",{name:"أنجزت"}).tap({timeout:3000});
  await card.getByRole("button",{name:"تراجع"}).tap({timeout:3000});
  await expect(card).toContainText("توقّف مخطّط");
});

test("temporary moves reuse vacated time without overlapping each other",()=>{
  const date="2031-06-01";
  const draft={name:"Finals",action:"Study",first:date,last:date,time:"10:00",duration:120};
  const base={date,goal:"Sport",action:"Run"};
  const result=propose(draft,[{...base,id:1,time:"11:30"},{...base,id:2,time:"10:00"}],
    [{id:"free",date,start:540,end:780,busy:false,weekly:false}],date+"T08:00");
  expect(typeof result==="object" && result.days[0].changes.map(c=>c.after)).toEqual(["09:00","12:00"]);
});

test("temporary proposals protect private, completed, overnight and past sessions",()=>{
  const date="2031-06-01",now="2031-05-31T20:00";
  const draft={name:"Trip",action:"Pack",first:date,last:date,time:"00:15",duration:30};
  const item={id:1,date,time:"00:00",goal:"Hidden",action:"Secret"};
  for(const row of [{...item,isPrivate:true},{...item,completedAt:now},{...item,date:"2031-05-31",time:"23:30"}]){
    expect(propose(draft,[row],[],now)).toBe("blocked");
  }
  expect(propose(draft,[item],[],date+"T00:05")).toBe("blocked");
  expect(propose(draft,[],[],date+"T00:15")).toBe("past");
});

test("temporary planning covers a leap year without changing the source series",()=>{
  const date="2032-01-01";
  const draft={name:"Finals",action:"Study",first:date,last:"2032-12-31",time:"10:00",duration:60};
  const rows=Array.from({length:12},(_,id)=>({id,date,goal:"Sport",action:"Run",time:"10:00",
    weekly:{days:[0,1,2,3,4,5,6],minutes:"10",exceptions:{}}}));
  const before=JSON.stringify(rows);
  const result=propose(draft,rows,[],date+"T08:00");
  expect(typeof result==="object" && result.days.length).toBe(366);
  expect(typeof result==="object" && result.days[365].changes.length).toBe(12);
  expect(JSON.stringify(rows)).toBe(before);
});
