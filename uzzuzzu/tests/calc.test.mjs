// 금액 계산 검증: 기대값은 손으로 계산한 숫자를 그대로 적었다.
import test from "node:test";
import assert from "node:assert/strict";
import { dayPay, otPayOf, taxOf, computeMonth, computeYear, toCenti } from "../src/calc.js";

test("1공수 210,000원 → 세금 6,930 / 실수령 203,070", () => {
  const p = dayPay(1, 210000);
  assert.equal(p.gross, 210000);
  assert.equal(taxOf(p.gross), 6930);
  assert.equal(p.gross - taxOf(p.gross), 203070);
});

test("2.5공수 × 210,000 = 525,000 → 세금 17,325 / 실수령 507,675", () => {
  const g = dayPay(2.5, 210000).gross;
  assert.equal(g, 525000);
  assert.equal(taxOf(g), 17325);
  assert.equal(g - taxOf(g), 507675);
});

test("1공수 240,000 + 야근 2시간(44,000원/시간) = 328,000 → 세금 10,824 / 실수령 317,176", () => {
  const p = dayPay(1, 240000, 2, 44000);
  assert.equal(p.base, 240000);
  assert.equal(p.ot, 88000);
  assert.equal(p.gross, 328000);
  assert.equal(taxOf(p.gross), 10824);
  assert.equal(p.gross - taxOf(p.gross), 317176);
});

test("부동소수 함정: 1.1, 0.3, 0.7공수", () => {
  assert.equal(toCenti(1.1), 110);
  assert.equal(toCenti(0.3), 30);
  assert.equal(toCenti(0.7), 70);
  assert.equal(dayPay(1.1, 210000).gross, 231000);
  assert.equal(dayPay(0.3, 210000).gross, 63000);
  assert.equal(dayPay(0.7, 210000).gross, 147000);
});

test("야근 수당: 30분/1h/2.5h/3h, 나눠떨어지지 않는 단가는 반올림", () => {
  assert.equal(otPayOf(0.5, 44000), 22000);
  assert.equal(otPayOf(1, 44000), 44000);
  assert.equal(otPayOf(2.5, 44000), 110000);
  assert.equal(otPayOf(3, 44000), 132000);
  assert.equal(otPayOf(0.5, 43333), 21667); // 21,666.5 → 21,667
  assert.equal(otPayOf(2.5, 43333), 108333); // 108,332.5 → 108,333
  assert.equal(otPayOf(0, 44000), 0);
  assert.equal(otPayOf(2, 0), 0);
});

test("세금 반올림: 717,500 → 23,677.5 → 23,678 / 735,000 → 24,255", () => {
  assert.equal(taxOf(717500), 23678);
  assert.equal(taxOf(735000), 24255);
  assert.equal(taxOf(0), 0);
});

const S1 = { id: "s1", name: "A현장", rate: 210000 };
const S2 = { id: "s2", name: "B현장", rate: 205000 };

function twoSiteData() {
  const workUnits = {};
  for (let d = 1; d <= 7; d++) workUnits[`2026-12-${String(d).padStart(2, "0")}`] = { siteId: "s1", value: 0.5 };
  for (let d = 8; d <= 14; d++) workUnits[`2026-12-${String(d).padStart(2, "0")}`] = { siteId: "s2", value: 0.5 };
  workUnits["2026-11-30"] = { siteId: "s1", value: 1 }; // 다른 달: 제외되어야 함
  const expenses = {
    "2026-12-03": [{ id: "a", type: "meal", amount: 40000, siteId: "s1" }],
    "2026-12-04": [{ id: "b", type: "other", amount: 12000, siteId: null }],
    "2026-11-30": [{ id: "c", type: "meal", amount: 99999, siteId: "s1" }], // 제외
  };
  return { workUnits, expenses };
}

