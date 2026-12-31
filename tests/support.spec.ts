import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

const choice = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });

test("skipping the optional question keeps neutral support on this device", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("لتخصيص الخطاب والمظهر. يُحفظ اختيارك على هذا الجهاز فقط.")).toBeVisible();
  const why = page.getByText(/لتخصيص الخطاب والمظهر/);
  expect((await why.boundingBox())!.y).toBeLessThan((await page.getByText("الجنس · اختياري").boundingBox())!.y);
  for (const name of ["ذكر", "أنثى", "تخطّي"]) await expect(button(page, name)).toBeVisible();
  await button(page, "تخطّي").tap();
  await page.reload();
  await expect(page.getByLabel("الهدف", { exact: true })).toBeVisible();
  await expect(button(page, "تخطّي")).toHaveCount(0);
  await page.getByLabel("الهدف", { exact: true }).fill("مشروع");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("مراجعة المخطط");
  await button(page, "حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toContainText("حُفظت الخطوة. يمكن مراجعة الموعد في التقويم.");
});

test("personal wording previews the actual saved message and keeps the appointment", async ({ page }) => {
  await page.goto("/");
  const customise = button(page, "تخصيص الخطاب");
  await page.getByLabel("الهدف", { exact: true }).fill("مشروع");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("مراجعة المخطط");
  await page.getByLabel("تاريخ بدء العمل على الهدف", { exact: true }).fill("2028-07-14");
  await page.getByLabel("الوقت", { exact: true }).fill("15:30");
  await button(page, "أنثى").tap();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(choice(page, "متوازنة")).toBeChecked();
  await expect(dialog).toContainText("يمكنكِ مراجعة الموعد في التقويم.");
  await choice(page, "دافئة").check();
  const warm = "حُفظت خطوتكِ. أحسنتِ اختيار موعد لها.";
  await expect(dialog).toContainText(warm);
  await button(page, "حفظ التخصيص").tap();
  await button(page, "حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toContainText(warm);
  await page.reload();
  await customise.tap();
  await expect(choice(page, "أنثى")).toBeChecked();
  await expect(choice(page, "دافئة")).toBeChecked();
  await choice(page, "ذكر").check();
  await choice(page, "حازمة").check();
  await expect(dialog).toContainText("ابدأ في موعدك المحدّد.");
  await button(page, "إلغاء").tap();
  await customise.tap();
  await expect(choice(page, "دافئة")).toBeChecked();
  await expect(choice(page, "أنثى")).toBeChecked();
  await choice(page, "تخطّي").check();
  await button(page, "حفظ التخصيص").tap();
  await button(page, "لوحتي").tap();
  const step = page.getByRole("button", { name: /مراجعة المخطط/ });
  await expect(step.locator("time")).toHaveAttribute("datetime", "2028-07-14T15:30");
});

test("style suggestions require consent and stay independent of tone", async ({ page }) => {
  await page.goto("/");
  const customise = button(page, "تخصيص الخطاب");
  const save = button(page, "حفظ التخصيص");
  const appearance = button(page, "اللغة والمظهر");
  const colour = () => page.locator("body").evaluate(el => getComputedStyle(el).color);
  const initial = await colour();
  await button(page, "أنثى").tap();
  const suggestion = page.getByRole("checkbox", { name: /برقوقي.*ثنائي اللون/ });
  await expect(suggestion).toBeVisible();
  await expect(suggestion).not.toBeChecked();
  await suggestion.check();
  await expect.poll(colour).not.toBe(initial);
  await page.keyboard.press("Escape");
  await expect.poll(colour).toBe(initial);
  await customise.tap();
  await choice(page, "أنثى").check();
  await suggestion.check();
  await save.tap();
  await page.reload();
  await customise.tap();
  await choice(page, "ذكر").check();
  await expect(page.getByRole("checkbox", { name: /فيروزي.*خطّي/ })).not.toBeChecked();
  await choice(page, "حازمة").check();
  await save.tap();
  await appearance.tap();
  await expect(choice(page, "برقوقي")).toBeChecked();
  await expect(choice(page, "ثنائي اللون")).toBeChecked();
  await choice(page, "English").check();
  await choice(page, "Outline").check();
  await button(page, "Save preferences").tap();
  await page.reload();
  await button(page, "Personalise support").tap();
  await expect(choice(page, "Male")).toBeChecked();
  await expect(choice(page, "Firm")).toBeChecked();
  await expect(page.getByRole("dialog")).toContainText("Start at the scheduled time.");
});

test("failed personalisation stays editable and does not change the stored choice", async ({ page }) => {
  await page.goto("/");
  await button(page, "تخطّي").tap();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await button(page, "تخصيص الخطاب").tap();
  await page.getByRole("radio", { name: "أنثى" }).check();
  await page.getByRole("checkbox").check();
  await button(page, "حفظ التخصيص").tap();
  await expect(page.getByRole("alert")).toContainText("تعذّر الحفظ");
  await expect(page.getByRole("radio", {name: "أنثى"})).toBeChecked();
  await button(page, "إلغاء").tap();
  await page.reload();
  await button(page, "تخصيص الخطاب").tap();
  await expect(page.getByRole("radio", {name: "تخطّي"})).toBeChecked();
});

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({ locale: language, colorScheme: scheme, reducedMotion: "reduce", deviceScaleFactor: 1 });
      test("support is readable and operable at both text sizes", async ({ page }, info) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width: 375, height: 812 });
        await page.goto("/");
        const ar = language === "ar";
        const female = button(page, ar ? "أنثى" : "Female");
        await expect(female).toBeVisible();
        const capture = async (name: string) => {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({path: info.outputPath(name + ".png")});
          expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
        };
        await capture("welcome");
        await female.tap();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toHaveAccessibleName(ar ? "تخصيص الخطاب" : "Personalise support");
        await expect(dialog.getByRole("radio", {checked: true})).toHaveCount(2);
        for (const control of await dialog.getByRole("radio").all()) {
          await expect(control).toHaveAccessibleName(/.+/);
          const box = await control.boundingBox();
          expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        }
        const audit = async () => {
          const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
          expect(result.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
        };
        await capture("support");
        await audit();
        await page.getByRole("radio", {name: ar ? "دافئة" : "Warm"}).check();
        await page.getByRole("checkbox").check();
        await capture("warm");
        await audit();
        await page.setViewportSize({width:320,height:640});
        await page.addStyleTag({content:":root{font-size:200%}"});
        await capture("large");
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await button(page, ar ? "حفظ التخصيص" : "Save choices").tap();
        await expect(dialog).toBeHidden();
        await expect(button(page, ar ? "تخصيص الخطاب" : "Personalise support")).toBeVisible();
      });
    });
  }
}
