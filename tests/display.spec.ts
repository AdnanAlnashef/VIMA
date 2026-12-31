import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

function textColour(page: Page) {
  return page.locator("body").evaluate(el => getComputedStyle(el).color);
}

test("language changes while editing and persists without translating user data", async ({ page }) => {
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("الهدف", { exact: true }).fill("مشروع VIMA");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("اختيار التصميم");
  await page.getByLabel("تاريخ بدء العمل على الهدف", { exact: true }).fill("2028-07-14");
  await page.getByLabel("الوقت", { exact: true }).fill("15:30");
  await page.addStyleTag({ content: ":root{font-size:200%}" });
  await page.setViewportSize({ width: 320, height: 640 });
  await button("اللغة والمظهر").tap({ timeout: 5000 });
  await page.getByRole("radio", { name: "English" }).check();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await button("Save preferences").tap();
  await expect(page.getByLabel("Goal", { exact: true })).toHaveValue("مشروع VIMA");
  await expect(page.getByLabel("First step", { exact: true })).toHaveValue("اختيار التصميم");
  await expect(page.getByLabel("Time", { exact: true })).toHaveValue("15:30");
  await button("Save step").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await button("My board").tap();
  const entry = page.getByRole("button", { name: /مشروع VIMA/ });
  await expect(entry.locator("time")).toHaveAttribute("datetime", "2028-07-14T15:30");
  await button("Language and appearance").tap();
  await page.getByRole("radio", { name: "العربية" }).check();
  await button("حفظ التفضيلات").tap();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(entry).toContainText("اختيار التصميم");
});

test("display choices preview, cancel and persist independently", async ({ page }) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "اللغة والمظهر" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const appearance = () => textColour(page);
  const select = (name: string) => page.getByRole("radio", { name, exact: true }).check({ timeout: 5000 });
  const initial = await appearance();
  await open.tap();
  await select("داكن");
  await expect.poll(appearance).not.toBe(initial);
  await page.getByRole("button", { name: "إلغاء" }).tap();
  await expect.poll(appearance).toBe(initial);
  await open.tap();
  await select("داكن");
  await select("برقوقي");
  await select("ثنائي اللون");
  const plum = await appearance();
  await page.getByRole("button", { name: "حفظ التفضيلات" }).tap();
  await page.reload();
  await open.tap();
  await expect.poll(appearance).toBe(plum);
  for (const name of ["داكن", "برقوقي", "ثنائي اللون"]) {
    await expect(page.getByRole("radio", { name, exact: true })).toBeChecked();
  }
  await select("فاتح");
  await expect.poll(appearance).not.toBe(plum);
  await page.keyboard.press("Escape");
  await expect.poll(appearance).toBe(plum);
});

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({ locale: language, colorScheme: scheme, deviceScaleFactor: 1 });
      test("preferences are accessible with large text and follow device changes", async ({ page }, info) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto("/");
        const ar = language === "ar";
        const open = page.getByRole("button", { name: ar ? "اللغة والمظهر" : "Language and appearance" });
        await open.tap();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toHaveAccessibleName(ar ? "اللغة والمظهر" : "Language and appearance");
        await expect(dialog.getByRole("group")).toHaveCount(4);
        await expect(dialog.getByRole("radio", { checked: true })).toHaveCount(4);
        for (const control of await dialog.getByRole("radio").all()) {
          await expect(control).toHaveAccessibleName(/.+/);
          const box = await control.boundingBox();
          expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        }
        const colour = () => textColour(page);
        const initial = await colour();
        const actions = dialog.getByRole("button");
        const actionColours = () => actions.evaluateAll(buttons => buttons.map(button => {
          const style = getComputedStyle(button);
          return [style.color, style.backgroundColor];
        }));
        const originalColours = await actionColours();
        await page.emulateMedia({ colorScheme: scheme === "dark" ? "light" : "dark" });
        await expect.poll(colour).not.toBe(initial);
        await page.emulateMedia({ colorScheme: scheme });
        await expect.poll(colour).toBe(initial);
        // Keep text and background in sync on the first frame back in the device theme.
        expect(await actionColours()).toEqual(originalColours);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({path: info.outputPath("display.png")});
        const checkContrast = async () => {
          const issues = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
          expect(issues.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
        };
        await checkContrast();
        await page.getByRole("radio", { name: ar ? "برقوقي" : "Plum" }).check();
        await page.getByRole("radio", { name: ar ? "ثنائي اللون" : "Two-tone" }).check();
        await expect.poll(colour).not.toBe(initial);
        await checkContrast();
        await page.screenshot({path: info.outputPath("plum.png")});
        await page.setViewportSize({ width: 320, height: 640 });
        await page.addStyleTag({ content: ":root{font-size:200%}" });
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.screenshot({path: info.outputPath("large.png")});
        if (!ar) {
          const heading = dialog.getByRole("heading");
          expect(await heading.evaluate(el => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(3.1);
        }
        await page.getByRole("button", { name: ar ? "حفظ التفضيلات" : "Save preferences" }).tap();
        await expect(dialog).toBeHidden();

        await page.getByRole("button", { name: ar ? "حفظ الخطوة" : "Save step" }).tap();
        await expect(page.getByRole("alert")).toBeVisible();
        await expect(page.getByLabel(ar ? "الهدف" : "Goal", { exact: true })).toBeFocused();
        await page.setViewportSize({ width: 320, height: 345 });
        await expect(page.getByRole("navigation")).toBeHidden();
        expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
        const error = page.getByRole("alert").first();
        await error.scrollIntoViewIfNeeded();
        await expect(error).toBeInViewport({ ratio: 0.95 });
        await page.getByLabel(ar ? "الهدف" : "Goal", { exact: true }).fill("VIMA");
        await page.getByLabel(ar ? "الخطوة الأولى" : "First step", { exact: true }).fill("Demo");
        await page.getByRole("button", { name: ar ? "حفظ الخطوة" : "Save step" }).tap();
        await expect(page.getByRole("status")).toBeVisible();
        await page.setViewportSize({ width: 375, height: 812 });
        await page.reload();
        await expect(open).toBeVisible();
        await page.getByRole("button", { name: ar ? "إضافة" : "Add", exact: true }).tap();
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: info.outputPath("applied.png") });
      });
    });
  }
}

test("when the preference store is full the user can cancel and keep editing", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await page.goto("/");
  const goal = page.getByLabel("الهدف", { exact: true });
  await goal.fill("A new goal");
  await page.getByRole("button", { name: "اللغة والمظهر" }).tap();
  await page.getByRole("radio", { name: "English" }).check();
  await page.getByRole("button", { name: "Save preferences" }).tap();
  await expect(page.getByRole("alert")).toContainText("Couldn’t save");
  await page.getByRole("button", { name: "Cancel" }).tap();
  await expect(goal).toHaveValue("A new goal");
  await expect(page.getByRole("dialog")).toBeHidden();
});