test("월 집계(두 현장): 현장별 합 = 전체, 손계산과 일치", () => {
  const { workUnits, expenses } = twoSiteData();
  const m = computeMonth({
    year: 2026, month: 11, sites: [S1, S2], workUnits, offDays: {}, expenses,
    expenseTypeIds: ["meal", "other"], offTypeIds: [],
  });
  const a = m.perSite.find((p) => p.site.id === "s1");
  const b = m.perSite.find((p) => p.site.id === "s2");
  assert.equal(a.gross, 735000); // 7 × 0.5 × 210,000
  assert.equal(a.tax, 24255);
  assert.equal(a.net, 710745);
  assert.equal(b.gross, 717500); // 7 × 0.5 × 205,000
  assert.equal(b.tax, 23678);
  assert.equal(b.net, 693822);
  assert.equal(m.totalGross, 1452500);
  assert.equal(m.totalTax, 47933);
  assert.equal(m.totalNet, 1404567);
  assert.equal(m.totalGross - m.totalTax, m.totalNet);
  assert.equal(m.totalNet, a.net + b.net);
  assert.equal(m.totalDays, 14);
  assert.equal(m.totalUnits, 7);
  assert.equal(m.totalExpenses, 52000);
  assert.equal(m.unsitedExpenses, 12000);
  assert.equal(a.expenses, 40000);
  assert.equal(m.finalProfit, 1404567 - 52000);
  assert.equal(m.expensesByType.meal, 40000);
  assert.equal(m.expensesByType.other, 12000);
});

test("월 집계(야근 단가 있는 현장)", () => {
  const site = { id: "s1", name: "미국", rate: 240000, otRate: 44000 };
  const workUnits = {
    "2026-12-01": { siteId: "s1", value: 1, otHours: 1 },
    "2026-12-02": { siteId: "s1", value: 1.5 },
    "2026-12-03": { siteId: "s1", value: 1, otHours: 2.5 },
  };
  const m = computeMonth({ year: 2026, month: 11, sites: [site], workUnits, offDays: {}, expenses: {} });
  assert.equal(m.totalDays, 3);
  assert.equal(m.totalUnits, 3.5);
  assert.equal(m.totalOtHours, 3.5);
  assert.equal(m.totalOtPay, 154000); // 44,000 + 110,000
  assert.equal(m.totalGross, 994000); // 840,000 + 154,000
  assert.equal(m.totalTax, 32802);
  assert.equal(m.totalNet, 961198);
  assert.equal(m.entries[0].pay, 284000);
  assert.equal(m.entries[1].pay, 360000);
  assert.equal(m.entries[2].pay, 350000);
});

test("야근 단가가 없는 현장은 시간만 기록되고 금액은 0", () => {
  const site = { id: "s1", name: "알박", rate: 210000 };
  const m = computeMonth({
    year: 2026, month: 11, sites: [site],
    workUnits: { "2026-12-01": { siteId: "s1", value: 1, otHours: 2 } }, offDays: {}, expenses: {},
  });
  assert.equal(m.totalOtHours, 2);
  assert.equal(m.totalOtPay, 0);
  assert.equal(m.totalGross, 210000);
});

test("연간 집계: 월별 값의 합", () => {
  const { workUnits, expenses } = twoSiteData();
  workUnits["2026-01-05"] = { siteId: "s1", value: 1 };
  const y = computeYear({ year: 2026, sites: [S1, S2], workUnits, offDays: {}, expenses });
  const jan = y.months[0].summary;
  assert.equal(jan.totalGross, 210000);
  assert.equal(jan.totalTax, 6930);
  assert.equal(jan.totalNet, 203070);
  const nov = y.months[10].summary;
  assert.equal(nov.totalGross, 210000); // 11/30 하루
  const t = y.totals;
  // 1월 210,000 + 11월 210,000 + 12월 1,452,500
  assert.equal(t.gross, 1872500);
  assert.equal(t.tax, 6930 + 6930 + 47933);
  assert.equal(t.net, 1872500 - (6930 + 6930 + 47933));
  assert.equal(t.workDays, 1 + 1 + 14);
  assert.equal(t.totalUnits, 1 + 1 + 7);
  assert.equal(t.expenses, 99999 + 52000);
});
