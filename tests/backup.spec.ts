import {test,expect} from "@playwright/test";
import {readFile} from "node:fs/promises";
import {sharing} from "./sharing";
for(const ar of [true,false])test("AC101 encrypted download needs confirmation "+ar,async({page:p})=>{
 await sharing(p,ar);
 const b=p.locator(".backup");
 await expect(b).toHaveCount(1,{timeout:2000});
 await b.locator("summary").click();
 await expect(b).toContainText("KB");
 await b.locator("input[type=checkbox]").first().check();
 await b.locator("input[type=password]").first().fill("test ONLY 42 abc");
 await b.locator("input[type=password]").nth(1).fill("test ONLY 42 abc");
 const download=p.waitForEvent("download");
 await b.locator(".encrypt").click();
 const data=await readFile(await (await download).path());
 expect(data.subarray(0,6).toString()).toBe("VIMA01");
 expect(data.toString("latin1")).not.toMatch(/Reading|SecretNote|PNG|MONEY|PRIVATE|test ONLY/);
 expect(await p.evaluate(()=>localStorage.getItem("vima.lastBackup"))).toBeNull();
 await b.locator(".confirm-file").click();
 expect(await p.evaluate(()=>localStorage.getItem("vima.lastBackup"))).toBeTruthy();
});
test("native failure and cancellation retain date",async({page:p})=>{
 await sharing(p);
 await p.evaluate(()=>{
  localStorage.setItem("vima.lastBackup","2026-12-15T05:00:00Z");
  let attempt=0;
  window.VimaPdf={save:(_n,_d,id)=>window.dispatchEvent(new CustomEvent("vima-pdf-"+id,{detail:attempt++?"error":"cancel"}))};
 });
 const b=p.locator(".backup");
 await b.locator("summary").click();
 await expect(b).toContainText("KB");
 for(const message of ["Save cancelled","Operation failed"]){
  for(const input of await b.locator("input[type=password]").all())await input.fill("testing preview ABC");
  await b.locator(".encrypt").click();
  await expect(b).toContainText(message);
  expect(await p.evaluate(()=>localStorage.getItem("vima.lastBackup"))).toBe("2026-12-15T05:00:00Z");
 }
});
