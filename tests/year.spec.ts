import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const openYear = (page: Page) => page.getByRole("button", { name: /^عامي في VIMA/ }).tap({ timeout: 5000 });
const mode = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const save = (page: Page) => page.getByRole("button", { name: "حفظ الفترة" }).tap();

async function preview(page: Page, start: string, end: string) {
  const dates = page.getByRole("dialog").locator("time");
  await expect(dates).toHaveCount(2);
  await expect(dates.first()).toHaveAttribute("datetime", start);
  await expect(dates.last()).toHaveAttribute("datetime", end);
  await expect(dates.first()).toBeVisible();
  await expect(dates.last()).toBeVisible();
}

test("presets preview both dates on the local calendar and never drift after saving", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-11-19T21:15:00Z"));
  await page.goto("/");
  await openYear(page);
  await expect(mode(page, "12 شهرًا من اليوم")).toBeChecked();
  await preview(page, "2027-11-20", "2028-11-19");
  await mode(page, "حتى نهاية السنة الحالية").check();
  await preview(page, "2027-11-20", "2027-12-31");
  await save(page);
  await page.clock.setFixedTime(new Date("2028-01-03T08:00:00Z"));
  await page.reload();
  await openYear(page);
  await preview(page, "2027-11-20", "2027-12-31");
  await mode(page, "12 شهرًا من اليوم").check();
  await preview(page, "2028-01-03", "2029-01-02");
  await page.getByRole("button", { name: "إلغاء" }).tap();
  await openYear(page);
  await preview(page, "2027-11-20", "2027-12-31");
});

test("custom dates reject reversed and empty ranges, retaining both edits for correction", async ({ page }) => {
  await page.goto("/");
  await openYear(page);
  await mode(page, "فترة مخصّصة").check({timeout:4000});
  const field = (name: string) => page.getByLabel(name, {exact:true});
  const start = field("تاريخ البداية");
  const end = field("تاريخ النهاية");
  await start.fill("2028-07-14");
  await end.fill("2028-07-01");
  await save(page);
  await expect(page.getByRole("alert")).toContainText("لا يمكن أن تسبق النهاية تاريخ البداية");
  await expect(end).toBeFocused();
  await expect(start).toHaveValue("2028-07-14");
  await expect(end).toHaveValue("2028-07-01");
  await end.fill("");
  await save(page);
  await expect(page.getByRole("alert")).toBeVisible();
  await end.fill("2028-07-14");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await preview(page, "2028-07-14", "2028-07-14");
  await mode(page, "12 شهرًا من اليوم").check();
  await mode(page, "فترة مخصّصة").check();
  await preview(page, "2028-07-14", "2028-07-14");
  await save(page);
  await page.reload();
  await openYear(page);
  await preview(page, "2028-07-14", "2028-07-14");
  await expect(mode(page, "فترة مخصّصة")).toBeChecked();
});

test("a shorter year previews exclusions and leaves a distant appointment untouched", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-11-20T08:00:00+03:00"));
  await page.goto("/");
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await field("الهدف").fill("مشروع التخرّج");
  await field("الخطوة الأولى").fill("تسليم النموذج");
  await field("تاريخ بدء العمل على الهدف").fill("2028-11-19");
  await field("الوقت").fill("11:45");
  await page.getByRole("button", { name: "حفظ الخطوة" }).tap();
  await expect(page.getByRole("status")).toBeVisible();
  await openYear(page);
  await save(page);
  await openYear(page);
  await mode(page, "حتى نهاية السنة الحالية").check();
  await expect(page.getByRole("dialog")).toContainText("تخرج من الفترة 1");
  await save(page);
  await page.reload();
  await page.getByRole("button", { name: "لوحتي", exact: true }).tap();
  const entry = page.getByRole("button", { name: /تسليم النموذج/ });
  await expect(entry).toHaveCount(1);
  await expect(entry.locator("time")).toHaveAttribute("datetime", "2028-11-19T11:45");
  await openYear(page);
  await mode(page, "12 شهرًا من اليوم").check();
  await expect(page.getByRole("dialog")).toContainText("تدخل في الفترة 1");
});

test("a leap day starts a complete year and a failed offline save can be retried", async ({ page, context }) => {
  await page.clock.setFixedTime(new Date("2028-02-29T12:00:00+03:00"));
  await page.goto("/");
  await openYear(page);
  await preview(page, "2028-02-29", "2029-02-28");
  await context.setOffline(true);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = original;
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await save(page);
  await expect(page.getByRole("alert")).toContainText("تعذّر الحفظ");
  await preview(page, "2028-02-29", "2029-02-28");
  await save(page);
  await expect(page.getByRole("dialog")).toBeHidden();
  await context.setOffline(false);
  await page.clock.setFixedTime(new Date("2028-03-01T12:00:00+03:00"));
  await page.reload();
  await openYear(page);
  await preview(page, "2028-02-29", "2029-02-28");
});

