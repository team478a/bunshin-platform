export function neutralizeCsvFormula(text: string): string {
  const start = text.normalize('NFKC').replace(/^[\p{White_Space}\p{Cc}\p{Cf}]+/u, '');
  return /^[=+@-]/u.test(start) || /^[\t\r\n]/u.test(text) ? `'${text}` : text;
}
