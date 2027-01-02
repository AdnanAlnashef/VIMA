import type { Page } from "@playwright/test";

const button=(page:Page,name:string)=>page.getByRole("button",{name,exact:true});
const field=(page:Page,name:string)=>page.getByLabel(name,{exact:true});
async function start(page:Page, ar=true){
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await page.locator("#goal").fill(ar?"صناعة الخزف":"My pottery");
  await page.locator("#action").fill(ar?"تحضير الطين":"Prepare clay");
  await button(page,ar?"كمية":"Quantity").tap({timeout:3000});
  await field(page,ar?"اسم القياس":"Measure name").fill(ar?"الأكواب":"Cups");
  await field(page,ar?"الوحدة":"Unit").fill(ar?"قطعة":"pieces");
}

export {button,field,start};
