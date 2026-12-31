import { expect, test } from "@playwright/test";

test("the four destinations and one independent add action are available", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation");
  for (const name of ["اليوم", "لوحتي", "إضافة", "التقويم", "الحصاد"]) {
    await expect(nav.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await nav.getByRole("button", { name: "لوحتي" }).click();
  await expect(page.getByRole("heading", { name: "لوحتي" })).toBeVisible();
  await nav.getByRole("button", { name: "إضافة" }).click();
  await expect(page.getByLabel("الهدف", { exact: true })).toBeVisible();
});

test("a future step survives reopening and stays off Today until its local date", async ({ page }) => {
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date("2027-01-03T19:00:00+03:00"));
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await nav.getByRole("button", { name: "إضافة" }).click();
  await page.getByLabel("الهدف", { exact: true }).fill("تعلّم التصوير");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("تصوير الغروب");
  await page.getByLabel("تاريخ بدء العمل على الهدف", { exact: true }).fill("2027-01-04");
  await page.getByLabel("الوقت", { exact: true }).fill("17:30");
  await page.getByRole("button", { name: "حفظ الخطوة" }).click();
  const entry = page.getByRole("button", { name: /تصوير الغروب/ });
  await expect(entry).toBeVisible();
  await page.reload();
  await expect(entry).toHaveCount(0);
  for (const name of ["لوحتي", "التقويم"]) {
    await nav.getByRole("button", { name }).click();
    await expect(entry).toContainText("تعلّم التصوير");
    await expect(entry.locator("time")).toHaveAttribute("datetime", "2027-01-04T17:30");
  }
  await nav.getByRole("button", { name: "اليوم" }).click();
  await expect(entry).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2027-01-03T21:05:00Z"));
  await page.reload();
  await expect(entry).toHaveCount(1);
});

test("a saved step opens in context and returns to the same section", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-03T08:00:00+03:00"));
  await page.goto("/");
  const nav = page.getByRole("navigation");
  await nav.getByRole("button", { name: "إضافة" }).click();
  await page.getByLabel("الهدف", { exact: true }).fill("مشروع التخرج");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("اختيار العنوان");
  await page.getByLabel("الوقت", { exact: true }).fill("09:30");
  await page.getByRole("button", { name: "حفظ الخطوة" }).click();
  await expect(page.getByRole("button", { name: /اختيار العنوان/ })).toBeVisible();
  for (const name of ["لوحتي", "التقويم", "اليوم"]) {
    await nav.getByRole("button", { name }).click();
    const card = page.getByRole("button", { name: /اختيار العنوان/ });
    await card.click();
    const details = page.getByRole("dialog");
    await expect(details).toContainText("مشروع التخرج");
    await details.getByRole("button", { name: "إغلاق" }).click();
    await expect(nav.getByRole("button", { name })).toHaveAttribute("aria-current", "page");
    await expect(card).toBeFocused();
  }
  await nav.getByRole("button", { name: "الحصاد" }).click();
  await expect(page.getByRole("heading", { name: "الحصاد" })).toBeVisible();
  await expect(page.getByText("اختيار العنوان")).toHaveCount(0);
});

test("first step fits a narrow touch screen and blank input preserves the draft", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  const goal = page.getByLabel("الهدف", { exact: true });
  const action = page.getByLabel("الخطوة الأولى", { exact: true });
  await expect(goal).toBeVisible();
  await goal.fill("القراءة");
  await action.fill("   ");
  const save = page.getByRole("button", { name: "حفظ الخطوة" });
  await save.tap();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(goal).toHaveValue("القراءة");
  await action.fill("صفحتان");
  await save.tap();
  await expect(page.getByRole("button", { name: /صفحتان/ })).toHaveCount(1);
  const items = await page.getByRole("navigation").getByRole("button").all();
  const boxes = await Promise.all(items.map(item => item.boundingBox()));
  for (const [i, box] of boxes.entries()) {
    expect(box).toBeTruthy();
    expect(box!.width).toBeGreaterThanOrEqual(48);
    expect(box!.height).toBeGreaterThanOrEqual(48);
    expect(box!.y + box!.height).toBeLessThanOrEqual(640);
    if (i) expect(box!.x + box!.width).toBeLessThanOrEqual(boxes[i - 1]!.x + 0.1);
  }
});

test("an interrupted write keeps the draft for one offline retry", async ({ page, context }) => {
  // Emulate device quota at the browser storage boundary, without reading app data.
  await page.addInitScript(() => {
    const transaction = IDBDatabase.prototype.transaction;
    let full = true;
    IDBDatabase.prototype.transaction = function (...args) {
      if (full && args[1] === "readwrite") {
        full = false;
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      }
      return transaction.apply(this, args);
    };
  });
  await page.goto("/");
  const goal = page.getByLabel("الهدف", { exact: true });
  await goal.fill("التدريب");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("المشي نصف ساعة");
  await context.setOffline(true);
  const save = page.getByRole("button", { name: "حفظ الخطوة" });
  await save.tap();
  await expect(page.getByRole("alert")).toContainText("تعذّر الحفظ");
  await expect(page.getByRole("status")).toHaveCount(0);
  await expect(goal).toHaveValue("التدريب");
  await save.tap();
  await expect(page.getByRole("status")).toBeVisible();
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "لوحتي", exact: true }).click();
  await expect(page.getByRole("button", { name: /المشي/ })).toHaveCount(1);
});

test("cancel discards unsaved input and does not create a goal", async ({ page }) => {
  await page.goto("/");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("لوحتي").click();
  await button("إضافة").click();
  const goal = page.getByLabel("الهدف", { exact: true });
  await goal.fill("مسودة");
  await button("إلغاء").click();
  await expect(page.getByRole("heading", { name: "لوحتي" })).toBeVisible();
  await button("إضافة").click();
  await expect(goal).toHaveValue("");
});

test("no old success announcement after backing out of a second goal", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("الهدف", { exact: true }).fill("مشروع");
  await page.getByLabel("الخطوة الأولى", { exact: true }).fill("اختيار الفكرة");
  await page.getByRole("button", { name: "حفظ الخطوة" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("button", { name: "إضافة", exact: true }).click();
  await page.getByRole("button", { name: "إلغاء" }).click();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test.describe("large print", () => {
  test.use({ locale: "en-GB" });
  test("doubled text stays within a narrow screen and each target", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await page.addStyleTag({ content: ":root{font-size:200%}" });
    await expect(page.getByLabel("Goal", { exact: true })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
    for (const button of await page.getByRole("navigation").getByRole("button").all()) {
      expect(await button.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
    await page.getByRole("button", { name: "Save step" }).tap();
    await expect(page.getByRole("alert")).toBeVisible();
  });
});

test("keyboard resize hides navigation until the keyboard closes, even with focus", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const nav = page.getByRole("navigation");
  const field = page.getByLabel("الهدف", { exact: true });
  await field.tap();
  await field.fill("مسار دراسي");
  await expect(nav).toBeVisible();
  await page.setViewportSize({ width: 360, height: 363 });
  await expect(nav).toBeHidden();
  await page.getByLabel("الخطوة الأولى", { exact: true }).tap();
  await expect(nav).toBeHidden();
  const save = page.getByRole("button", { name: "حفظ الخطوة" });
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport({ratio: 0.99});
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(nav).toBeVisible();
  await expect(field).toHaveValue("مسار دراسي");
  await expect(page.getByLabel("الخطوة الأولى", { exact: true })).toBeFocused();
});
