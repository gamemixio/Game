// Автокачество: разрешение картинки снижается, когда кадров мало, и возвращается,
// когда снова всё плавно. Решения - по окнам в 2 секунды, чтобы не мигало.
// Главное правило: снижение - это проба до минимума (чтобы разница точно была
// видна). Если за следующее окно кадров не стало заметно больше (узкое место не в
// видеокарте, энергосбережение), разрешение возвращается и за этот сеанс больше не
// снижается. Если помогло - дальше оно по шагу растёт обратно, пока хватает кадров.
const WINDOW = 2, MIN = 0.8, STEP = 0.25, GAIN = 1.15;

export function createQuality(max) {
  let ratio = max, ceil = max, t = 0, n = 0, slow = 0, flat = 0, low = 0, good = 0;
  let trial = null; // непроверенное снижение: что было до него
  let useless = false, raised = -1e9, clock = 0, fails = 0;
  const clear = () => { t = 0; n = 0; slow = 0; flat = 0; };

  return {
    get ratio() { return ratio; },
    // Пауза, меню, старт уровня: окно начинается заново, а незаконченная проба
    // отменяется и не засчитывается. true - разрешение изменилось.
    reset() {
      clear(); low = 0; good = 0;
      if (!trial) return false;
      ratio = trial.ratio;
      trial = null;
      return true;
    },
    // dt - секунды между кадрами игры; true - разрешение изменилось
    frame(dt) {
      if (!(dt > 0) || dt > 0.25) return false; // заминка системы
      clock += dt; t += dt; n++;
      if (dt > 0.02) slow++;
      if (dt > 0.031 && dt < 0.036) flat++;
      if (t < WINDOW) return false;
      const fps = n / t, share = slow / n, steady30 = flat / n > 0.9;
      clear();

      if (trial) { // итог пробы
        const { ratio: from, fps: was } = trial;
        trial = null; low = 0; good = 0;
        if (fps >= was * GAIN) return false;
        ratio = from; useless = true;
        return true;
      }

      low = fps < 48 ? low + 1 : 0;
      good = fps > 55 && share < 0.05 ? good + 1 : 0;
      // ровные 30 - чаще всего энергосбережение, поэтому ждём дольше
      if (low >= (steady30 ? 3 : 2) && ratio > MIN) {
        if (clock - raised < 20) {
          // не выдержали только что поднятое: шаг назад и выше не пробуем
          // (после второй такой неудачи не поднимаем совсем, чтобы картинка не "дышала")
          ratio = Math.max(MIN, ratio - STEP);
          ceil = ratio; fails++; raised = -1e9; low = 0; good = 0;
          return true;
        }
        if (!useless) {
          trial = { ratio, fps };
          ratio = MIN;
          return true;
        }
      }
      if (good >= 5 && ratio < ceil && fails < 2) {
        ratio = Math.min(ceil, ratio + STEP);
        raised = clock; good = 0;
        return true;
      }
      return false;
    },
  };
}
