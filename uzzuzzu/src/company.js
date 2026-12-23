// 돈 받을 업체 정보: 사업자번호 · 담당자 사진
//
// 사진은 현장 데이터와 다른 저장 항목(sitePhotos)에 둔다.
// 사진 때문에 저장 공간이 모자라도 현장·공수 기록 저장은 영향을 받지 않게 하기 위해서다.

export const PHOTO_KINDS = [
  { id: "face", label: "담당자 사진", max: 640 },
  { id: "card", label: "명함", max: 1200 },
];
const PHOTO_LIMIT = 200000; // 사진 한 장의 저장 글자 수 상한 (약 150KB)

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export const isPhoto = (v) => typeof v === "string" && PHOTO_RE.test(v);

export const bizDigits = (v) => String(v ?? "").replace(/\D/g, "").slice(0, 10);

// 1248100998 -> 124-81-00998 (입력 중에도 자리까지만 끊어서 보여준다)
export function formatBizNo(v) {
  const d = bizDigits(v);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

// 국세청 사업자등록번호 검증식 (마지막 자리가 검증 숫자)
export function isValidBizNo(v) {
  const d = bizDigits(v);
  if (d.length !== 10 || /^0+$/.test(d)) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * w[i];
  sum += Math.floor((Number(d[8]) * 5) / 10);
  return (10 - (sum % 10)) % 10 === Number(d[9]);
}

// 백업에서 읽은 사진 중 올바른 것만 남긴다
export function cleanPhotos(map, siteIds) {
  const out = {};
  let dropped = 0;
  for (const [id, p] of Object.entries(map || {})) {
    if (!siteIds.has(id) || p === null || typeof p !== "object") {
      dropped++;
      continue;
    }
    const keep = {};
    for (const { id: kind } of PHOTO_KINDS) {
      if (p[kind] === undefined) continue;
      if (isPhoto(p[kind])) keep[kind] = p[kind];
      else dropped++;
    }
    if (Object.keys(keep).length) out[id] = keep;
  }
  return { photos: out, dropped };
}

// 고른 사진을 작게 줄여 JPEG 문자열로 만든다 (휴대폰 회전 정보는 브라우저가 반영)
export async function shrinkPhoto(file, max) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("사진을 읽을 수 없어요"));
      i.src = url;
    });
    let size = max;
    let out = "";
    for (let step = 0; step < 6; step++) {
      const r = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.naturalWidth * r));
      cv.height = Math.max(1, Math.round(img.naturalHeight * r));
      const g = cv.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, 0, 0, cv.width, cv.height);
      out = cv.toDataURL("image/jpeg", step === 0 ? 0.8 : 0.65);
      if (out.length <= PHOTO_LIMIT) break;
      if (step > 0) size = Math.round(size * 0.8);
    }
    if (!isPhoto(out)) throw new Error("사진을 변환할 수 없어요");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}
