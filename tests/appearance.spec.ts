import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({ locale: language, colorScheme: scheme, deviceScaleFactor: 1 });
      test("entry, navigation and detail work with touch", async ({ page }, info) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto("/");
        const ar = language === "ar";
        await expect(page.getByRole("textbox").first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const capture = async (label: string) => {
          await page.screenshot({path: info.outputPath(label + ".png")});
          expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
        };
        await capture("start");
        const issues = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        expect(issues.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
        await page.getByRole("textbox").first().fill(ar ? "قراءة ستة كتب" : "Read six books");
        await page.getByLabel(ar ? "الخطوة الأولى" : "First step", { exact: true }).fill(ar ? "قراءة الفصل الأول" : "Read the first chapter");
        await page.getByLabel(ar ? "تاريخ بدء العمل على الهدف" : "Goal start date", {exact: true}).fill("2028-07-14");
        await page.getByLabel(ar ? "الوقت" : "Time", {exact: true}).fill("15:30");
        await expect(page.getByText(ar ? "3:30 م" : "3:30 pm", {exact: true})).toBeVisible();
        await page.getByRole("button", {name: ar ? "حفظ الخطوة" : "Save step"}).tap();
        await expect(page.getByRole("status")).toBeVisible();
        await capture("saved");
        await page.getByRole("button", {name: ar ? /الفصل/ : /chapter/}).tap();
        await expect(page.getByRole("dialog")).toBeVisible();
        await capture("detail");
        await page.getByRole("button", {name: ar ? "إغلاق" : "Close"}).tap();
        const tabs = page.getByRole("navigation").getByRole("button");
        for (const [i, name] of ["today", "board", "new", "calendar", "harvest"].entries()) {
          await tabs.nth(i).tap();
          await capture(name);
        }
      });
    });
  }
}
