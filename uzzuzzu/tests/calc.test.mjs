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

test("날짜별 단가 덮어쓰기: 현장 210,000 / 1.5공수는 150,000으로 → 합계 645,000, 세금 21,285, 실수령 623,715", () => {
  const sites = [{ id: "a", name: "A", abbr: "A", rate: 210000, color: "#000" }];
  const workUnits = {
    "2026-12-01": { siteId: "a", value: 1 }, // 210,000 (현장 단가)
    "2026-12-02": { siteId: "a", value: 1.5, rate: 150000 }, // 225,000 (그날 단가)
    "2026-12-03": { siteId: "a", value: 1, rate: 0 }, // 0 은 무시 → 210,000
  };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses: {}, expenseTypeIds: [], offTypeIds: [] });
  assert.deepEqual(m.entries.map((e) => [e.rate, e.pay]).sort(), [[150000, 225000], [210000, 210000], [210000, 210000]].sort());
  assert.equal(m.totalGross, 645000);
  assert.equal(m.totalTax, 21285);
  assert.equal(m.totalNet, 623715);
});

test("날짜별 단가 + 야근: 250,000 + 2시간 × 44,000 = 338,000 → 세금 11,154 / 실수령 326,846", () => {
  const p = dayPay(1, 250000, 2, 44000);
  assert.equal(p.gross, 338000);
  assert.equal(taxOf(p.gross), 11154);
  assert.equal(p.gross - taxOf(p.gross), 326846);
});

import { dailyTaxOf, insuranceOf, taxForSite } from "../src/calc.js";

test("일용직 세금: (일급−150,000)×2.7% + 지방소득세 10%, 소득세 1,000원 미만은 0", () => {
  assert.equal(dailyTaxOf(150000), 0); // 15만원 이하
  assert.equal(dailyTaxOf(180000), 0); // 30,000×2.7% = 810 → 소액부징수
  assert.equal(dailyTaxOf(187000), 0); // 37,000×2.7% = 999 → 소액부징수
  assert.equal(dailyTaxOf(188000), 1128); // 38,000×2.7% = 1,026 + 지방세 102
  assert.equal(dailyTaxOf(200000), 1485); // 1,350 + 135
  assert.equal(dailyTaxOf(210000), 1782); // 1,620 + 162
  assert.equal(dailyTaxOf(240000), 2673); // 2,430 + 243
});

test("4대보험(2026 근로자): 100만원 → 연금 47,500 + 건강 35,950 + 요양 4,724 + 고용 9,000 = 97,174", () => {
  const r = insuranceOf(1000000);
  assert.deepEqual([r.pension, r.health, r.care, r.employ, r.total], [47500, 35950, 4724, 9000, 97174]);
  const r2 = insuranceOf(1575000);
  assert.deepEqual([r2.pension, r2.health, r2.care, r2.employ, r2.total], [74813, 56621, 7440, 14175, 153049]);
});

test("세금 종류별 공제: 직접 10%, 없음, 일용직은 날마다 따로", () => {
  assert.equal(taxForSite({ taxType: "custom", taxPct: 10 }, [1000000]), 100000);
  assert.equal(taxForSite({ taxType: "none" }, [1000000]), 0);
  assert.equal(taxForSite({ taxType: "free" }, [1000000]), 33000);
  // 240,000 + 210,000 + 150,000 → 2,673 + 1,782 + 0
  assert.equal(taxForSite({ taxType: "daily" }, [240000, 210000, 150000]), 4455);
});

test("월 집계: 일용직 현장 — 지급 600,000, 세금 4,455, 실수령 595,545", () => {
  const sites = [{ id: "d", name: "D", abbr: "D", rate: 240000, color: "#000", taxType: "daily" }];
  const workUnits = {
    "2026-12-01": { siteId: "d", value: 1 }, // 240,000
    "2026-12-02": { siteId: "d", value: 1, rate: 210000 }, // 210,000
    "2026-12-03": { siteId: "d", value: 1, rate: 150000 }, // 150,000
  };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses: {}, expenseTypeIds: [], offTypeIds: [] });
  assert.equal(m.totalGross, 600000);
  assert.equal(m.totalTax, 4455);
  assert.equal(m.totalNet, 595545);
});

test("하루에 두 현장: A 1공수(210,000) + B 0.5공수×240,000(120,000) → 각 현장 세금 6,930 / 3,960, 합계 330,000 / 10,890 / 319,110", () => {
  const sites = [
    { id: "a", name: "A", abbr: "A", rate: 210000, color: "#000" },
    { id: "b", name: "B", abbr: "B", rate: 240000, color: "#111" },
  ];
  const workUnits = { "2026-12-01": { siteId: "a", value: 1, more: [{ siteId: "b", value: 0.5 }] } };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses: {}, expenseTypeIds: [], offTypeIds: [] });
  assert.equal(m.totalDays, 2);
  assert.equal(m.totalUnits, 1.5);
  assert.equal(m.totalGross, 330000);
  assert.equal(m.totalTax, 10890);
  assert.equal(m.totalNet, 319110);
  assert.equal(m.entries.length, 2);
});

