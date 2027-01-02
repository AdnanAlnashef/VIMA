import {test,expect} from "@playwright/test";
for(const ar of [true,false])for(const dark of [true,false])test.describe("welcome "+ar+" "+dark,()=>{
 test.use({locale:ar?"ar":"en",colorScheme:dark?"dark":"light"});
 test("AC002 return from invalid backup",async({page:p})=>{
  await p.goto("http://localhost:4186/VIMA/");
  const w=p.locator(".welcome");
  await expect(w).toBeVisible({timeout:3000});
  await expect(p.locator("html")).toHaveAttribute("dir",ar?"rtl":"ltr");
  await expect(p.locator("html")).toHaveAttribute("data-theme",dark?"dark":"light");
  await expect(w.locator("input")).toHaveCount(0);
  await w.locator(".language").click();
  await expect(p.locator("html")).toHaveAttribute("dir",ar?"ltr":"rtl");
  await w.locator(".recover").click();
  await w.locator("input[type=file]").setInputFiles({name:"bad.vima",mimeType:"application/octet-stream",buffer:Buffer.from("invalid")});
  await w.locator(".restore input[type=password]").fill("test");
  await w.locator(".inspect").click();
  await expect(w.getByRole("alert")).toBeVisible();
  await w.locator(".back").click();
  await w.locator(".start-plan").click();
  await expect(p.locator("#goal")).toBeFocused();
 });
});
