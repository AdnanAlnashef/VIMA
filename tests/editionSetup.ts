import {expect,type Page} from "@playwright/test";
import {button,field} from "./quantitySetup";

const area=(page:Page)=>page.locator("section.editions");
async function open(page:Page,ar=true){
  await page.clock.setFixedTime(new Date("2031-06-01T07:00:00+03:00"));
  await page.goto("http://localhost:4186/VIMA/");
  await page.getByText(ar?"جاهز دون اتصال":"Ready offline",{exact:true}).waitFor();
  await button(page,ar?"قراءة كتب":"Read books").tap();
  await button(page,ar?"اختيار العناوين":"Choose titles").tap();
  await field(page,"كليلة ودمنة").check();
  await field(page,"Little Women").check();
  await button(page,ar?"حفظ هدف القراءة":"Save reading goal").tap();
  await expect(page.locator(".saved")).toBeVisible();
  await page.locator(".entries .entry").first().tap();
}
async function start(page:Page,ar=true){
  await area(page).getByRole("button",{name:ar?"بدء كليلة ودمنة":"Start كليلة ودمنة",exact:true}).tap({timeout:5000});
}
export {area,open,start};