test("수금/미수금: 2일 중 1일만 받음 → 미수 지급 210,000, 예상 미수 실수령 203,070", () => {
  const sites = [{ id: "a", name: "A", abbr: "A", rate: 210000, color: "#000" }];
  const workUnits = {
    "2026-12-01": { siteId: "a", value: 1, paid: true },
    "2026-12-02": { siteId: "a", value: 1 },
  };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses: {}, expenseTypeIds: [], offTypeIds: [] });
  assert.equal(m.totalPaidGross, 210000);
  assert.equal(m.totalUnpaidGross, 210000);
  assert.equal(m.totalUnpaidNet, 203070); // 210,000 − 6,930
});

test("추가 수입은 경비가 아니라 수입: 실수령 406,140 + 수입 50,000 − 경비 30,000 = 순수익 426,140", () => {
  const sites = [{ id: "a", name: "A", abbr: "A", rate: 210000, color: "#000" }];
  const workUnits = { "2026-12-01": { siteId: "a", value: 1 }, "2026-12-02": { siteId: "a", value: 1 } };
  const expenses = {
    "2026-12-01": [
      { id: "i1", type: "other", amount: 50000, income: true, siteId: "a" },
      { id: "x1", type: "other", amount: 30000, siteId: "a" },
    ],
  };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses, expenseTypeIds: ["other"], offTypeIds: [] });
  assert.equal(m.totalNet, 406140); // 420,000 − 13,860
  assert.equal(m.totalIncome, 50000);
  assert.equal(m.totalExpenses, 30000);
  assert.equal(m.finalProfit, 426140);
});

test("랜싱: 일당 300,000 + 야근 2h×40,000 + 식대 40,000(받는 돈) → 지급 380,000, 세금 12,540, 실수령 367,460, 내가 받는 돈 407,460", () => {
  const sites = [{ id: "l", name: "랜싱", abbr: "랜", rate: 300000, otRate: 40000, color: "#000", mealIncome: true }];
  const workUnits = { "2026-12-23": { siteId: "l", value: 1, otHours: 2 } };
  const expenses = { "2026-12-23": [{ id: "wk-meal-2026-12-23", type: "meal", amount: 40000, siteId: "l" }] };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses, expenseTypeIds: ["meal"], offTypeIds: [] });
  assert.equal(m.totalGross, 380000);
  assert.equal(m.totalTax, 12540);
  assert.equal(m.totalNet, 367460);
  assert.equal(m.totalIncome, 40000);
  assert.equal(m.totalExpenses, 0);
  assert.equal(m.finalProfit, 407460);
});

test("식대 받는 돈 옵션이 꺼진 현장은 식대가 경비: 367,460 − 40,000 = 327,460", () => {
  const sites = [{ id: "l", name: "랜싱", abbr: "랜", rate: 300000, otRate: 40000, color: "#000", mealIncome: false }];
  const workUnits = { "2026-12-23": { siteId: "l", value: 1, otHours: 2 } };
  const expenses = { "2026-12-23": [{ id: "wk-meal-2026-12-23", type: "meal", amount: 40000, siteId: "l" }] };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses, expenseTypeIds: ["meal"], offTypeIds: [] });
  assert.equal(m.totalExpenses, 40000);
  assert.equal(m.finalProfit, 327460);
});

test("랜싱 기본(옵션 미설정): 1공수 300,000 + 식대 40,000 → 지급 340,000, 세금 9,900(일당만), 내가 받는 돈 330,100", () => {
  const sites = [{ id: "l", name: "랜싱", abbr: "랜", rate: 300000, otRate: 40000, color: "#000" }];
  const workUnits = { "2026-12-23": { siteId: "l", value: 1 } };
  const expenses = { "2026-12-23": [{ id: "wk-meal-2026-12-23", type: "meal", amount: 40000, siteId: "l" }] };
  const m = computeMonth({ year: 2026, month: 11, sites, workUnits, offDays: {}, expenses, expenseTypeIds: ["meal"], offTypeIds: [] });
  assert.equal(m.totalGross, 300000);
  assert.equal(m.totalTax, 9900);
  assert.equal(m.totalExpenses, 0);
  assert.equal(m.totalIncome, 40000);
  assert.equal(m.finalProfit, 330100); // 290,100 + 40,000
});
