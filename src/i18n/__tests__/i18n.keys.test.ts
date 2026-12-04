import ko from '../locales/ko.json';
import en from '../locales/en.json';
import {
  FORBIDDEN_WORDS_EN,
  FORBIDDEN_WORDS_KO,
  findForbiddenWords,
} from '../forbiddenWords';

function flattenMessages(
  obj: Record<string, unknown>,
  prefix = '',
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      out[fullKey] = value;
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(out, flattenMessages(value as Record<string, unknown>, fullKey));
    } else {
      throw new Error(`Unexpected value type at i18n key: ${fullKey}`);
    }
  }
  return out;
}

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{\{([^}]+)\}\}/g) ?? [];
  return [...new Set(matches.map((m) => m.slice(2, -2).trim()))].sort();
}

describe('i18n ko/en key parity & store compliance wording', () => {
  const flatKo = flattenMessages(ko);
  const flatEn = flattenMessages(en);

  it('has identical key sets in ko.json and en.json', () => {
    expect(Object.keys(flatKo).sort()).toEqual(Object.keys(flatEn).sort());
  });

  it('contains no empty strings in either locale', () => {
    for (const [key, val] of Object.entries(flatKo)) {
      expect({ key, len: val.trim().length }).toEqual({ key, len: expect.any(Number) });
      expect(val.trim().length).toBeGreaterThan(0);
    }
    for (const [key, val] of Object.entries(flatEn)) {
      expect({ key, len: val.trim().length }).toEqual({ key, len: expect.any(Number) });
      expect(val.trim().length).toBeGreaterThan(0);
    }
  });

  it('has matching {{placeholder}} interpolation tokens per key', () => {
    for (const key of Object.keys(flatKo)) {
      expect({
        key,
        vars: extractPlaceholders(flatKo[key] ?? ''),
      }).toEqual({
        key,
        vars: extractPlaceholders(flatEn[key] ?? ''),
      });
    }
  });

  it('contains zero forbidden medical/diagnostic words in ko.json and en.json', () => {
    const violations: { locale: string; key: string; hits: string[] }[] = [];

    for (const [key, value] of Object.entries(flatKo)) {
      const hits = findForbiddenWords(value);
      if (hits.length > 0) violations.push({ locale: 'ko', key, hits });
    }
    for (const [key, value] of Object.entries(flatEn)) {
      const hits = findForbiddenWords(value);
      if (hits.length > 0) violations.push({ locale: 'en', key, hits });
    }

    expect(violations).toEqual([]);
  });

  it('forbidden word detector catches every listed KO and EN forbidden phrase', () => {
    for (const word of FORBIDDEN_WORDS_KO) {
      expect(findForbiddenWords(`테스트 ${word} 문구`)).toContain(word);
    }
    for (const word of FORBIDDEN_WORDS_EN) {
      expect(findForbiddenWords(`Sample ${word.toUpperCase()} copy`)).toContain(word);
    }
  });
});
