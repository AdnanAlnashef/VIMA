import {test,expect} from "@playwright/test";
import {readFileSync} from "node:fs";
test("AC-051 boot receiver can restore schedules without starting the app",()=>{
 const xml=readFileSync("android/AndroidManifest.xml","utf8");
 expect(xml).toContain("android.permission.RECEIVE_BOOT_COMPLETED");
 expect(xml).toMatch(/<receiver android:name=".PlanAlerts" android:exported="false">[^]*?android.intent.action.BOOT_COMPLETED/);
});
test("AC-051 replaces a moved appointment and drops archived, paused and completed occurrences on reopening",async({page})=>{
 await page.clock.setFixedTime(new Date("2031-06-01T04:00:00+03:00"));
 await page.addInitScript(()=>Object.assign(window,{VimaAlerts:{
  status:()=>"on",regularEnabled:()=>true,exact:()=>true,events:()=>"[]",
  sync:(payload:string)=>{sessionStorage.setItem("projection",payload);return true;}
 }}));
 await page.goto("http://localhost:4186/VIMA/");
 await page.locator("#goal").waitFor();
 async function prepare(changed:boolean){
  await page.evaluate(changed=>new Promise<void>(resolve=>{
   const db=indexedDB.open("vima");
   db.onsuccess=()=>{
    const tx=db.result.transaction("steps","readwrite");
    for(const id of [1,2,3,4]){
     const row={id,action:"Study",goal:"Goal "+id,date:"2031-06-01",time:"08:00",soundAlarm:id===1};
     tx.objectStore("steps").put({...row,...(!changed?{}:id===1?{time:"10:00",originalAt:"2031-06-01T08:00"}:
       id===2?{archivedAt:"2031-06-01"}:id===3?{skippedAt:"2031-06-01",activityBreak:true,planned:"pause"}:{completedAt:"2031-06-01T03:00:00Z"})});
    }
    tx.oncomplete=()=>{db.result.close();sessionStorage.removeItem("projection");resolve();};
   };
  }),changed);
  await page.reload();
 }
 const keys=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem("projection")||'{"items":[]}').items.map((s:{key:string})=>s.key));
 await prepare(false);await expect.poll(keys).toHaveLength(4);
 await prepare(true);await expect.poll(keys).toEqual(["1|2031-06-01|10:00"]);
 await page.evaluate(()=>window.dispatchEvent(new Event("vima-alerts")));
 await expect.poll(keys).toEqual(["1|2031-06-01|10:00"]);
});
