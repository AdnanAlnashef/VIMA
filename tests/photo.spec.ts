import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { copyFile, unlink } from "node:fs/promises";

const home = "http://localhost:4186/VIMA/";
const button = (page: Page, name: string) => page.getByRole("button", {name, exact:true});

async function choose(page: Page, name: string) {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser", {timeout: 5000}),
    button(page, name).tap({timeout: 4000}),
  ]);
  expect(chooser.isMultiple()).toBe(false);
  return chooser;
}

async function draft(page: Page) {
  await page.goto(home);
  await page.getByText("جاهز دون اتصال", {exact:true}).waitFor();
  await page.getByLabel("الهدف", {exact:true}).fill("مشروع التصوير");
  await page.getByLabel("الخطوة الأولى", {exact:true}).fill("اختيار الموقع");
}

test("a single gallery photo survives removal of the source and an offline restart", async ({page,context}, info) => {
  await draft(page);
  const original = info.outputPath("original.png");
  await copyFile("public/vima-512.png", original);
  await (await choose(page,"المعرض")).setFiles(original);
  const preview = page.getByRole("img", {name:"معاينة صورة الحلم"});
  await expect(preview).toBeVisible();
  await button(page,"استخدام الصورة").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await page.close();
  await unlink(original);
  await context.setOffline(true);
  const again = await context.newPage();
  await again.goto(home);
  await button(again,"لوحتي").tap();
  const entry = again.getByRole("button",{name:/مشروع التصوير/});
  await expect(entry).toContainText("اختيار الموقع");
  await expect(entry.getByRole("img")).toBeVisible();
  await entry.tap();
  const photo = again.getByRole("dialog").getByRole("img");
  await expect(photo).toBeVisible();
  expect(await photo.evaluate(async el => {
    const img = el as HTMLImageElement;
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  })).toEqual([512,512]);
});

test("camera cancellation, a rejected file and an optional photo keep the draft intact", async ({page}) => {
  await draft(page);
  const camera = await choose(page, "الكاميرا");
  expect(await camera.element().getAttribute("capture")).toBe("environment");
  await camera.setFiles([]);
  const gallery = await choose(page, "المعرض");
  expect(await gallery.element().getAttribute("capture")).toBeNull();
  await gallery.setFiles({ name:"bad.jpg",mimeType:"image/jpeg",buffer:Buffer.from("not an image") });
  await expect(page.getByRole("alert")).toContainText("تعذّرت قراءة الصورة");
  await (await choose(page, "الكاميرا")).setFiles("public/vima-192.png");
  const modal = page.getByRole("dialog");
  await modal.getByRole("button",{name:"إلغاء"}).tap();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole("img")).toHaveCount(0);
  await (await choose(page, "الكاميرا")).setFiles("public/vima-192.png");
  await button(page,"استخدام الصورة").tap();
  await button(page,"إزالة الصورة").tap();
  await expect(page.getByLabel("الهدف", {exact:true})).toHaveValue("مشروع التصوير");
  await expect(page.getByLabel("الخطوة الأولى", {exact:true})).toHaveValue("اختيار الموقع");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"لوحتي").tap();
  await expect(page.getByText("مشروع التصوير")).toBeVisible();
  await expect(page.getByRole("img")).toHaveCount(0);
});

test("editing a step preserves its photo and draft after closing a replacement preview", async ({page}) => {
  await draft(page);
  await (await choose(page,"المعرض")).setFiles("public/vima-512.png");
  await button(page,"استخدام الصورة").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"لوحتي").tap();
  await page.getByRole("button",{name:/مشروع التصوير/}).tap({timeout:4000});
  await button(page,"تعديل الخطوة").tap();
  const field = page.getByRole("dialog").getByLabel("الهدف", {exact:true});
  await field.fill("رسم جديد");
  const original = page.getByRole("dialog").getByRole("img", {name:"صورة الحلم",exact:true});
  await (await choose(page,"المعرض")).setFiles("public/vima-192.png");
  await page.getByRole("dialog",{name:"معاينة صورة الحلم"}).getByRole("button",{name:"إلغاء"}).tap();
  await expect(button(page,"المعرض")).toBeFocused();
  await expect(field).toHaveValue("رسم جديد");
  await expect(original).toHaveJSProperty("naturalWidth",512);
  await (await choose(page,"الكاميرا")).setFiles("public/vima-192.png");
  await button(page,"استخدام الصورة").tap();
  await expect(button(page,"الكاميرا")).toBeFocused();
  await expect(field).toHaveValue("رسم جديد");
  await expect(original).toHaveJSProperty("naturalWidth",192);
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByText("رسم جديد")).toBeVisible();
  await expect(page.getByRole("img")).toHaveJSProperty("naturalWidth",192);
});

