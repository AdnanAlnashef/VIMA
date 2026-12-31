import AxeBuilder from "@axe-core/playwright";
import {test,expect,type Page} from "@playwright/test";

const area=(p:Page)=>p.locator("section.study");
const tap=(p:Page,name:string)=>p.getByRole("button",{name,exact:true}).tap({timeout:5000});
async function open(page:Page,blocked=false,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.evaluate(blocked=>new Promise<void>(resolve=>{
    localStorage.setItem("vima.availability.v1",JSON.stringify(Array.from({length:6},(_,i)=>({
      id:String(i),date:"2031-06-0"+(i+1),start:540,end:660,busy:false,weekly:false
    }))));
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite"),store=tx.objectStore("steps");
      store.add({goal:"Physics",action:"Exam",university:"exam",date:"2031-06-06",time:"09:00",duration:60});
      if(blocked)store.add({goal:"Music",action:"Practice",date:"2031-06-03",time:"09:00",duration:120});
      tx.oncomplete=()=>resolve();
    };
  }),blocked);
  await page.reload();
  await tap(page,ar?"التقويم":"Calendar");
  await tap(page,ar?"خطة التحضير":"Study plan");
}
test("five days stay distinct and approval persists offline",async({page,context})=>{
  await open(page);
  await context.setOffline(true);
  await tap(page,"معاينة التحضير");
  await expect(area(page).locator(".study-day")).toHaveCount(5);
  await tap(page,"اعتماد التحضير");
  await expect(area(page).getByRole("status")).toContainText("اعتُمد التحضير");
  await page.reload();
  const saved=await page.evaluate(()=>new Promise<{date:string;studyFor?:number;duration:number}[]>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").getAll();
      read.onsuccess=()=>resolve(read.result);
    };
  }));
  expect(saved.filter(s=>s.studyFor).map(s=>[s.date,s.duration])).toEqual([1,2,3,4,5].map(i=>["2031-06-0"+i,60]));
});

test("hours use multiple slots and a review buffer cuts off the final day",async({page})=>{
  await open(page);
  await area(page).getByLabel("إجمالي الساعات",{exact:true}).check();
  await area(page).getByLabel("هامش المراجعة بالساعات").fill("72");
  await tap(page,"معاينة التحضير");
  await expect(area(page).locator(".study-day")).toHaveCount(2);
  await expect(area(page).getByRole("alert")).toContainText("240 / 300");
  await tap(page,"تعديل التقدير");
  await area(page).getByLabel("هامش المراجعة بالساعات").fill("24");
  await tap(page,"معاينة التحضير");
  await expect(area(page).locator(".study-day")).toHaveCount(3);
  await expect(area(page).getByRole("status")).toContainText("300 / 300");
});
test("declining a proposed skip leaves four of five days",async({page})=>{
  await open(page,true);
  await tap(page,"معاينة التحضير");
  await expect(area(page).getByRole("alert")).toContainText("4 / 5");
  await tap(page,"عرض بدائل الأنشطة");
  await expect(area(page).getByRole("status")).toContainText("5 / 5");
  await expect(area(page)).toContainText("Music");
  await tap(page,"إبقاء الأنشطة كما هي");
  await expect(area(page).getByRole("alert")).toContainText("4 / 5");
  await expect(area(page).locator(".study-day")).toHaveCount(4);
  await tap(page,"اعتماد المتاح فقط");
  await expect(area(page).getByRole("status")).toContainText("اعتُمد التحضير");
  await expect(page.locator(".step-card").filter({hasText:"Music"})).toContainText("بانتظار التأكيد");
});

test("a stale preview must not save any session",async({page})=>{
  await open(page);
  await tap(page,"معاينة التحضير");
  await expect(area(page).getByRole("status")).toContainText("5 / 5");
  await page.evaluate(()=>localStorage.removeItem("vima.availability.v1"));
  await tap(page,"اعتماد التحضير");
  await expect(area(page).getByRole("alert")).toContainText("تغيّر الجدول");
  await tap(page,"معاينة التحضير");
  await expect(area(page).getByRole("alert")).toContainText("0 / 5");
  await expect(area(page).getByRole("button",{name:"اعتماد المتاح فقط"})).toHaveCount(0);
});
test("an accepted exception affects just one weekly occurrence",async({page})=>{
  await open(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-03",time:"09:00",goal:"Music",action:"Practice",
        weekly:{days:[2],minutes:"120",exceptions:{}}});
      tx.oncomplete=()=>resolve();
    };
  }));
  await tap(page,"معاينة التحضير");
  await tap(page,"عرض بدائل الأنشطة");
  await expect(area(page)).toContainText("تخطّي هذه الجلسة فقط");
  await tap(page,"اعتماد التحضير");
  await expect(area(page).getByRole("status")).toContainText("اعتُمد التحضير");
  const records=await page.evaluate(()=>new Promise<string[]>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").get(2);
      read.onsuccess=()=>resolve(Object.keys(read.result.records));
    };
  }));
  expect(records).toEqual(["2031-06-03"]);
});
for(const locale of ["ar","en"])for(const colorScheme of ["dark","light"] as const){
  test.describe(locale+" "+colorScheme,()=>{
    test.use({locale,colorScheme,deviceScaleFactor:1,reducedMotion:"reduce"});
    test("study estimate, validation and shortfall at phone size and large print",async({page},info)=>{
      test.setTimeout(60000);
      const ar=locale==="ar",form=area(page);
      await open(page,true,ar);
      const audit=async(name:string)=>{
        await form.screenshot({style:"nav{visibility:hidden}",path:info.outputPath(name+".png")});
        expect(await form.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
        const result=await new AxeBuilder({page}).include("section.study").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)])).toEqual([]);
        for(const target of await form.locator("button,input").all())await target.tap({trial:true,timeout:4000});
      };
      await audit("phone");
      const count=form.getByLabel(ar?"عدد الأيام":"Number of days");
      await count.fill("0");
      await tap(page,ar?"معاينة التحضير":"Preview preparation");
      await expect(form.getByRole("alert")).toBeVisible();
      await count.fill(ar?"٥":"5");
      await tap(page,ar?"معاينة التحضير":"Preview preparation");
      await expect(form.getByRole("alert")).toContainText("4 / 5");
      await audit("shortfall");
      await page.setViewportSize({width:320,height:680});
      await page.evaluate(()=>document.documentElement.style.fontSize="200%");
      await tap(page,ar?"عرض بدائل الأنشطة":"Show activity alternatives");
      await expect(form.getByRole("status")).toContainText("5 / 5");
      await audit("zoom");
    });
  });
}

