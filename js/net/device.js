// Грубый тип устройства для админки: только одно из трёх слов. Модель и User-Agent никуда не уходят.
import { VERSION } from '../version.js';

export function device(nav = navigator) {
  const ua = nav.userAgent || '';
  // iPadOS притворяется Маком, но у Мака нет касаний
  if (/iPhone|iPad|iPod/.test(ua) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)) return 'ios';
  return /Android/i.test(ua) ? 'android' : 'pc';
}
// только для отладочной панели на экране
export function browserName(nav = navigator) {
  const ua = nav.userAgent || '';
  const name = /CriOS|Chrome/.test(ua) && !/EdgiOS|Edg\//.test(ua) ? 'Chrome' : /FxiOS|Firefox/.test(ua) ? 'Firefox'
    : /EdgiOS|Edg\//.test(ua) ? 'Edge' : /Version\/.*Safari/.test(ua) ? 'Safari' : 'other';
  const icon = nav.standalone || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
  return icon ? name + ' (home screen)' : name;
}
// версия игры вместе с типом устройства, например '11-ios' (поле p_version на сервере)
export const build = () => `${VERSION}-${device()}`;
