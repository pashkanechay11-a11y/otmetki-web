/* 8-bit саундтреки для мини-игр и радио в «Свободном городе» (Web Audio API, без внешних файлов). */
const Music = (() => {
  let ctx = null, timer = 0, step = 0, cur = null, muted = false;
  const N = {
    C3: 130.8, D3: 146.8, Eb3: 155.6, E3: 164.8, F3: 174.6, G3: 196, Ab3: 207.7, A3: 220, Bb3: 233.1, B3: 246.9,
    C4: 261.6, D4: 293.7, Eb4: 311.1, E4: 329.6, F4: 349.2, G4: 392, Ab4: 415.3, A4: 440, Bb4: 466.2, B4: 493.9,
    C5: 523.3, D5: 587.3, Eb5: 622.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880
  };
  const TRACKS = {
    drive: {
      name: 'SYNTH DRIVE', bpm: 132, wave: 'square',
      mel: ['E5',0,'G5','E5','D5',0,'C5','D5','E5',0,'G5','A5','G5','E5','D5',0, 'C5',0,'E5','G5','A5',0,'G5','E5','D5','E5','D5','C5','B4',0,'G4',0],
      bas: ['C3','C3','G3','C3','A3','A3','E3','A3','F3','F3','C3','F3','G3','G3','D3','G3', 'C3','C3','G3','C3','A3','A3','E3','A3','F3','F3','C3','F3','G3','G3','B3','G3']
    },
    snake: {
      name: 'NEON ARCADE', bpm: 126, wave: 'square',
      mel: ['C5','E5','G5',0,'A5','G5','E5',0,'F5','E5','D5','C5','D5',0,'G4',0, 'C5','E5','G5','C5','B4','A4','G4',0,'A4','B4','C5','D5','C5',0,0,0],
      bas: ['C3',0,'G3',0,'A3',0,'E3',0,'F3',0,'C3',0,'G3',0,'D3',0, 'C3',0,'G3',0,'E3',0,'A3',0,'F3',0,'G3',0,'C3',0,'G3',0]
    },
    chill: {
      name: 'VICE SUNSET', bpm: 106, wave: 'triangle',
      mel: ['A4',0,'C5',0,'E5',0,'D5','C5','B4',0,'G4',0,'E4',0,0,0, 'F4',0,'A4',0,'C5',0,'B4','A4','G4',0,'E4',0,'D4',0,0,0],
      bas: ['A3',0,'A3','E3','G3',0,'G3','D3','F3',0,'F3','C3','E3',0,'E3','B3', 'A3',0,'A3','E3','G3',0,'G3','D3','F3',0,'G3',0,'A3',0,'E3',0]
    },
    action: {
      name: 'HEAT CHASE', bpm: 144, wave: 'sawtooth',
      mel: ['E4','E4','G4','E4','A4',0,'G4','E4','D4','D4','F4','D4','G4',0,'F4','D4', 'E4','G4','B4','E5','D5','B4','A4','G4','A4','G4','E4','D4','E4',0,0,0],
      bas: ['E3','E3','E3','E3','C3','C3','C3','C3','D3','D3','D3','D3','B3','B3','B3','B3', 'E3','E3','G3','G3','A3','A3','G3','G3','F3','F3','D3','D3','E3','E3','E3',0]
    },
    night: {
      name: 'MIDNIGHT FM', bpm: 114, wave: 'triangle',
      mel: ['C5',0,'Eb5',0,'G5',0,'F5','Eb5','D5',0,'Bb4',0,'G4',0,0,0, 'Ab4',0,'C5',0,'Eb5',0,'D5','C5','Bb4',0,'G4',0,'C5',0,0,0],
      bas: ['C3',0,'G3',0,'Eb3',0,'Bb3',0,'Bb3',0,'F3',0,'G3',0,'D3',0, 'Ab3',0,'Eb3',0,'F3',0,'C3',0,'G3',0,'G3',0,'C3',0,'G3',0]
    }
  };
  // Саундтрек «Свободного города»: фоновая музыка с пэдами, меняется по ситуации
  const SCORE = {
    sc_day: { name: 'DAYBREAK', bpm: 92, wave: 'triangle', score: 1, vol: 0.7,
      mel: ['E5',0,0,0,'G5',0,0,'E5',0,0,'D5',0,0,0,0,0, 'C5',0,0,0,'E5',0,0,'D5',0,0,'B4',0,0,0,0,0, 'A4',0,0,0,'C5',0,0,'E5',0,0,'D5',0,0,0,0,0, 'G4',0,0,'B4',0,0,'D5',0,0,'C5',0,0,0,0,0],
      bas: ['C3',0,0,0,'C3',0,0,0,'G3',0,0,0,'G3',0,0,0, 'A3',0,0,0,'A3',0,0,0,'E3',0,0,0,'E3',0,0,0, 'F3',0,0,0,'F3',0,0,0,'C3',0,0,0,'C3',0,0,0, 'G3',0,0,0,'G3',0,0,0,'D3',0,0,0,'G3',0,0,0],
      pad: [['C4','E4','G4'], ['A3','C4','E4'], ['F3','A3','C4'], ['G3','B3','D4']] },
    sc_night: { name: 'NEON NIGHT', bpm: 100, wave: 'triangle', score: 1, vol: 0.7,
      mel: ['G4',0,0,0,'Bb4',0,0,'C5',0,0,'Eb5',0,0,0,0,0, 'D5',0,0,0,'C5',0,0,'Bb4',0,0,'G4',0,0,0,0,0, 'Ab4',0,0,0,'C5',0,0,'Eb5',0,0,'D5',0,0,0,0,0, 'F4',0,0,'Ab4',0,0,'C5',0,0,'Bb4',0,0,0,0,0],
      bas: ['C3',0,'C3',0,'G3',0,'G3',0,'Ab3',0,'Ab3',0,'Eb3',0,'Eb3',0, 'F3',0,'F3',0,'C3',0,'C3',0,'G3',0,'G3',0,'G3',0,'D3',0, 'C3',0,'C3',0,'G3',0,'G3',0,'Ab3',0,'Ab3',0,'Eb3',0,'Eb3',0, 'F3',0,'F3',0,'C3',0,'C3',0,'G3',0,'G3',0,'D3',0,'G3',0],
      pad: [['C4','Eb4','G4'], ['Ab3','C4','Eb4'], ['F3','Ab3','C4'], ['G3','B3','D4']] },
    sc_drive: { name: 'OPEN ROAD', bpm: 118, wave: 'square', score: 1, vol: 0.55,
      mel: ['E5',0,'D5',0,'C5',0,'D5',0,'E5',0,'G5',0,'E5',0,0,0, 'D5',0,'C5',0,'B4',0,'C5',0,'D5',0,'E5',0,'D5',0,0,0],
      bas: ['A3',0,'A3',0,'A3',0,'A3',0,'F3',0,'F3',0,'F3',0,'F3',0, 'C3',0,'C3',0,'C3',0,'C3',0,'G3',0,'G3',0,'G3',0,'G3',0],
      pad: [['A3','C4','E4'], ['C4','E4','G4']] },
    sc_chase: { name: 'HEAT', bpm: 150, wave: 'sawtooth', score: 1, vol: 0.5,
      mel: ['E4',0,'E4','G4',0,'E4',0,'B4','A4',0,'G4',0,'E4',0,0,0, 'D4',0,'D4','F4',0,'D4',0,'A4','G4',0,'F4',0,'D4',0,0,0],
      bas: ['E3','E3',0,'E3','E3',0,'E3','E3','C3','C3',0,'C3','C3',0,'C3','C3', 'D3','D3',0,'D3','D3',0,'D3','D3','B3','B3',0,'B3','B3',0,'B3','B3'],
      pad: [['E3','G3','B3'], ['D3','F3','A3']] },
    sc_story: { name: 'SUNSET RING', bpm: 76, wave: 'triangle', score: 1, vol: 0.8,
      mel: ['A4',0,0,0,0,0,'C5',0,0,0,'E5',0,0,0,0,0, 'D5',0,0,0,0,0,'C5',0,0,0,'B4',0,0,0,0,0, 'G4',0,0,0,0,0,'B4',0,0,0,'D5',0,0,0,0,0, 'C5',0,0,0,'B4',0,'A4',0,0,0,0,0,0,0,0,0],
      bas: ['A3',0,0,0,'A3',0,0,0,'F3',0,0,0,'F3',0,0,0, 'G3',0,0,0,'G3',0,0,0,'E3',0,0,0,'E3',0,0,0, 'C3',0,0,0,'C3',0,0,0,'G3',0,0,0,'G3',0,0,0, 'F3',0,0,0,'E3',0,0,0,'A3',0,0,0,'A3',0,0,0],
      pad: [['A3','C4','E4'], ['F3','A3','C4'], ['G3','B3','D4'], ['C4','E4','G4']] }
  };
  Object.assign(TRACKS, SCORE);
  let override = false, scoreId = null;
  const RADIO = ['chill', 'drive', 'action', 'night', 'off'];
  let rIdx = 0;

  function tone(freq, dur, wave, vol) {
    if (!ctx || !freq || muted || document.hidden) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur);
    } catch (e) { /* ок */ }
  }
  function tickNote() {
    if (!cur || !TRACKS[cur] || muted || document.hidden) return;
    const tr = TRACKS[cur], i = step % tr.mel.length;
    const m = tr.mel[i], b = tr.bas[i];
    const stepDur = 60 / tr.bpm / 2;
    const sv = tr.vol || 1;
    if (m && N[m]) tone(N[m], stepDur * (tr.score ? 2.2 : 0.85), tr.wave, (tr.wave === 'sawtooth' ? 0.016 : 0.022) * sv);
    if (b && N[b]) tone(N[b], stepDur * (tr.score ? 1.6 : 0.9), 'triangle', 0.028 * sv);
    if (tr.pad && step % 16 === 0) {
      const ch = tr.pad[(step / 16) % tr.pad.length | 0], d = stepDur * 16 * 1.05;
      ch.forEach(n => N[n] && pad(N[n], d, 0.012 * (tr.vol || 1)));
    }
    step++;
  }
  function pad(freq, dur, vol) {
    if (!ctx || muted || document.hidden) return;
    try {
      if (ctx.state === 'suspended') ctx.resume();
      const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* ок */ }
  }
  function start(id) {
    if (!TRACKS[id]) { halt(); return; }
    if (cur === id && timer) return;
    halt();
    cur = id; step = 0;
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const ms = Math.round(60000 / TRACKS[id].bpm / 2);
    timer = setInterval(tickNote, ms);
  }
  function halt() { if (timer) { clearInterval(timer); timer = 0; } cur = null; }
  function stop() { halt(); override = false; scoreId = null; }
  // фоновый саундтрек по ситуации (не мешает радио/«безумию»)
  function mood(id, isMuted) {
    muted = !!isMuted;
    if (override) return;
    if (!id || !SCORE[id]) return;
    if (scoreId === id && timer) return;
    start(id); scoreId = id;
  }
  function play(id, isMuted) {
    muted = !!isMuted;
    override = !!(id && id !== 'off' && TRACKS[id] && !TRACKS[id].score);
    if (muted || !id || id === 'off') { halt(); scoreId = null; cur = id === 'off' ? null : id; return; }
    start(id); scoreId = null;
  }
  function setMute(isMuted) {
    muted = !!isMuted;
    if (muted) { if (timer) { clearInterval(timer); timer = 0; } }
    else if (cur && TRACKS[cur] && !timer) start(cur);
  }
  function nextRadio(isMuted) {
    rIdx = (rIdx + 1) % RADIO.length;
    const id = RADIO[rIdx];
    play(id, isMuted);
    return id === 'off' ? 'РАДИО ВЫКЛ' : '📻 ' + TRACKS[id].name;
  }
  function playRadio(isMuted) {
    const id = RADIO[rIdx];
    play(id, isMuted);
    return id === 'off' ? 'РАДИО ВЫКЛ' : '📻 ' + TRACKS[id].name;
  }
  function currentName() {
    const id = RADIO[rIdx];
    return id === 'off' ? 'ВЫКЛ' : TRACKS[id].name;
  }
  return { mood, play, stop, setMute, nextRadio, playRadio, currentName };
})();
