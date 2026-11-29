// Exact Jalali (Persian/Shamsi) Calendar Engine
// Based on the standard Kazimierz M. Borkowski algorithm used in jalaali-js

export interface JalaliDate {
  jy: number;
  jm: number; // 1..12
  jd: number; // 1..31
}

export interface GregorianDate {
  gy: number;
  gm: number; // 1..12
  gd: number; // 1..31
}

export const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

// Week starts on Saturday (شنبه = 0) through Friday (جمعه = 6)
export const PERSIAN_WEEKDAYS = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
] as const;

export const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - Math.trunc(a / b) * b;
}

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm = 0;
  let jump = 0;

  for (let i = 1; i < bl; i++) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

export function isLeapJalaliYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isLeapJalaliYear(jy) ? 30 : 29;
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): GregorianDate {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): JalaliDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm: number;
  let jd: number;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    } else {
      k -= 186;
    }
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function toJalaali(gy: number, gm: number, gd: number): JalaliDate {
  return d2j(g2d(gy, gm, gd));
}

export function toGregorian(jy: number, jm: number, jd: number): GregorianDate {
  return d2g(j2d(jy, jm, jd));
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatJalaliKey(j: JalaliDate): string {
  return `${j.jy}-${pad2(j.jm)}-${pad2(j.jd)}`;
}

export function parseJalaliKey(key: string): JalaliDate {
  const [jy, jm, jd] = key.split('-').map(Number);
  return { jy: jy || 1405, jm: jm || 1, jd: jd || 1 };
}

export function formatGregorianKey(g: GregorianDate): string {
  return `${g.gy}-${pad2(g.gm)}-${pad2(g.gd)}`;
}

export function jalaliKeyToGregorianKey(jalaliKey: string): string {
  const { jy, jm, jd } = parseJalaliKey(jalaliKey);
  return formatGregorianKey(toGregorian(jy, jm, jd));
}

export function jalaliKeyToDate(jalaliKey: string): Date {
  const { jy, jm, jd } = parseJalaliKey(jalaliKey);
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return new Date(gy, gm - 1, gd, 12, 0, 0);
}

export function dateToJalali(date: Date): JalaliDate {
  return toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

export function getTodayJalali(): JalaliDate {
  return dateToJalali(new Date());
}

export function getTodayJalaliKey(): string {
  return formatJalaliKey(getTodayJalali());
}

// Returns Persian weekday index: 0 = Saturday (شنبه) ... 6 = Friday (جمعه)
export function getPersianWeekdayIndex(jalaliKey: string): number {
  const d = jalaliKeyToDate(jalaliKey);
  // JS getDay(): 0 = Sun, 1 = Mon, ..., 6 = Sat
  return (d.getDay() + 1) % 7;
}

export function getPersianWeekdayName(jalaliKey: string): string {
  return PERSIAN_WEEKDAYS[getPersianWeekdayIndex(jalaliKey)];
}

export function addDaysToJalaliKey(jalaliKey: string, days: number): string {
  const d = jalaliKeyToDate(jalaliKey);
  d.setDate(d.getDate() + days);
  return formatJalaliKey(dateToJalali(d));
}

export function getJalaliWeekKeys(centerJalaliKey: string): string[] {
  const weekdayIdx = getPersianWeekdayIndex(centerJalaliKey);
  const saturdayKey = addDaysToJalaliKey(centerJalaliKey, -weekdayIdx);
  return Array.from({ length: 7 }, (_, i) => addDaysToJalaliKey(saturdayKey, i));
}

export function getJalaliMonthGrid(jy: number, jm: number): Array<{
  jalaliKey: string;
  jy: number;
  jm: number;
  jd: number;
  isCurrentMonth: boolean;
  isFriday: boolean;
}> {
  const firstKey = formatJalaliKey({ jy, jm, jd: 1 });
  const startOffset = getPersianWeekdayIndex(firstKey); // 0..6
  const daysInMonth = jalaaliMonthLength(jy, jm);
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  const grid: Array<{
    jalaliKey: string;
    jy: number;
    jm: number;
    jd: number;
    isCurrentMonth: boolean;
    isFriday: boolean;
  }> = [];

  for (let i = 0; i < totalCells; i++) {
    const offsetFromFirst = i - startOffset;
    const cellKey = addDaysToJalaliKey(firstKey, offsetFromFirst);
    const parsed = parseJalaliKey(cellKey);
    grid.push({
      jalaliKey: cellKey,
      jy: parsed.jy,
      jm: parsed.jm,
      jd: parsed.jd,
      isCurrentMonth: parsed.jy === jy && parsed.jm === jm,
      isFriday: i % 7 === 6,
    });
  }
  return grid;
}

export function formatJalaliFull(jalaliKey: string): string {
  const { jy, jm, jd } = parseJalaliKey(jalaliKey);
  const weekday = getPersianWeekdayName(jalaliKey);
  const monthName = PERSIAN_MONTHS[jm - 1] || '';
  return `${weekday} ${toPersianDigits(jd)} ${monthName} ${toPersianDigits(jy)}`;
}

export function formatJalaliShort(jalaliKey: string): string {
  const { jm, jd } = parseJalaliKey(jalaliKey);
  const monthName = PERSIAN_MONTHS[jm - 1] || '';
  return `${toPersianDigits(jd)} ${monthName}`;
}

export function formatMinutesToPersianTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return toPersianDigits(`${pad2(h)}:${pad2(m)}`);
}

export function formatMinutesToInputTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function parseInputTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 540;
  return Math.max(0, Math.min(1440, h * 60 + m));
}

export function formatDurationPersian(startMinutes: number, endMinutes: number): string {
  const diff = Math.max(0, endMinutes - startMinutes);
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hours > 0 && mins > 0) {
    return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(mins)} دقیقه`;
  }
  if (hours > 0) {
    return `${toPersianDigits(hours)} ساعت`;
  }
  return `${toPersianDigits(mins)} دقیقه`;
}

export function formatRelativeTimePersian(date: Date | null): string {
  if (!date) return 'هم‌اکنون';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 45) return 'هم‌اکنون';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${toPersianDigits(diffMin)} دقیقه پیش`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toPersianDigits(diffHr)} ساعت پیش`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${toPersianDigits(diffDay)} روز پیش`;
  return formatJalaliShort(formatJalaliKey(dateToJalali(date)));
}
