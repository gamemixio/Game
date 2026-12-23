// Проверка ника: 1-20 символов, как их видит человек, и не только пробелы или невидимое.
export const NICK_MAX = 20;

// тот же набор невидимых знаков и одиночных значков над буквами, что в supabase/schema.sql
const BLANK = /[\s\u00A0\u00AD\u034F\u061C\u115F\u1160\u1680\u17B4\u17B5\u180B-\u180F\u2000-\u200F\u202A-\u202F\u205F-\u206F\u2800\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF0-\uFFFB\u{1D173}-\u{1D17A}\u{E0000}-\u{E0FFF}\u0300-\u036F\u0483-\u0489\u0591-\u05C7\u064B-\u065F\u1AB0-\u1AFF\u1DC0-\u1DFF\u20D0-\u20FF\uFE20-\uFE2F\u0900-\u0903\u093A-\u093C\u093E-\u094F\u0951-\u0957\u0962\u0963\u0981-\u0983\u09BC\u09BE-\u09CD\u09D7\u0A01-\u0A03\u0A3C-\u0A4D\u0A81-\u0A83\u0ABC\u0ABE-\u0ACD\u0B01-\u0B03\u0B3C\u0B3E-\u0B57\u0B82\u0BBE-\u0BCD\u0BD7\u0C00-\u0C04\u0C3E-\u0C56\u0C81-\u0C83\u0CBC\u0CBE-\u0CD6\u0D00-\u0D03\u0D3E-\u0D4D\u0D57\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EBC\u0EC8-\u0ECE]/gu;
const CONTROL = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/;

export function length(s) {
  if (globalThis.Intl?.Segmenter) return [...new Intl.Segmenter().segment(s)].length;
  // запасной счёт: склеенные эмодзи, значки над буквами и флаги - за один знак
  return [...s.replace(/\u200D./gu, '')
    .replace(/[\p{M}\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/gu, '')
    .replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, 'F')].length;
}

// error: '' | empty | long | bad
export function check(raw) {
  const nick = String(raw).trim();
  const n = length(nick);
  let error = '';
  if (CONTROL.test(nick)) error = 'bad';
  else if (!nick.replace(BLANK, '')) error = 'empty';
  // сервер принимает не больше 300 кодовых точек
  else if (n > NICK_MAX || [...nick].length > 300) error = 'long';
  return { nick, length: n, error };
}
