import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "../src/lib/client/mock";

const REAL = !!process.env.E2E_BASE_URL;

// Local runs answer the contract API from the shared fixture so the UI can be tested before the BE exists.
async function fixtureApi(page: Page) {
  await page.route("**/api/*", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop()!;
    const body = route.request().postDataJSON();
    const fn = { import: mockApi.importSource, analyze: mockApi.analyze, recompute: mockApi.recompute,
      apply: mockApi.apply, resolve: mockApi.resolve }[name];
    if (!fn) return route.fulfill({ status: 404, json: { error: { code: "INVALID_INPUT", message: "unknown" } } });
    await route.fulfill({ json: await fn(body) });
  });
}

async function analyzeExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "예시 데이터로 체험하기" }).click();
  await page.getByRole("button", { name: "통합 일정 분석하기" }).click();
  await expect(page.getByText("일정 3개")).toBeVisible();
  await expect(page.getByText("충돌 1개")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  if (!REAL) await fixtureApi(page);
});

test("심사 로봇 3단계: 예시 → 분석 → 고객사 미팅 유지 → 첫 추천 적용", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/")) calls.push(new URL(r.url()).pathname); });

  await analyzeExample(page);
  await page.getByRole("button", { name: "고객사 미팅 유지" }).click();
  await page.getByRole("button", { name: "20:15–21:45 적용" }).click();

  await expect(page.getByText("충돌 없음")).toBeVisible();
  const dinner = page.getByRole("listitem").filter({ hasText: "저녁 약속" });
  await expect(dinner).toContainText("20:15–21:45");
  await expect(dinner).toContainText("변경안");
  expect(calls).toEqual(expect.arrayContaining(["/api/analyze", "/api/apply"]));
});

test("T13: 저녁 약속 유지 + 고객사 미팅 제외 → 미팅만 제외, 충돌 0", async ({ page }) => {
  await analyzeExample(page);
  await page.getByRole("button", { name: "저녁 약속 유지" }).click();
  await page.getByRole("button", { name: "고객사 미팅 내 일정표에서 제외" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("실제 일정이 취소되거나");
  await page.getByRole("button", { name: "제외", exact: true }).click();
  await expect(page.getByText("충돌 없음")).toBeVisible();
  await expect(page.getByText("제외·취소된 일정 1개")).toBeVisible();
});

test("T14: 제외 확인에서 취소하면 아무것도 바뀌지 않는다", async ({ page }) => {
  await analyzeExample(page);
  await page.getByRole("button", { name: "저녁 약속 유지" }).click();
  await page.getByRole("button", { name: "고객사 미팅 내 일정표에서 제외" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "취소" }).click();
  await expect(page.getByText("충돌 1개")).toBeVisible();
  await expect(page.getByText("제외·취소된 일정")).toHaveCount(0);
});

test("권장 유지는 강조만 하고 자동 선택하지 않는다", async ({ page }) => {
  await analyzeExample(page);
  await expect(page.getByText("권장 유지")).toBeVisible();
  await expect(page.getByRole("button", { name: "고객사 미팅 유지" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: /–.*적용$/ })).toHaveCount(0);
});

test("T17: 분석 시간 초과 → 입력 유지, 오류와 다시 시도", async ({ page }) => {
  test.skip(REAL, "route override only in local runs");
  await page.route("**/api/analyze", (route) =>
    route.fulfill({ status: 504, json: { error: { code: "TIMEOUT", message: "처리 시간이 초과됐어요." } } }));
  await page.goto("/");
  await page.getByRole("button", { name: "예시 데이터로 체험하기" }).click();
  await page.getByRole("button", { name: "통합 일정 분석하기" }).click();
  await expect(page.locator(".banner-error")).toContainText("처리 시간이 초과됐어요.");
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
  await expect(page.locator("#src-kakao")).toHaveValue(/저녁 약속 확정/);
});

for (const width of [390, 1280]) {
  test(`T18: ${width}px 가로 넘침 없음, 핵심 버튼 접근 가능`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await analyzeExample(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole("button", { name: "고객사 미팅 유지" })).toBeInViewport({ ratio: 0.5 }).catch(async () => {
      await page.getByRole("button", { name: "고객사 미팅 유지" }).scrollIntoViewIfNeeded();
      await expect(page.getByRole("button", { name: "고객사 미팅 유지" })).toBeVisible();
    });
  });
}
