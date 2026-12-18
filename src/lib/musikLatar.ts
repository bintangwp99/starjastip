// =========================================================
// Musik latar video, disintesis langsung di browser (Web Audio).
// Tidak memakai file lagu → bebas hak cipta & tanpa API.
// Pola: progresi akor pop ceria + bass + arpeggio + ketukan ringan,
// variasinya ditentukan angka `benih` (tombol 🎲 = musik lain).
// =========================================================

const PROGRESI = [
  [0, 7, 9, 5], // I–V–vi–IV
  [9, 5, 0, 7], // vi–IV–I–V
  [0, 9, 5, 7], // I–vi–IV–V
  [0, 5, 9, 7], // I–IV–vi–V
];
const NADA_DASAR = [60, 62, 65, 67, 57]; // C, D, F, G, A (MIDI)

const frek = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Akor mayor/minor dari derajat skala mayor (0=I, 5=IV, 7=V, 9=vi). */
function akor(dasar: number, derajat: number) {
  const akar = dasar + derajat;
  const minor = derajat === 9 || derajat === 2 || derajat === 4;
  return [akar, akar + (minor ? 3 : 4), akar + 7];
}

/**
 * Render musik sepanjang `detik` menjadi AudioBuffer.
 * `volume` 0–1: kecilkan (mis. 0.45) bila ada suara narasi agar narasi tetap jelas.
 */
export async function buatMusikLatar(detik: number, benih: number, volume = 1): Promise<AudioBuffer> {
  const rate = 44100;
  const panjang = Math.ceil((detik + 0.5) * rate);
  const ctx = new OfflineAudioContext(2, panjang, rate);
  const prog = PROGRESI[benih % PROGRESI.length];
  const dasar = NADA_DASAR[Math.floor(benih / PROGRESI.length) % NADA_DASAR.length];
  const bpm = 96 + (benih % 4) * 6;
  const ketuk = 60 / bpm;
  const birama = ketuk * 4;

  const utama = ctx.createGain();
  utama.gain.value = 0.9 * volume;
  // fade in/out
  utama.gain.setValueAtTime(0, 0);
  utama.gain.linearRampToValueAtTime(0.9 * volume, 0.6);
  utama.gain.setValueAtTime(0.9 * volume, Math.max(0.7, detik - 1.2));
  utama.gain.linearRampToValueAtTime(0, detik + 0.3);
  const kompres = ctx.createDynamicsCompressor();
  utama.connect(kompres).connect(ctx.destination);

  const nada = (f: number, mulai: number, lama: number, tipe: OscillatorType, vol: number, serang = 0.01, potongFrek = 0) => {
    const o = ctx.createOscillator();
    o.type = tipe;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, mulai);
    g.gain.linearRampToValueAtTime(vol, mulai + serang);
    g.gain.exponentialRampToValueAtTime(0.0008, mulai + lama);
    let ujung: AudioNode = g;
    if (potongFrek) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = potongFrek;
      g.connect(lp);
      ujung = lp;
    }
    o.connect(g);
    ujung.connect(utama);
    o.start(mulai);
    o.stop(mulai + lama + 0.05);
  };

  // derau untuk hi-hat & snare
  const derau = ctx.createBuffer(1, rate, rate);
  const d = derau.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const pukul = (mulai: number, lama: number, vol: number, frekHp: number) => {
    const s = ctx.createBufferSource();
    s.buffer = derau;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = frekHp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, mulai);
    g.gain.exponentialRampToValueAtTime(0.0008, mulai + lama);
    s.connect(hp).connect(g).connect(utama);
    s.start(mulai);
    s.stop(mulai + lama + 0.02);
  };
  const kick = (mulai: number) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, mulai);
    o.frequency.exponentialRampToValueAtTime(45, mulai + 0.12);
    g.gain.setValueAtTime(0.7, mulai);
    g.gain.exponentialRampToValueAtTime(0.001, mulai + 0.25);
    o.connect(g).connect(utama);
    o.start(mulai);
    o.stop(mulai + 0.3);
  };

  const polaArp = [0, 1, 2, 1, 2, 0, 1, 2];
  for (let b = 0, t = 0; t < detik; b++, t += birama) {
    const [r, n3, n5] = akor(dasar, prog[b % 4]);
    // pad akor (lembut)
    for (const m of [r, n3, n5]) nada(frek(m), t, birama * 0.98, 'triangle', 0.05, 0.15, 1800);
    // bass: akar di ketuk 1 & 3
    nada(frek(r - 24), t, ketuk * 1.6, 'sine', 0.22);
    nada(frek(r - 24), t + ketuk * 2, ketuk * 1.6, 'sine', 0.2);
    // arpeggio plucky per ½ ketuk (oktaf atas)
    for (let k = 0; k < 8; k++) {
      const m = [r, n3, n5][polaArp[(k + b) % 8]] + 12;
      nada(frek(m), t + k * ketuk * 0.5, ketuk * 0.45, 'square', 0.025, 0.005, 2600);
    }
    // drum: kick 1 & 3, clap 2 & 4, hat tiap ½ ketuk (mulai birama ke-2 agar intro lembut)
    if (b > 0) {
      kick(t);
      kick(t + ketuk * 2);
      pukul(t + ketuk, 0.14, 0.18, 1500);
      pukul(t + ketuk * 3, 0.14, 0.18, 1500);
      for (let k = 0; k < 8; k++) pukul(t + k * ketuk * 0.5, 0.04, k % 2 ? 0.07 : 0.04, 7000);
    }
  }
  return ctx.startRendering();
}
