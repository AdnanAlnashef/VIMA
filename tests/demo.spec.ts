import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const openDemo = (page: Page) => button(page, "جرّب مثالًا").tap({ timeout: 5000 });

test("a visitor can try a step, undo it and leave without adding anything", async ({ page }) => {
  await page.goto("/");
  await openDemo(page);
  const demo = page.getByRole("dialog");
  await expect(demo).toHaveAccessibleName("قراءة كتاب");
  await expect(demo).toContainText("لا تُحفظ هذه التجربة ولا تُرسل تذكيرات.");
  const progress = demo.getByRole("progressbar");
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await button(page, "أنجزت").tap();
  await expect(progress).toHaveAttribute("aria-valuenow", "10");
  await expect(demo.getByRole("status")).toContainText("١٠ من ١٢٠ صفحة");
  await button(page, "تراجع").tap();
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await button(page, "أنجزت").tap();
  await button(page, "العودة إلى هدفي").tap();
  await expect(demo).toBeHidden();
  await expect(button(page, "جرّب مثالًا")).toBeFocused();
  await openDemo(page);
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByLabel("الهدف", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("الخطوة الأولى", { exact: true })).toHaveValue("");
  for (const [tab, empty] of [
    ["لوحتي", "لا توجد أهداف بعد."], ["التقويم", "لا توجد مواعيد بعد."],
    ["الحصاد", "ستظهر إنجازاتك هنا بعد تأكيدها."],
  ]) {
    await button(page, tab).tap();
    await expect(page.getByText(empty, { exact: true })).toBeVisible();
  }
  await button(page, "اليوم").tap();
  await page.getByLabel("الهدف", { exact: true }).fill("تعلّم التصوير");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("تصوير الطبيعة");
  await button(page, "حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page, "لوحتي").tap();
  await expect(page.getByRole("button", { name: /تصوير الطبيعة/ })).toHaveCount(1);
});

test("choosing a reading pace explains progress without changing real work or a draft", async ({ page }) => {
  await page.goto("/");
  const goal = page.getByLabel("الهدف", { exact: true });
  const action = page.getByLabel("الخطوة الأولى", { exact: true });
  await goal.fill("التخرّج");
  await action.fill("تسليم المشروع");
  await button(page, "حفظ الخطوة").tap();
  await expect(page.getByRole("status")).toBeVisible();
  await button(page, "إضافة").tap();
  await goal.fill("مشروع VIMA");
  await action.fill("اختبار الخطة");
  const date = page.getByLabel("تاريخ بدء العمل على الهدف", { exact: true });
  const time = page.getByLabel("الوقت", { exact: true });
  await date.fill("2029-11-20");
  await time.fill("16:45");
  await openDemo(page);
  const demo = page.getByRole("dialog");
  const pace = demo.getByRole("radio", { name: "٢٠ صفحة" });
  await pace.check({ timeout: 5000 });
  await expect(demo).toContainText("٦ جلسات متبقية");
  await button(page, "أنجزت").tap();
  await expect(demo).toContainText("٢٠ من ١٢٠ صفحة");
  await expect(demo).toContainText("٥ جلسات متبقية");
  await expect(pace).toBeDisabled();
  await button(page, "تراجع").tap();
  await expect(pace).toBeEnabled();
  await demo.getByRole("radio", { name: "١٥ صفحة" }).check();
  await button(page, "أنجزت").tap();
  await expect(demo).toContainText("٧ جلسات متبقية");
  await button(page, "إغلاق").tap();
  await expect(goal).toHaveValue("مشروع VIMA");
  await expect(action).toHaveValue("اختبار الخطة");
  await expect(date).toHaveValue("2029-11-20");
  await expect(time).toHaveValue("16:45");
  await button(page, "التقويم").tap();
  await expect(page.getByRole("button", { name: /تسليم المشروع/ })).toHaveCount(1);
  await expect(page.getByText("قراءة كتاب")).toHaveCount(0);
});

test("touch target and live feedback remain clear after completing a sample", async ({ page }) => {
  await page.goto("/");
  const trigger = button(page, "جرّب مثالًا");
  await expect(trigger).toBeVisible();
  expect.soft((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await openDemo(page);
  await button(page, "أنجزت").tap();
  const status = page.getByRole("dialog").getByRole("status");
  await expect(status).toContainText("١٠ من ١٢٠ صفحة");
  await expect(status).toContainText("١١ جلسة متبقية");
  await expect(status.getByRole("progressbar")).toHaveCount(0, { timeout: 500 });
});

test("the sample works offline without writing and a reload discards an unfinished visit", async ({ page, context }) => {
  await page.goto("/");
  await openDemo(page);
  await context.setOffline(true);
  await page.evaluate(() => {
    const deny = () => { throw new DOMException("Unavailable", "SecurityError"); };
    Storage.prototype.setItem = deny;
    IDBObjectStore.prototype.add = deny;
    IDBObjectStore.prototype.put = deny;
  });
  await button(page, "أنجزت").tap();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "10");
  await button(page, "العودة إلى هدفي").tap();
  await openDemo(page);
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  await button(page, "أنجزت").tap();
  await context.setOffline(false);
  await page.reload();
  await expect(button(page, "جرّب مثالًا")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByLabel("الهدف", { exact: true })).toHaveValue("");
  await button(page, "التقويم").tap();
  await expect(page.getByText("لا توجد مواعيد بعد.")).toBeVisible();
});

for (const language of ["ar", "en"]) {
  for (const scheme of ["light", "dark"] as const) {
    test.describe(language + " " + scheme, () => {
      test.use({ locale: language, colorScheme: scheme, reducedMotion: "reduce", deviceScaleFactor: 1 });
      test("explore a sample in both palettes and with enlarged text", async ({ page }, info) => {
        test.setTimeout(60_000);
        const ar = language === "ar";
        const open = button(page, ar ? "جرّب مثالًا" : "Try a sample");
        const dialog = page.getByRole("dialog");
        const capture = async (label: string) => {
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({path: info.outputPath(label + ".png")});
        };
        const checkAccessibility = async () => {
          const result = await new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
          expect(result.violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
        };
        await page.setViewportSize({width: 375, height: 812});
        await page.goto("/");
        await expect(open).toBeVisible();
        await capture("entry");
        await open.tap();
        await expect(dialog).toHaveAccessibleName(ar ? "قراءة كتاب" : "Read a book");
        await capture("sample");
        await checkAccessibility();
        await button(page, ar ? "العودة إلى هدفي" : "Back to my goal").tap();
        await button(page, ar ? "اللغة والمظهر" : "Language and appearance").tap();
        await page.getByRole("radio", {name: ar ? "برقوقي" : "Plum"}).check();
        await button(page, ar ? "حفظ التفضيلات" : "Save preferences").tap();
        await open.tap();
        await dialog.getByRole("radio", {name: ar ? "٢٠ صفحة" : "20 pages"}).check();
        await button(page, ar ? "أنجزت" : "Done").tap();
        await expect(dialog.getByRole("status")).toContainText(ar ? "٥ جلسات متبقية" : "5 sessions left");
        await capture("done");
        await checkAccessibility();
        await page.setViewportSize({width: 320, height: 640});
        await page.addStyleTag({content: ":root {font-size: 200%}"});
        await capture("large");
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await button(page, ar ? "تراجع" : "Undo").tap();
        await expect(dialog.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
        await button(page, ar ? "العودة إلى هدفي" : "Back to my goal").tap();
        await expect(open).toBeFocused();
      });
    });
  }
}
