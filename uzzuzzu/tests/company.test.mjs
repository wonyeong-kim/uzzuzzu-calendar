import test from "node:test";
import assert from "node:assert/strict";
import { formatBizNo, isValidBizNo, bizDigits } from "../src/company.js";
import { buildBackup, parseBackup } from "../src/store.js";

test("사업자번호 자동 하이픈", () => {
  assert.equal(formatBizNo("1248100998"), "124-81-00998");
  assert.equal(formatBizNo("124-81-00998999"), "124-81-00998");
  assert.equal(formatBizNo("1248"), "124-8");
  assert.equal(formatBizNo(undefined), "");
  assert.equal(bizDigits("124-81-00998"), "1248100998");
});
test("사업자번호 검증", () => {
  assert.equal(isValidBizNo("124-81-00998"), true);
  assert.equal(isValidBizNo("124-81-00997"), false);
  assert.equal(isValidBizNo("124-81"), false);
  assert.equal(isValidBizNo("0000000000"), false);
});
const site = { id: "a", name: "랜싱", rate: 300000, company: "업체", bizNo: "1248100998" };
const px = "data:image/jpeg;base64,AAAA";
test("백업에 업체 정보와 사진이 왕복된다", () => {
  const r = parseBackup(buildBackup({ sites: [site], sitePhotos: { a: { face: px, card: px } } }));
  assert.ok(r.ok);
  assert.deepEqual(r.data.sites[0], site);
  assert.deepEqual(r.data.sitePhotos, { a: { face: px, card: px } });
});
test("사진 없는 예전 백업은 null (지금 사진 유지)", () => {
  assert.equal(parseBackup(buildBackup({ sites: [site] })).data.sitePhotos, null);
});
test("이상한 사진은 제외", () => {
  const r = parseBackup(buildBackup({ sites: [site], sitePhotos: { a: { face: "javascript:1", card: px }, zz: { face: px } } }));
  assert.deepEqual(r.data.sitePhotos, { a: { card: px } });
  assert.equal(r.dropped, 2);
});