test("corrupt photo feedback ends with its draft and a new photo cannot clear a required field", async ({page}) => {
  await draft(page);
  await (await choose(page,"المعرض")).setFiles({name:"bad.jpg",mimeType:"image/jpeg",buffer:Buffer.from("bad")});
  await expect(page.getByRole("alert")).toBeVisible();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"إضافة").tap();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("alert")).toContainText("هذا الحقل");
  await (await choose(page,"المعرض")).setFiles("public/vima-512.png");
  await button(page,"استخدام الصورة").tap();
  await expect(page.getByRole("alert")).toContainText("هذا الحقل");
  await expect(page.getByText("إزالة الصورة")).toBeVisible();
});

test("cancel while a large photo loads never opens a preview over another draft", async ({page}) => {
  await draft(page);
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"إضافة").tap();
  await page.evaluate(() => {
    const original = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      await new Promise(resolve => window.addEventListener("resume-photo", resolve, {once:true}));
      await original.call(this);
    };
  });
  await (await choose(page, "المعرض")).setFiles("public/vima-192.png");
  await expect(page.getByText("جارٍ تجهيز الصورة…")).toBeVisible();
  await button(page,"إلغاء").tap();
  await button(page,"إضافة").tap();
  await expect(button(page,"المعرض")).toBeEnabled({timeout:800});
  await page.evaluate(()=>window.dispatchEvent(new Event("resume-photo")));
  await page.getByLabel("الهدف", {exact:true}).fill("جديد");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("img")).toHaveCount(0);
});

async function illustration(page: Page) {
  const art = await page.context().newPage();
  await art.setViewportSize({width:720,height:256});
  await art.goto("http://127.0.0.1:4173/src/reading.svg");
  const buffer = await art.screenshot();
  await art.close();
  return {name:"reading.png",mimeType:"image/png",buffer};
}

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({locale:language, colorScheme:scheme, reducedMotion:"reduce", deviceScaleFactor:1});
      test("the illustrated board keeps the title legible and actions reachable", async ({page},info) => {
        test.setTimeout(60_000);
        const ar = language === "ar";
        const title = ar ? "مكتبتي الأولى" : "My first library";
        const gallery = ar ? "المعرض" : "Gallery";
        const save = button(page, ar ? "حفظ الخطوة" : "Save step");
        const capture = async (label: string) => {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({path: info.outputPath(label + ".png")});
          const result = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
          expect(result.violations.map(v => [v.id,v.nodes.map(n => n.target)])).toEqual([]);
          expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1)).toBe(true);
        };
        await page.setViewportSize({width:375,height:812});
        const image = await illustration(page);
        await page.goto(home);
        await button(page, ar ? "تخطّي" : "Skip").tap();
        await page.getByLabel(ar ? "الهدف" : "Goal", {exact:true}).fill(title);
        await page.getByLabel(ar ? "الخطوة الأولى" : "First step",{exact:true}).fill(ar ? "اختيار كتاب الشهر" : "Choose this month's book");
        await page.evaluate(()=>window.scrollTo(0,0));
        await capture("entry");
        await (await choose(page, gallery)).setFiles(image);
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByRole("img")).toHaveJSProperty("naturalWidth",720);
        await capture("preview");
        await button(page,ar?"استخدام الصورة":"Use photo").tap();
        await expect(page.getByRole("img")).toBeVisible();
        await save.tap();
        await expect(page.getByRole("status")).toBeVisible();
        await button(page, ar ? "لوحتي" : "My board").tap();
        const card = page.getByRole("button",{name:new RegExp(title)});
        await expect(card.getByRole("img")).toHaveJSProperty("naturalWidth",720);
        await capture("board");
        const bounds = await card.getByText(title,{exact:true}).boundingBox();
        expect(bounds!.width).toBeGreaterThan(180);
        await card.tap();
        await expect(dialog.getByRole("img")).toHaveJSProperty("naturalWidth",720);
        await capture("details");
        await button(page,ar?"إغلاق":"Close").tap();
        await button(page, ar ? "اللغة والمظهر" : "Language and appearance").tap();
        await page.getByRole("radio", {name: ar ? "برقوقي" : "Plum"}).check();
        await button(page, ar ? "حفظ التفضيلات" : "Save preferences").tap();
        await button(page, ar ? "إضافة" : "Add").tap();
        await (await choose(page,gallery)).setFiles({name:"broken.png",mimeType:"image/png",buffer:Buffer.from("bad")});
        await expect(page.getByRole("alert")).toBeVisible();
        await capture("failure");
        await page.setViewportSize({width:320,height:640});
        await page.addStyleTag({content:":root {font-size:200%}"});
        await (await choose(page, gallery)).setFiles(image);
        await expect(dialog.getByRole("img")).toHaveJSProperty("naturalWidth",720);
        await capture("large");
        expect(await dialog.evaluate(el=>el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await button(page,ar?"استخدام الصورة":"Use photo").tap();
        await button(page,ar?"إزالة الصورة":"Remove photo").tap();
        await expect(page.getByRole("img")).toHaveCount(0);
      });
    });
  }
}

