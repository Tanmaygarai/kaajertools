const EN_ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];

const EN_TENS = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
];

const BN_NUMS: Record<number, string> = {
  0: 'শূন্য', 1: 'এক', 2: 'দুই', 3: 'তিন', 4: 'চার', 5: 'পাঁচ', 6: 'ছয়', 7: 'সাত', 8: 'আট', 9: 'নয়',
  10: 'দশ', 11: 'এগারো', 12: 'বারো', 13: 'তেরো', 14: 'চৌদ্দ', 15: 'পনেরো', 16: 'ষোলো', 17: 'সতেরো', 18: 'আঠারো', 19: 'উনিশ',
  20: 'বিশ', 21: 'একুশ', 22: 'বাইশ', 23: 'তেইশ', 24: 'চব্বিশ', 25: 'পঁচিশ', 26: 'ছাব্বিশ', 27: 'সাতাশ', 28: 'আটাশ', 29: 'ঊনত্রিশ',
  30: 'ত্রিশ', 31: 'একত্রিশ', 32: 'বত্রিশ', 33: 'তেত্রিশ', 34: 'চৌত্রিশ', 35: 'পঁয়ত্রিশ', 36: 'ছত্রিশ', 37: 'সাঁইত্রিশ', 38: 'আটত্রিশ', 39: 'ঊনচল্লিশ',
  40: 'চল্লিশ', 41: 'একচল্লিশ', 42: 'বিয়াল্লিশ', 43: 'তেতাল্লিশ', 44: 'চুয়াল্লিশ', 45: 'পঁয়তাল্লিশ', 46: 'ছেচল্লিশ', 47: 'সাতচল্লিশ', 48: 'আটচল্লিশ', 49: 'ঊনপঞ্চাশ',
  50: 'পঞ্চাশ', 51: 'একান্ন', 52: 'বায়ান্ন', 53: 'তিপ্পান্ন', 54: 'চুয়ান্ন', 55: 'পঞ্চান্ন', 56: 'ছাপ্পান্ন', 57: 'সাতান্ন', 58: 'আটান্ন', 59: 'ঊনষাট',
  60: 'ষাট', 61: 'একষট্টি', 62: 'বাষট্টি', 63: 'তেষট্টি', 64: 'চৌষট্টি', 65: 'পঁয়ষট্টি', 66: 'ছেষট্টি', 67: 'সাতষট্টি', 68: 'আটষট্টি', 69: 'ঊনসত্তর',
  70: 'সত্তর', 71: 'একাত্তর', 72: 'বাহাত্তর', 73: 'তিয়াত্তর', 74: 'চুয়াত্তর', 75: 'পঁচাত্তর', 76: 'ছিয়াত্তর', 77: 'সাতাত্তর', 78: 'আটাত্তর', 79: 'ঊনাশি',
  80: 'আশি', 81: 'একাশি', 82: 'বিরাশি', 83: 'তিরাশি', 84: 'চুরাশি', 85: 'পঁচাশি', 86: 'ছিয়াশি', 87: 'সাতাশি', 88: 'আটাশি', 89: 'ঊননব্বই',
  90: 'নব্বই', 91: 'একানব্বই', 92: 'বিরানব্বই', 93: 'তিরানব্বই', 94: 'চুরানব্বই', 95: 'পঁচানব্বই', 96: 'ছিয়ানব্বই', 97: 'সাতানব্বই', 98: 'আটানব্বই', 99: 'নিরানব্বই',
};

function twoDigitEn(n: number): string {
  if (n < 20) return EN_ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${EN_TENS[t]} ${EN_ONES[o]}` : EN_TENS[t];
}

function threeDigitEn(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${EN_ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitEn(rem));
  return parts.join(' ');
}

export function integerToIndianEnglishWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (!Number.isFinite(n) || n === 0) return 'Zero';

  const crore = Math.floor(n / 10000000);
  const remAfterCrore = n % 10000000;
  const lakh = Math.floor(remAfterCrore / 100000);
  const remAfterLakh = remAfterCrore % 100000;
  const thousand = Math.floor(remAfterLakh / 1000);
  const rest = remAfterLakh % 1000;

  const parts: string[] = [];
  if (crore > 0) {
    parts.push(
      `${crore >= 100 ? integerToIndianEnglishWords(crore) : twoDigitEn(crore)} Crore`
    );
  }
  if (lakh > 0) parts.push(`${twoDigitEn(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitEn(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitEn(rest));
  return parts.join(' ').trim();
}

export function amountToEnglishWords(
  rawAmount: number,
  currency: 'INR' | 'BDT' = 'INR'
): string {
  if (!Number.isFinite(rawAmount) || rawAmount < 0) return '';
  const rounded = Math.round(rawAmount * 100) / 100;
  const whole = Math.floor(rounded);
  const paise = Math.round((rounded - whole) * 100);

  const unitLabel = currency === 'BDT' ? 'Taka' : 'Rupees';
  const subLabel = currency === 'BDT' ? 'Poisha' : 'Paise';

  if (whole === 0 && paise === 0) {
    return `${unitLabel} Zero Only`;
  }
  const parts: string[] = [];
  if (whole > 0) {
    parts.push(`${unitLabel} ${integerToIndianEnglishWords(whole)}`);
  }
  if (paise > 0) {
    parts.push(
      whole > 0
        ? `and ${twoDigitEn(paise)} ${subLabel}`
        : `${twoDigitEn(paise)} ${subLabel}`
    );
  }
  return `${parts.join(' ')} Only`;
}

function threeDigitBn(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${BN_NUMS[h]} শত`);
  if (rem > 0) parts.push(BN_NUMS[rem]);
  return parts.join(' ');
}

export function integerToBengaliWords(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (!Number.isFinite(n) || n === 0) return 'শূন্য';

  const crore = Math.floor(n / 10000000);
  const remAfterCrore = n % 10000000;
  const lakh = Math.floor(remAfterCrore / 100000);
  const remAfterLakh = remAfterCrore % 100000;
  const thousand = Math.floor(remAfterLakh / 1000);
  const rest = remAfterLakh % 1000;

  const parts: string[] = [];
  if (crore > 0) {
    parts.push(
      `${crore >= 100 ? integerToBengaliWords(crore) : BN_NUMS[crore]} কোটি`
    );
  }
  if (lakh > 0) parts.push(`${BN_NUMS[lakh]} লক্ষ`);
  if (thousand > 0) parts.push(`${BN_NUMS[thousand]} হাজার`);
  if (rest > 0) parts.push(threeDigitBn(rest));
  return parts.join(' ').trim();
}

export function amountToBengaliWords(
  rawAmount: number,
  currency: 'INR' | 'BDT' = 'INR'
): string {
  if (!Number.isFinite(rawAmount) || rawAmount < 0) return '';
  const rounded = Math.round(rawAmount * 100) / 100;
  const whole = Math.floor(rounded);
  const paise = Math.round((rounded - whole) * 100);

  const unitLabel = currency === 'BDT' ? 'টাকা' : 'টাকা';
  const subLabel = 'পয়সা';

  if (whole === 0 && paise === 0) return `শূন্য ${unitLabel} মাত্র`;
  const parts: string[] = [];
  if (whole > 0) parts.push(`${integerToBengaliWords(whole)} ${unitLabel}`);
  if (paise > 0) parts.push(`${BN_NUMS[paise]} ${subLabel}`);
  return `${parts.join(' ')} মাত্র`;
}
