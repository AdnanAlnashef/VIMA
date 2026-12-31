import AxeBuilder from "@axe-core/playwright";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";

const home = "http://localhost:4186/VIMA/";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function saveDrawing(page: Page) {
  await page.getByLabel("الهدف", {exact:true}).fill("الرسم");
  await page.getByLabel("الخطوة الأولى", {exact:true}).fill("رسم منظر");
  await button(page, "حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
}

test("open the installed plan twice in airplane mode, save a change and read the example", async ({ context, page }) => {
  await page.goto(home);
  await expect(page.getByText("جاهز دون اتصال", {exact:true})).toBeVisible({timeout: 8000});
  await saveDrawing(page);
  await page.close();
  await context.setOffline(true);
  const reopened = await context.newPage();
  await reopened.goto(home);
  await button(reopened, "لوحتي").tap();
  await expect(reopened.getByText("رسم منظر")).toBeVisible();
  await button(reopened, "إضافة").tap();
  await button(reopened, "جرّب مثالًا").tap();
  for (const artwork of [".cover", ".book-art"]) {
    const loaded = await reopened.locator(artwork).evaluate(async el => {
      const match = getComputedStyle(el).backgroundImage.match(/url\(["']?([^"')]+)/);
      if (!match) return false;
      const image = new Image();
      image.src = match[1];
      await image.decode();
      return image.naturalWidth > 0;
    });
    expect(loaded).toBe(true);
  }
  await button(reopened, "أنجزت").tap();
  await expect(reopened.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10");
  await button(reopened, "العودة إلى هدفي").tap();
  await expect(button(reopened, "جرّب مثالًا")).toBeFocused();
  await reopened.getByLabel("الهدف", {exact:true}).fill("القراءة");
  await expect(reopened.getByLabel("الهدف", {exact:true})).toHaveValue("القراءة");
  await reopened.getByLabel("الخطوة الأولى", {exact:true}).fill("فصل جديد");
  await button(reopened, "حفظ الخطوة").tap();
  await expect(reopened.getByRole("status")).toBeVisible();
  await reopened.close();
  const again = await context.newPage();
  await again.goto(home + "index.html");
  await button(again, "لوحتي").tap();
  await expect(again.getByText("فصل جديد")).toBeVisible();
  await expect(again.getByText("رسم منظر")).toBeVisible();
  expect(await again.evaluate(async () =>
    (await document.fonts.load('16px "Readex Pro Variable"', "الهدف Plan")).length)).toBeGreaterThanOrEqual(2);
});

test("home screen launch stays within its installed folder with a complete icon set", async ({ page, request }) => {
  await page.goto(home);
  const manifest = page.locator('link[rel="manifest"]');
  await expect(manifest).toHaveCount(1);
  const url = new URL((await manifest.getAttribute("href"))!, home);
  const meta = await (await request.get(url.href)).json();
  expect(meta.display).toBe("standalone");
  expect(meta.name).toBe("VIMA");
  expect(new URL(meta.start_url, url).href).toBe(home);
  expect(new URL(meta.scope, url).href).toBe(home);
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  for (const [file, size] of [[apple,180], ...meta.icons.map((icon: {src: string, sizes: string}) =>
    [icon.src, parseInt(icon.sizes)])]) {
    const bytes = await (await request.get(new URL(file, home).href)).body();
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  }
  expect(meta.icons.map((icon: {sizes: string}) => icon.sizes)).toEqual(["192x192","512x512"]);
});

test("an interrupted download stays incomplete and can be retried without losing what was typed", async ({ page }) => {
  let interrupted = true;
  const server = createServer(async (req, res) => {
    if (interrupted && req.url?.includes("/assets/reading-")) {
      res.writeHead(503).end();
      return;
    }
    const source = await fetch(new URL(req.url!, home));
    res.writeHead(source.status, {"Content-Type": source.headers.get("content-type") || "application/octet-stream"});
    res.end(Buffer.from(await source.arrayBuffer()));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address() as AddressInfo;
    await page.goto("http://127.0.0.1:" + address.port + "/VIMA/");
    await page.getByLabel("الهدف", {exact:true}).fill("الرسم");
    await expect(page.getByRole("alert")).toContainText("لم يكتمل", {timeout: 8000});
    await expect(page.getByText("جاهز دون اتصال")).toHaveCount(0);
    interrupted = false;
    await button(page, "إعادة المحاولة").tap();
    await expect(page.getByText("جاهز دون اتصال", {exact:true})).toBeVisible({timeout: 8000});
    await expect(page.getByLabel("الهدف", {exact:true})).toHaveValue("الرسم");
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test("an unavailable external page does not replace the plan or erase the draft", async ({ page, context }) => {
  await page.goto(home);
  await page.getByLabel("الهدف", {exact:true}).fill("الرسم");
  await page.getByLabel("الخطوة الأولى", {exact:true}).fill("تعلم الظلال");
  await page.getByText("جاهز دون اتصال", {exact:true}).tap();
  await context.setOffline(true);
  await page.getByRole("link", { name: "صفحة المشروع على GitHub" }).tap({timeout:4000});
  await expect(page.getByRole("alert")).toContainText("يحتاج فتح الرابط إلى اتصال");
  await expect(page.getByLabel("الهدف", {exact:true})).toHaveValue("الرسم");
  await expect(page.getByLabel("الخطوة الأولى", {exact:true})).toHaveValue("تعلم الظلال");
  await button(page, "حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  expect(context.pages()).toHaveLength(1);
});

test("change an existing step offline, cancel or retry a failed write without creating a copy", async ({ page, context }) => {
  await page.goto(home);
  await page.getByText("جاهز دون اتصال", {exact:true}).waitFor();
  await saveDrawing(page);
  await context.setOffline(true);
  await page.reload();
  await button(page, "لوحتي").tap();
  await page.getByText("رسم منظر").tap();
  const edit = button(page, "تعديل الخطوة");
  await edit.tap({timeout:4000});
  const action = page.getByRole("dialog").getByLabel("الخطوة الأولى", {exact:true});
  await expect(page.getByRole("dialog").getByLabel("الهدف", {exact:true})).toBeFocused();
  await action.fill("للاختبار");
  await button(page, "إلغاء").tap();
  await expect(edit).toBeFocused();
  await expect(page.getByText("رسم منظر").first()).toBeVisible();
  await edit.tap();
  await expect(action).toHaveValue("رسم منظر");
  await action.fill("تظليل الرسم");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = put;
      const request = put.apply(this, args);
      request.addEventListener("success", () => this.transaction.abort());
      return request;
    };
  });
  const save = button(page, "حفظ التعديل");
  await save.tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(action).toHaveValue("تظليل الرسم");
  await expect(page.getByRole("status")).toHaveCount(0);
  await save.tap();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("حُفظ التعديل");
  await page.reload();
  await button(page, "لوحتي").tap();
  await expect(page.getByText("تظليل الرسم")).toBeVisible();
  await expect(page.getByText("رسم منظر")).toHaveCount(0);
  await expect(page.getByText("الرسم", {exact:true})).toHaveCount(1);
});

test("when the initial app script never arrives the page offers a retry", async ({ page }) => {
  await page.route("**/assets/index-*.js", route => route.abort(), {times: 1});
  await page.goto(home);
  await expect(page.getByText("لم يكتمل تحميل التطبيق.")).toBeVisible({timeout:6000});
  await button(page, "إعادة المحاولة").tap();
  await expect(page.getByText("جاهز دون اتصال", {exact:true})).toBeVisible({timeout:8000});
});

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({locale:language, colorScheme:scheme, reducedMotion:"reduce", deviceScaleFactor:1});
      test("startup and storage limits have an accessible recovery action", async ({page},info) => {
        const ar = language === "ar";
        await page.setViewportSize({width:375,height:812});
        await page.addInitScript(() => {
          Reflect.deleteProperty(Navigator.prototype, "serviceWorker");
          Reflect.deleteProperty(Window.prototype, "localStorage");
        });
        await page.route("**/assets/index-*.js", route => route.abort(), {times: 1});
        await page.goto(home);
        const retry = button(page, ar ? "إعادة المحاولة" : "Try again");
        await expect(retry).toBeVisible({timeout:6000});
        await page.screenshot({path: info.outputPath("startup.png")});
        await retry.tap();
        await expect(page.getByRole("alert")).toContainText(ar ? "لم يكتمل التحميل" : "Download incomplete");
        await retry.scrollIntoViewIfNeeded();
        await page.screenshot({path: info.outputPath("retry.png")});
        await retry.tap();
        await expect(page.getByRole("alert")).toBeVisible();
      });
      test("offline information and editing remain readable and reachable", async ({page,context}, info) => {
        test.setTimeout(60_000);
        const ar = language === "ar";
        const capture = async (label: string) => {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({path: info.outputPath(label + ".png")});
          const result = await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
          expect(result.violations.map(v => [v.id,v.nodes.map(n => n.target)])).toEqual([]);
        };
        await page.setViewportSize({width:375,height:812});
        await page.goto(home);
        await page.getByText(ar ? "جاهز دون اتصال" : "Ready offline", {exact:true}).tap();
        await context.setOffline(true);
        await page.getByRole("link").tap();
        await expect(page.getByRole("alert")).toBeVisible();
        await page.evaluate(() => window.scrollTo(0,document.body.scrollHeight));
        await capture("offline");
        await page.getByLabel(ar ? "الهدف" : "Goal", {exact:true}).fill(ar ? "الرسم" : "Drawing");
        await page.getByLabel(ar ? "الخطوة الأولى" : "First step",{exact:true}).fill(ar ? "رسم منظر" : "Sketch a landscape");
        await button(page, ar ? "حفظ الخطوة" : "Save step").tap();
        await expect(page.getByRole("status")).toBeVisible();
        await button(page, ar ? "اللغة والمظهر" : "Language and appearance").tap();
        await page.getByRole("radio", {name: ar ? "برقوقي" : "Plum"}).check();
        await button(page, ar ? "حفظ التفضيلات" : "Save preferences").tap();
        await button(page, ar ? "لوحتي" : "My board").tap();
        await page.getByText(ar ? "رسم منظر" : "Sketch a landscape").tap();
        await capture("details");
        await button(page, ar ? "تعديل الخطوة" : "Edit step").tap();
        await capture("edit");
        await page.setViewportSize({width:320,height:640});
        await page.addStyleTag({content:":root {font-size:200%}"});
        await capture("large");
        expect(await page.getByRole("dialog").evaluate(el=>el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await button(page, ar ? "حفظ التعديل" : "Save changes").tap();
        await expect(page.getByRole("dialog")).toHaveCount(0);
      });
    });
  }
}

test("failed plan access never confirms offline readiness until a successful retry", async ({page}) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function () {
      IDBFactory.prototype.open = open;
      throw new DOMException("Unavailable", "SecurityError");
    };
  });
  await page.goto(home);
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("جارٍ تجهيز الخطة دون اتصال")).toHaveCount(0);
  await expect(page.getByText("جاهز دون اتصال")).not.toBeVisible();
  await button(page, "إعادة المحاولة").tap();
  await expect(page.getByLabel("الهدف", {exact:true})).toBeVisible();
  await expect(page.getByText("جاهز دون اتصال", {exact:true})).toBeVisible();
});

test("failed initial script respects the chosen language even on a different device locale", async ({page}) => {
  await page.addInitScript(() => { Reflect.deleteProperty(Navigator.prototype, "serviceWorker"); });
  await page.goto(home);
  await button(page, "اللغة والمظهر").tap();
  await page.getByRole("radio", {name: "English"}).check();
  await page.getByRole("radio", {name: "Dark", exact:true}).check();
  await button(page, "Save preferences").tap();
  await expect(button(page, "Language and appearance")).toBeVisible();
  await page.route("**/assets/index-*.js", route => route.abort());
  await page.reload();
  await expect(button(page, "Try again")).toBeVisible({timeout:6000});
  await expect(page.locator("html")).toHaveAttribute("data-theme","dark");
});

test("moving today's step out of view returns focus to Today", async ({page}) => {
  await page.clock.setFixedTime(new Date("2027-06-05T13:00:00+03:00"));
  await page.goto(home);
  await saveDrawing(page);
  await page.getByText("رسم منظر").tap();
  await button(page, "تعديل الخطوة").tap();
  await page.getByRole("dialog").getByLabel("تاريخ بدء العمل على الهدف", {exact:true}).fill("2027-06-06");
  await button(page, "حفظ التعديل").tap();
  await expect(page.getByRole("heading", {name:"اليوم"})).toBeFocused();
  await button(page, "التقويم").tap();
  await expect(page.getByText("رسم منظر")).toHaveCount(1);
});