test("December 31 can be a single day and language changes keep dates and goal drafts", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-12-31T12:00:00+03:00"));
  await page.goto("/");
  await page.getByLabel("الهدف", {exact:true}).fill("مشروع VIMA");
  await openYear(page);
  await mode(page, "حتى نهاية السنة الحالية").check();
  await preview(page, "2027-12-31", "2027-12-31");
  await save(page);
  await page.getByRole("button", {name:"اللغة والمظهر"}).tap();
  await mode(page, "English").check();
  await page.getByRole("button", {name:"Save preferences"}).tap();
  await expect(page.getByLabel("Goal",{exact:true})).toHaveValue("مشروع VIMA");
  await page.getByRole("button", {name:"My VIMA year"}).tap();
  await preview(page, "2027-12-31", "2027-12-31");
  await expect(mode(page, "Until the end of this year")).toBeChecked();
});

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({ locale: language, colorScheme: scheme, reducedMotion: "reduce", deviceScaleFactor: 1 });
      test("year selection stays accessible on small screens in both palettes", async ({ page }, info) => {
        test.setTimeout(60_000);
        await page.clock.setFixedTime(new Date("2027-11-20T08:00:00+03:00"));
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto("/");
        const ar = language === "ar";
        const open = page.getByRole("button", { name: ar ? "عامي في VIMA" : "My VIMA year" });
        const dialog = page.getByRole("dialog");
        const capture = async (label: string) => {
          await page.evaluate(() => document.fonts.ready);
          expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
          await page.screenshot({path: info.outputPath(label + ".png")});
        };
        const audit = async () => {
          const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
          expect(result.violations.map(v => [v.id,v.nodes.map(n => n.target)])).toEqual([]);
        };
        await open.tap();
        await expect(dialog).toHaveAccessibleName(ar ? "عامي في VIMA" : "My VIMA year");
        await expect(dialog.getByRole("radio", {checked:true})).toHaveCount(1);
        for (const control of await dialog.getByRole("radio").all()) {
          await expect(control).toHaveAccessibleName(/.+/);
          const box = await control.boundingBox();
          expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        }
        await capture("year");
        await audit();
        await page.keyboard.press("Escape");
        await page.getByRole("button", {name: ar ? "اللغة والمظهر" : "Language and appearance"}).tap();
        await mode(page, ar ? "برقوقي" : "Plum").check();
        await page.getByRole("button", {name: ar ? "حفظ التفضيلات" : "Save preferences"}).tap();
        await open.tap();
        await mode(page, ar ? "فترة مخصّصة" : "Custom dates").check();
        const end = dialog.getByLabel(ar ? "تاريخ النهاية" : "End date", {exact:true});
        await end.fill("2028-06-30");
        await capture("custom");
        await audit();
        await end.fill("2027-11-01");
        const apply = dialog.getByRole("button", {name: ar ? "حفظ الفترة" : "Save period"});
        await apply.tap();
        await expect(end).toBeFocused();
        await expect(end).toHaveAccessibleDescription(/.+/);
        await capture("invalid");
        await page.setViewportSize({width:320,height:640});
        await page.addStyleTag({content:":root{font-size:200%}"});
        await dialog.getByRole("alert").scrollIntoViewIfNeeded();
        await capture("large");
        await end.fill("2028-06-30");
        await apply.tap();
        await expect(dialog).toBeHidden();
        await open.tap();
        await preview(page, "2027-11-20", "2028-06-30");
      });
    });
  }
}

test("unknown steps block changes until a retry restores the impact preview", async ({ page }) => {
  await page.addInitScript(() => {
    const original = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function () {
      IDBFactory.prototype.open = original;
      throw new DOMException("Unavailable", "SecurityError");
    };
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toBeVisible();
  await openYear(page);
  const dialog = page.getByRole("dialog");
  const apply = dialog.getByRole("button", { name: "حفظ الفترة" });
  await expect(apply).toBeDisabled();
  await expect(dialog.getByRole("alert")).toContainText("تعذّر");
  await dialog.getByRole("button", { name: "إعادة المحاولة" }).tap();
  await expect(apply).toBeEnabled();
  await apply.tap();
  await expect(dialog).toBeHidden();
});

test("a preset chosen after midnight uses the new year and leaves the custom draft alone", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-12-31T23:59:00+03:00"));
  await page.goto("/");
  await openYear(page);
  await mode(page, "فترة مخصّصة").check();
  await page.getByLabel("تاريخ النهاية", {exact:true}).fill("2028-07-14");
  await page.clock.setFixedTime(new Date("2028-01-01T00:01:00+03:00"));
  await mode(page, "حتى نهاية السنة الحالية").check();
  await preview(page, "2028-01-01", "2028-12-31");
  await mode(page, "فترة مخصّصة").check();
  await preview(page, "2027-12-31", "2028-07-14");
});

test("feedback confirms a saved period and the year shortcut describes today's date", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-11-20T08:00:00+03:00"));
  await page.goto("/");
  await openYear(page);
  await page.getByRole("button", {name: "إلغاء"}).tap();
  await expect(page.getByText("حُفظت الفترة")).toHaveCount(0);
  await openYear(page);
  await save(page);
  await expect(page.getByRole("status")).toContainText("حُفظت الفترة");
  await expect(page.getByRole("button", { name: "عامي في VIMA" })).toHaveAccessibleName(/عامي في VIMA.*20.*2027/);
});