test("full-size camera selection can follow a saved gallery step without trapping the editor", async ({page}) => {
  await draft(page);
  await (await choose(page,"المعرض")).setFiles("public/vima-512.png");
  await button(page,"استخدام الصورة").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"إضافة").tap();
  const file = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3024;
    canvas.height = 4032;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#047357";
    c.fillRect(0,0,1512,4032);
    c.fillStyle = "#f4a91d";
    c.fillRect(1512,0,1512,4032);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const input = {name:"camera.jpg",mimeType:"image/jpeg",buffer:Buffer.from(file,"base64")};
  await (await choose(page,"الكاميرا")).setFiles(input);
  await expect(page.getByRole("dialog").getByRole("img")).toHaveJSProperty("naturalHeight",1600);
  await button(page,"استخدام الصورة").tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(button(page,"الكاميرا")).toBeFocused();
  await page.getByLabel("الهدف", {exact:true}).fill("رحلة");
  await expect(page.getByLabel("الهدف", {exact:true})).toHaveValue("رحلة");
  await page.getByLabel("الخطوة الأولى", {exact:true}).fill("الخريطة");
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByRole("img")).toHaveCount(2);
  await page.getByText("رحلة",{exact:true}).tap({timeout:4000});
  const image = page.getByRole("dialog").getByRole("img");
  await expect(image).toHaveJSProperty("naturalWidth",1200);
  expect(await image.evaluate(el => {
    const canvas = document.createElement("canvas");
    canvas.width = 10;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(el as HTMLImageElement, 0,0,10,10);
    const left = ctx.getImageData(1,5,1,1).data;
    const right = ctx.getImageData(8,5,1,1).data;
    return left[1] > left[0] && right[0] > right[1];
  })).toBe(true);
});

test("replacing a removed gallery photo with a camera capture leaves the edit dialog usable", async ({ page }) => {
  await draft(page);
  await (await choose(page, "المعرض")).setFiles("public/vima-512.png");
  await button(page,"استخدام الصورة").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"لوحتي").tap();
  await page.getByText("مشروع التصوير", {exact:true}).tap({timeout:4000});
  await button(page, "تعديل الخطوة").tap();
  await button(page, "إزالة الصورة").tap();
  await expect(page.getByRole("dialog").getByRole("img")).toHaveCount(0);
  await (await choose(page, "الكاميرا")).setFiles("public/vima-180.png");
  await button(page,"استخدام الصورة").tap();
  const edit = page.getByRole("dialog", {name:"تعديل الخطوة"});
  await expect(edit.getByRole("img")).toHaveJSProperty("naturalWidth", 180);
  await expect(edit.getByLabel("الهدف", {exact:true})).toHaveValue("مشروع التصوير");
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByRole("img")).toHaveJSProperty("naturalWidth",180);
});

test("failed replacement leaves the original intact and its preview available for retry", async ({page}) => {
  await draft(page);
  await (await choose(page,"المعرض")).setFiles("public/vima-512.png");
  await button(page,"استخدام الصورة").tap();
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page,"لوحتي").tap();
  await page.getByText("مشروع التصوير", {exact:true}).tap();
  await button(page, "تعديل الخطوة").tap();
  await (await choose(page,"الكاميرا")).setFiles("public/vima-180.png");
  await button(page,"استخدام الصورة").tap();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = original;
      const request = original.apply(this, args);
      request.addEventListener("success", () => this.transaction.abort());
      return request;
    };
  });
  await button(page,"حفظ التعديل").tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("img")).toHaveJSProperty("naturalWidth",180);
  await button(page,"إلغاء").tap();
  await button(page,"إغلاق").tap();
  await page.reload();
  await button(page,"لوحتي").tap();
  await expect(page.getByRole("img")).toHaveJSProperty("naturalWidth",512);
});

test("camera denial leaves a usable form and the existing photo", async ({ page }) => {
  await draft(page);
  await (await choose(page, "المعرض")).setFiles("public/vima-192.png");
  await button(page,"استخدام الصورة").tap();
  await page.evaluate(() => {
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type === "file") throw new DOMException("Permission denied", "NotAllowedError");
      click.call(this);
    };
  });
  await button(page,"الكاميرا").tap();
  await expect(page.getByRole("alert")).toContainText("تعذّر فتح");
  await expect(page.getByLabel("الهدف", {exact:true})).toHaveValue("مشروع التصوير");
  await expect(page.getByLabel("الخطوة الأولى", {exact:true})).toHaveValue("اختيار الموقع");
  await expect(page.getByRole("img")).toHaveJSProperty("naturalWidth",192);
  await button(page,"حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
});