test("a future semester beyond one year uses its recorded availability",async({page})=>{
  await open(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    localStorage.setItem("vima.availability.v1",localStorage.getItem("vima.availability.v1")!.replaceAll("2031","2033"));
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").put({id:1,goal:"Physics",action:"Exam",university:"exam",date:"2033-06-06",time:"09:00",duration:60});
      tx.oncomplete=()=>resolve();
    };
  }));
  await page.reload();
  await tap(page,"التقويم");
  await tap(page,"خطة التحضير");
  await tap(page,"معاينة التحضير");
  await expect(area(page).getByRole("status")).toContainText("5 / 5");
});
test("a rejected write rolls back all preparation and permits retry",async({page})=>{
  await open(page);
  await tap(page,"معاينة التحضير");
  await page.evaluate(()=>{
    const add=IDBObjectStore.prototype.add;
    let writes=0;
    IDBObjectStore.prototype.add=function(...args){
      const request=add.apply(this,args);
      if(this.name==="steps" && ++writes===2){
        IDBObjectStore.prototype.add=add;
        this.transaction.abort();
      }
      return request;
    };
  });
  await tap(page,"اعتماد التحضير");
  await expect(area(page).getByRole("alert")).toContainText("تعذّر");
  await tap(page,"اعتماد التحضير");
  await expect(area(page).getByRole("status")).toContainText("اعتُمد التحضير");
});

test("changing the appointment in another window invalidates the shown preview",async({page})=>{
  await open(page);
  await tap(page,"معاينة التحضير");
  await expect(area(page).getByRole("status")).toContainText("5 / 5");
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").put({id:1,goal:"Chemistry",action:"Exam",university:"exam",date:"2031-06-05",time:"09:00",duration:60});
      tx.oncomplete=()=>{
        new BroadcastChannel("vima-privacy").postMessage("reminder");
        resolve();
      };
    };
  }));
  await expect(area(page).getByRole("alert")).toContainText("تغيّر الجدول");
  await expect(area(page).locator(".study-day")).toHaveCount(0);
});

test("move a flexible session before skipping, preserve the fixed deadline",async({page})=>{
  await open(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-03",time:"09:45",duration:30,goal:"Music",action:"Practice"});
      tx.oncomplete=()=>resolve();
    };
  }));
  await tap(page,"معاينة التحضير");
  await tap(page,"عرض بدائل الأنشطة");
  await expect(area(page)).toContainText("نقل الجلسة إلى");
  await tap(page,"اعتماد التحضير");
  await expect(area(page).getByRole("status")).toContainText("اعتُمد التحضير");
  const saved=await page.evaluate(()=>new Promise<string[]>(resolve=>{
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const read=db.result.transaction("steps").objectStore("steps").getAll();
      read.onsuccess=()=>resolve(read.result.slice(0,2).map(s=>s.date+"T"+s.time));
    };
  }));
  expect(saved).toEqual(["2031-06-06T09:00","2031-06-03T10:00"]);
});
test("private activity and a busy period block days without exposing names",async({page})=>{
  await open(page);
  await page.evaluate(()=>new Promise<void>(resolve=>{
    const key="vima.availability.v1",periods=JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key,JSON.stringify([...periods,{...periods[1],id:"busy",busy:true}]));
    const db=indexedDB.open("vima");
    db.onsuccess=()=>{
      const tx=db.result.transaction("steps","readwrite");
      tx.objectStore("steps").add({date:"2031-06-03",time:"09:00",duration:120,goal:"Hidden",action:"Secret",isPrivate:true});
      tx.oncomplete=()=>resolve();
    };
  }));
  await tap(page,"معاينة التحضير");
  await tap(page,"عرض بدائل الأنشطة");
  await expect(area(page)).toContainText("لا يوجد بديل مناسب");
  await expect(area(page).getByRole("alert")).toContainText("3 / 5");
  await expect(area(page)).not.toContainText("Hidden");
  await area(page).getByRole("button",{name:"إلغاء",exact:true}).tap();
  await tap(page,"خطة التحضير");
  await expect(area(page).getByRole("button",{name:"معاينة التحضير"})).toBeVisible();
});
