/* Общее управление для мини-игр: руль-полоса, джойстик и кнопки с удержанием (работает с несколькими пальцами). */
const Pad = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Руль: ведите пальцем влево-вправо по полосе, положение пальца = угол поворота (плавно, от -1 до 1)
  function wheel(el, onAxis) {
    const knob = el.querySelector('.wknob'); let id = null;
    const upd = e => {
      const r = el.getBoundingClientRect();
      let a = (e.clientX - (r.left + r.width / 2)) / (r.width / 2 * 0.72);
      a = Math.abs(a) < 0.08 ? 0 : clamp(a, -1, 1);
      onAxis(a); if (knob) knob.style.transform = 'rotate(' + Math.round(a * 75) + 'deg)';
    };
    el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { /* ок */ } el.classList.add('hold'); upd(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) { e.preventDefault(); upd(e); } });
    const end = e => { if (e.pointerId !== id) return; id = null; el.classList.remove('hold'); onAxis(0); if (knob) knob.style.transform = ''; };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, end));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  // Джойстик: ось x и y от -1 до 1
  function stick(el, onAxis) {
    const knob = el.querySelector('.sknob'); let id = null;
    const upd = e => {
      const r = el.getBoundingClientRect(), R = r.width / 2 * 0.6;
      let x = (e.clientX - (r.left + r.width / 2)) / R, y = (e.clientY - (r.top + r.height / 2)) / R;
      const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      if (l < 0.16) { x = 0; y = 0; }
      onAxis(x, y); if (knob) knob.style.transform = 'translate(' + Math.round(x * R) + 'px,' + Math.round(y * R) + 'px)';
    };
    el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch (x) { /* ок */ } el.classList.add('hold'); upd(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) { e.preventDefault(); upd(e); } });
    const end = e => { if (e.pointerId !== id) return; id = null; el.classList.remove('hold'); onAxis(0, 0); if (knob) knob.style.transform = ''; };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, end));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  // Кнопки с удержанием: <button data-hold="gas">
  function hold(root, keys) {
    root.querySelectorAll('[data-hold]').forEach(b => {
      const set = v => e => { e.preventDefault(); keys[b.dataset.hold] = v; b.classList.toggle('hold', v); };
      b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch (x) { /* ок */ } set(true)(e); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, set(false)));
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
  }
  const wheelHtml = '<div class="wheel" id="padWheel"><svg class="wknob" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="9"/><circle cx="50" cy="50" r="9" fill="currentColor"/><path d="M50 50 L12 62 M50 50 L88 62 M50 50 L50 92" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><circle cx="50" cy="8" r="5" fill="#ff4f9a"/></svg><span class="whint">◀ ведите пальцем ▶</span></div>';
  const stickHtml = '<div class="stick" id="padStick"><div class="sknob"></div></div>';
  return { wheel, stick, hold, wheelHtml, stickHtml, clamp };
})();
