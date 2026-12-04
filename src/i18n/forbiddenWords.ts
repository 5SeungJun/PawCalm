export const FORBIDDEN_WORDS_KO = [
  '폐수종',
  '심부전',
  '악화',
  '위험',
  '진단',
  '응급',
  '즉시 내원',
  '병원에 가야',
  '치료',
  '처방',
  '생명이 위태',
] as const;

export const FORBIDDEN_WORDS_EN = [
  'pulmonary edema',
  'heart failure',
  'worsening',
  'danger',
  'dangerous',
  'diagnosis',
  'diagnose',
  'emergency',
  'go to the hospital immediately',
  'treatment',
  'prescribe',
  'life-threatening',
] as const;

export const ALL_FORBIDDEN_WORDS = [
  ...FORBIDDEN_WORDS_KO,
  ...FORBIDDEN_WORDS_EN,
] as const;

export function findForbiddenWords(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];

  for (const word of FORBIDDEN_WORDS_KO) {
    if (text.includes(word)) {
      hits.push(word);
    }
  }
  for (const word of FORBIDDEN_WORDS_EN) {
    if (lower.includes(word.toLowerCase())) {
      hits.push(word);
    }
  }
  return hits;
}
