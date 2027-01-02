import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {sharing} from "./sharing";
for(const ar of [false,true])test("AC102 reject damage, cancel and replace twice "+ar,async({page:p})=>{
 test.setTimeout(60000);
 await sharing(p,ar);
 const b=p.locator(".backup");
 await b.locator("summary").click();
 const r=b.locator(".restore");
 await expect(r).toHaveCount(1,{timeout:2000});
 const pass="Backup Test 42!";
 await expect(b).toContainText("KB");
 for(const input of await b.locator("section:not(.restore)>label>input[type=password]").all())await input.fill(pass);
 const pending=p.waitForEvent("download");
 await b.locator(".encrypt").click();
 const data=await readFile(await (await pending).path());
 const change=()=>p.evaluate(()=>new Promise<void>(resolve=>{
  const q=indexedDB.open("vima");q.onsuccess=()=>{
   const tx=q.result.transaction("steps","readwrite");
   tx.objectStore("steps").put({id:99,goal:"NEW",date:"2027-01-01",action:"test",time:"11:00"});
   tx.oncomplete=()=>{q.result.close();resolve();};
  };
 }));
 const count=()=>p.evaluate(()=>new Promise<number>(resolve=>{
  const q=indexedDB.open("vima");q.onsuccess=()=>{
   const req=q.result.transaction("steps").objectStore("steps").count();
   req.onsuccess=()=>{q.result.close();resolve(req.result);};
  };
 }));
 await change();
 async function inspect(buffer:Buffer,password=pass){
  await r.locator("input[type=file]").setInputFiles({name:"sample.vima",mimeType:"application/octet-stream",buffer});
  await r.locator("input[type=password]").fill(password);
  await r.locator(".inspect").click();
 }
 await inspect(data.subarray(0,-1));await expect(r.getByRole("alert")).toBeVisible();
 await inspect(data,"wrong password");await expect(r.getByRole("alert")).toBeVisible();
 await inspect(data);await r.locator(".cancel").click();
 expect(await count()).toBe(5);
 await inspect(data);
 await r.locator("input[type=checkbox]").check();
 await p.evaluate(()=>{
  const original=IDBObjectStore.prototype.clear;
  IDBObjectStore.prototype.clear=function(){
   if(this.name==="steps"){
    IDBObjectStore.prototype.clear=original;
    throw new DOMException("Simulated quota","QuotaExceededError");
   }
   return original.call(this);
  };
 });
 await r.locator(".replace").click();
 await expect(r.getByRole("alert")).toBeVisible();
 expect(await count()).toBe(5);
 expect(await p.evaluate(()=>localStorage.getItem("vima.restoring"))).toBeNull();
 await r.locator(".cancel").click();
 for(let i=0;i<2;i++){
  if(i){
   await p.getByRole("button",{name:ar?"الحصاد":"Highlights",exact:true}).click();
   await b.locator("summary").click();
  }
  await inspect(data);
  await expect(r.locator(".replace")).toBeDisabled();
  await r.locator("input[type=checkbox]").check();
  await Promise.all([p.waitForEvent("load"),r.locator(".replace").click()]);
  expect(await count()).toBe(4);
 }
});
