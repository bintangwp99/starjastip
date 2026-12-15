// =========================================================
// Mode 3D video Raka. Panggung, tokoh kartun & produk dibuat dengan Three.js,
// dirender ke canvas WebGL tersendiri, lalu ditempel ke canvas rekaman 2D
// (teks, harga, balon kata tetap digambar 2D di atasnya agar tajam & terbaca).
// Foto produk asli dipakai sebagai tekstur kotak 3D — harga tetap dari data.
// =========================================================
import * as THREE from 'three';
import { RUPA_MASKOT, RUPA_TEMAN, type PoseMaskot, type Rupa } from './maskot';
import type { AdeganVideo } from './types';

const W = 1080;
const H = 1920;

const jepit = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const keluar = (t: number) => 1 - Math.pow(1 - jepit(t), 3);
const pantul = (t: number) => {
  t = jepit(t);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const campur = (a: number, b: number, k: number) => a + (b - a) * k;

export interface PaletDunia {
  latar: [string, string, string];
  aksen: string;
  kilau: string; // "r,g,b"
}

export interface TitikLayar {
  x: number;
  y: number;
}

/** Hasil render satu frame: posisi kepala tokoh di layar (untuk balon kata). */
export interface Proyeksi {
  star: TitikLayar | null;
  teman: TitikLayar | null;
  temanBingung: boolean;
}

// ---------------------------------------------------------
// Tokoh kartun 3D (bentuk sederhana, warna sama dengan maskot 2D)
// ---------------------------------------------------------
interface Tokoh {
  akar: THREE.Group;
  badan: THREE.Group;
  kepala: THREE.Group;
  lenganA: THREE.Group; // sisi +x (melambai / menunjuk / garuk kepala)
  lenganB: THREE.Group; // sisi -x (menyuap cokelat)
  mulut: THREE.Mesh;
  mata: THREE.Mesh[];
  alis: THREE.Mesh[];
  cokelat: THREE.Group;
}

const bahan = (warna: string, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color: warna, roughness: 0.55, metalness: 0.05, ...o });

function bayang<T extends THREE.Object3D>(m: T): T {
  m.traverse((x) => {
    if ((x as THREE.Mesh).isMesh) {
      x.castShadow = true;
      x.receiveShadow = true;
    }
  });
  return m;
}

function buatTokoh(R: Rupa): Tokoh {
  const akar = new THREE.Group();
  const badan = new THREE.Group();
  akar.add(badan);

  // sepatu
  for (const x of [-0.13, 0.13]) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), bahan(R.sepatu));
    s.scale.set(1, 0.6, 1.5);
    s.position.set(x, 0.05, 0.04);
    badan.add(s);
  }
  // gamis / kaos (kerucut terpotong)
  const tubuh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.86, 28), bahan(R.bajuTerang));
  tubuh.position.y = 0.53;
  badan.add(tubuh);
  const rok = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.08, 28), bahan(R.baju));
  rok.position.y = 0.12;
  badan.add(rok);
  if (!R.rambut) {
    // sabuk emas + bintang di dada
    const sabuk = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 32), bahan('#D4A93A', { metalness: 0.6, roughness: 0.3 }));
    sabuk.rotation.x = Math.PI / 2;
    sabuk.position.y = 0.6;
    sabuk.scale.set(1, 1, 1);
    badan.add(sabuk);
    const bintang = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), bahan('#F1D27A', { metalness: 0.7, roughness: 0.25, emissive: '#5a4510' }));
    bintang.position.set(0, 0.8, 0.27);
    badan.add(bintang);
  } else {
    const kerah = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 24), bahan('#FFFFFF'));
    kerah.rotation.x = Math.PI / 2;
    kerah.position.y = 0.95;
    badan.add(kerah);
  }

  // kepala
  const kepala = new THREE.Group();
  kepala.position.y = 1.25;
  badan.add(kepala);
  const wajah = new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 24), bahan(R.kulit, { roughness: 0.7 }));
  kepala.add(wajah);
  if (!R.rambut) {
    // hijab: bola di belakang kepala + kerudung menjuntai ke bahu
    const hijab = new THREE.Mesh(new THREE.SphereGeometry(0.315, 32, 24), bahan(R.hijab, { metalness: 0.15 }));
    hijab.position.set(0, 0.02, -0.06);
    kepala.add(hijab);
    const juntai = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.3, 28, 1, true), bahan(R.hijab, { side: THREE.DoubleSide }));
    juntai.position.set(0, -0.26, -0.02);
    kepala.add(juntai);
    const dahi = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.05, 10, 32, Math.PI), bahan(R.hijabGelap));
    dahi.position.set(0, 0.02, 0.04);
    dahi.rotation.x = -0.35;
    kepala.add(dahi);
  } else {
    const rambut = new THREE.Mesh(new THREE.SphereGeometry(0.285, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2.1), bahan(R.hijab, { roughness: 0.9 }));
    rambut.position.set(0, 0.03, -0.02);
    rambut.rotation.x = -0.25;
    kepala.add(rambut);
    for (const x of [-0.27, 0.27]) {
      const telinga = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), bahan(R.kulit));
      telinga.position.set(x, -0.02, 0);
      kepala.add(telinga);
    }
  }
  const mata: THREE.Mesh[] = [];
  for (const x of [-0.09, 0.09]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), bahan('#1F2937', { roughness: 0.2 }));
    m.position.set(x, 0.03, 0.25);
    m.scale.set(1, 1.25, 0.6);
    kepala.add(m);
    mata.push(m);
    const kilau = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), bahan('#FFFFFF', { emissive: '#FFFFFF' }));
    kilau.position.set(x + 0.012, 0.045, 0.275);
    kepala.add(kilau);
    const pipi = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), bahan('#F472B6', { transparent: true, opacity: 0.45 }));
    pipi.position.set(x * 1.6, -0.06, 0.22);
    pipi.scale.set(1, 0.6, 0.4);
    kepala.add(pipi);
  }
  const alis: THREE.Mesh[] = [];
  for (const x of [-0.09, 0.09]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.01), bahan('#1F2937'));
    a.position.set(x, 0.11, 0.255);
    a.visible = false;
    kepala.add(a);
    alis.push(a);
  }
  const mulut = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), bahan('#9F1239'));
  mulut.position.set(0, -0.1, 0.25);
  mulut.scale.set(1.4, 0.35, 0.5);
  kepala.add(mulut);

  // lengan: pivot di bahu, lengan menggantung ke bawah
  const buatLengan = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.9, 0);
    const lengan = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.42, 12), bahan(R.baju));
    lengan.position.y = -0.21;
    pivot.add(lengan);
    const tangan = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), bahan(R.kulit));
    tangan.position.y = -0.45;
    pivot.add(tangan);
    badan.add(pivot);
    return pivot;
  };
  const lenganA = buatLengan(0.3);
  const lenganB = buatLengan(-0.3);

  // batang cokelat berbungkus emas di tangan B
  const cokelat = new THREE.Group();
  const batang = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.04), bahan('#5B3A1E', { roughness: 0.4 }));
  batang.position.y = -0.08;
  const bungkus = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.05), bahan('#D4A93A', { metalness: 0.7, roughness: 0.25 }));
  bungkus.position.y = 0.06;
  cokelat.add(batang, bungkus);
  cokelat.position.set(0, -0.52, 0.04);
  lenganB.add(cokelat);

  bayang(akar);
  return { akar, badan, kepala, lenganA, lenganB, mulut, mata, alis, cokelat };
}

/** Atur pose & ekspresi tokoh pada detik t. */
function poseTokoh(k: Tokoh, pose: PoseMaskot, t: number, bicara: boolean) {
  const ayun = Math.sin(t * 2.2) * 0.06;
  k.badan.position.y = 0;
  k.badan.rotation.set(0, 0, Math.sin(t * 2.2) * 0.03);
  k.kepala.rotation.set(Math.sin(t * 1.7) * 0.05, Math.sin(t * 1.3) * 0.12, 0);
  k.lenganA.rotation.set(0, 0, 0.15 + ayun);
  k.lenganB.rotation.set(0, 0, -0.15 - ayun);
  k.cokelat.visible = false;
  k.alis.forEach((a) => (a.visible = false));

  switch (pose) {
    case 'lambai':
      k.lenganA.rotation.z = 2.6 + Math.sin(t * 9) * 0.35;
      break;
    case 'tunjuk':
      k.lenganA.rotation.set(-0.4, 0, 1.35 + Math.sin(t * 3) * 0.05);
      break;
    case 'sorak':
    case 'loncat':
      k.lenganA.rotation.z = 2.7 + Math.sin(t * 7) * 0.15;
      k.lenganB.rotation.z = -2.7 - Math.sin(t * 7) * 0.15;
      k.badan.position.y = Math.abs(Math.sin(t * (pose === 'loncat' ? 6 : 7))) * (pose === 'loncat' ? 0.28 : 0.06);
      break;
    case 'makan': {
      const suap = 0.5 + 0.5 * Math.sin(t * 3.2);
      k.lenganB.rotation.set(campur(-1.0, -2.45, suap), 0, campur(-0.25, 0.35, suap));
      k.cokelat.visible = true;
      k.kepala.rotation.x = 0.06 * suap;
      break;
    }
    case 'bingung':
      k.lenganA.rotation.set(-0.3, 0, 2.75 + Math.sin(t * 10) * 0.12);
      k.kepala.rotation.z = 0.18;
      k.alis.forEach((a, i) => {
        a.visible = true;
        a.rotation.z = i === 0 ? 0.25 : -0.1;
      });
      break;
  }

  // mulut: bicara / mengunyah / bingung "o" / senyum
  if (bicara) k.mulut.scale.set(1.3, 0.3 + Math.abs(Math.sin(t * 13)) * 0.9, 0.5);
  else if (pose === 'makan') k.mulut.scale.set(1.2 + Math.abs(Math.sin(t * 9)) * 0.3, 0.4, 0.5);
  else if (pose === 'bingung') k.mulut.scale.set(0.7, 0.7, 0.5);
  else k.mulut.scale.set(1.5, 0.3, 0.5);
  // kedip tiap ±3 detik
  const kedip = t % 3.2 > 3.05 ? 0.15 : 1.25;
  k.mata.forEach((m) => (m.scale.y = kedip));
}

// ---------------------------------------------------------
// Dunia 3D
// ---------------------------------------------------------
export class Dunia3D {
  readonly kanvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private kamera = new THREE.PerspectiveCamera(42, W / H, 0.1, 100);
  private star = buatTokoh(RUPA_MASKOT);
  private teman = buatTokoh(RUPA_TEMAN);
  private panggung = new THREE.Group();
  private kota = new THREE.Group();
  private podium = new THREE.Group();
  private kotakUtama = new THREE.Group();
  private korsel = new THREE.Group();
  private konfeti: THREE.InstancedMesh;
  private bahanFoto = new Map<number, THREE.MeshStandardMaterial>();
  private bahanEmas = bahan('#D4A93A', { metalness: 0.75, roughness: 0.25 });
  private bahanLantai = bahan('#222222', { roughness: 0.85 });
  private bahanPentas = bahan('#FFFFFF', { roughness: 0.35, metalness: 0.1 });
  private bahanKota = bahan('#000000', { transparent: true, opacity: 0.35 });
  private cahayaBelakang = new THREE.PointLight('#F1D27A', 25, 20);
  private gayaKini = '';
  private dummy = new THREE.Object3D();
  private korselY = 1.4;

  constructor() {
    this.kanvas = document.createElement('canvas');
    this.kanvas.width = W;
    this.kanvas.height = H;
    this.renderer = new THREE.WebGLRenderer({ canvas: this.kanvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    // cahaya
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#555555', 1.1));
    const matahari = new THREE.DirectionalLight('#ffffff', 2.2);
    matahari.position.set(3, 7, 5);
    matahari.castShadow = true;
    matahari.shadow.mapSize.set(1024, 1024);
    matahari.shadow.camera.left = -5;
    matahari.shadow.camera.right = 5;
    matahari.shadow.camera.top = 5;
    matahari.shadow.camera.bottom = -5;
    this.scene.add(matahari);
    this.cahayaBelakang.position.set(-2.5, 3, -2.5);
    this.scene.add(this.cahayaBelakang);

    // lantai + panggung bundar bertepi emas
    const lantai = new THREE.Mesh(new THREE.CircleGeometry(30, 48), this.bahanLantai);
    lantai.rotation.x = -Math.PI / 2;
    lantai.receiveShadow = true;
    this.panggung.add(lantai);
    const pentas = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.1, 64), this.bahanPentas);
    pentas.position.y = 0.05;
    pentas.receiveShadow = true;
    const tepi = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.04, 8, 96), this.bahanEmas);
    tepi.rotation.x = Math.PI / 2;
    tepi.position.y = 0.1;
    this.panggung.add(pentas, tepi);
    this.scene.add(this.panggung);

    // siluet kota Dubai di belakang (Burj Khalifa di tengah)
    const gedung: [number, number, number][] = [
      [-6, 2.5, 1.2], [-4.4, 3.6, 0.9], [-3, 2.2, 1.3], [-1.6, 4.2, 0.7], [1.6, 3.4, 0.8], [3, 2.6, 1.2], [4.5, 4, 0.9], [6, 2.4, 1.3],
    ];
    for (const [x, h, w] of gedung) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), this.bahanKota);
      g.position.set(x, h / 2, -9);
      this.kota.add(g);
    }
    let y = 0;
    [[0.9, 2.4], [0.65, 2], [0.45, 1.8], [0.28, 1.5], [0.12, 1.6]].forEach(([r, h]) => {
      const tingkat = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, h, 6), this.bahanKota);
      tingkat.position.set(0, y + h / 2, -10);
      this.kota.add(tingkat);
      y += h;
    });
    this.scene.add(this.kota);

    // podium produk
    const tiang = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.55, 0.5, 48), bahan('#FFFFFF', { roughness: 0.3 }));
    tiang.position.y = 0.35;
    const cincin = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 8, 64), this.bahanEmas);
    cincin.rotation.x = Math.PI / 2;
    cincin.position.y = 0.6;
    this.podium.add(tiang, cincin);
    this.kotakUtama.position.y = 1.25;
    this.podium.add(this.kotakUtama);
    bayang(this.podium);
    this.scene.add(this.podium);

    this.scene.add(this.korsel);
    this.scene.add(this.star.akar, this.teman.akar);

    // konfeti / kilau melayang
    this.konfeti = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.035, 0.005), bahan('#ffffff', { emissive: '#333333' }), 70);
    for (let i = 0; i < 70; i++) this.konfeti.setColorAt(i, new THREE.Color(['#F1D27A', '#FFFFFF', '#F472B6', '#06D6A0'][i % 4]));
    this.scene.add(this.konfeti);
  }

  /** Siapkan warna sesuai gaya & tekstur foto produk (dipanggil sebelum memutar). */
  siapkan(gaya: string, P: PaletDunia, foto: Map<number, HTMLImageElement>) {
    if (gaya !== this.gayaKini) {
      this.gayaKini = gaya;
      const kanvas = document.createElement('canvas');
      kanvas.width = 4;
      kanvas.height = 256;
      const c = kanvas.getContext('2d')!;
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, P.latar[0]);
      g.addColorStop(0.55, P.latar[1]);
      g.addColorStop(1, P.latar[2]);
      c.fillStyle = g;
      c.fillRect(0, 0, 4, 256);
      const tekstur = new THREE.CanvasTexture(kanvas);
      tekstur.colorSpace = THREE.SRGBColorSpace;
      (this.scene.background as THREE.Texture | null)?.dispose();
      this.scene.background = tekstur;
      this.scene.fog = new THREE.Fog(P.latar[2], 9, 24);
      this.bahanLantai.color.set(P.latar[2]).multiplyScalar(0.8);
      this.bahanKota.color.set(P.latar[0]).multiplyScalar(0.55);
      this.cahayaBelakang.color.set(P.aksen);
      this.bahanPentas.color.set(P.latar[1]).lerp(new THREE.Color('#FFFFFF'), 0.45);
    }
    for (const [id, img] of foto) {
      if (this.bahanFoto.has(id)) continue;
      const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      this.bahanFoto.set(id, bahan('#ffffff', { map: t, roughness: 0.45 }));
    }
  }

  /** Kotak produk 3D: muka depan & belakang = foto asli, sisi emas. */
  private kotakProduk(id: number, ukuran = 1) {
    const foto = this.bahanFoto.get(id) ?? bahan('#FBF3DC');
    const m = new THREE.Mesh(new THREE.BoxGeometry(ukuran, ukuran, ukuran * 0.2), [this.bahanEmas, this.bahanEmas, this.bahanEmas, this.bahanEmas, foto, foto]);
    m.castShadow = true;
    return m;
  }

  private isiKotak(grup: THREE.Group, id: number) {
    if (grup.userData.id === id) return;
    grup.clear();
    grup.add(this.kotakProduk(id));
    grup.userData.id = id;
  }

  private isiKorsel(ids: number[]) {
    const kunci = ids.join(',');
    if (this.korsel.userData.kunci === kunci) return;
    this.korsel.clear();
    const daftar = ids.length ? Array.from({ length: Math.max(4, ids.length) }, (_, i) => ids[i % ids.length]) : [];
    const n = Math.max(daftar.length, 1);
    daftar.forEach((id, i) => {
      const kotak = this.kotakProduk(id, 0.75);
      const a = (i / n) * Math.PI * 2;
      kotak.position.set(Math.sin(a) * 2.1, 1.4, Math.cos(a) * 2.1);
      kotak.userData.a = a;
      this.korsel.add(kotak);
    });
    this.korsel.userData.kunci = kunci;
  }

  private arahKamera(px: number, py: number, pz: number, lx: number, ly: number, lz: number) {
    this.kamera.position.set(px, py, pz);
    this.kamera.lookAt(lx, ly, lz);
  }

  private keLayar(obj: THREE.Object3D, naik = 0.35): TitikLayar | null {
    if (!obj.visible) return null;
    const v = new THREE.Vector3();
    obj.getWorldPosition(v);
    v.y += naik;
    v.project(this.kamera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  }

  /** Render adegan ke-i pada detik t (lokal) — `waktu` = detik global (untuk konfeti). */
  render(adegan: AdeganVideo[], i: number, t: number, waktu: number): Proyeksi {
    const a = adegan[i];
    const semuaId = [...new Set(adegan.filter((x) => x.produk_id).map((x) => x.produk_id))].filter((id) => this.bahanFoto.has(id));
    const { star, teman } = this;
    star.akar.visible = false;
    teman.akar.visible = false;
    this.podium.visible = false;
    this.korsel.visible = false;
    let temanBingung = false;

    switch (a.jenis) {
      case 'pembuka': {
        star.akar.visible = true;
        star.akar.position.set(-0.55, 0.1, 0);
        star.akar.rotation.y = 0.2 + Math.sin(t * 0.8) * 0.15;
        poseTokoh(star, 'lambai', t, t > 0.6 && t < a.durasi - 0.3);
        const k = keluar(t / a.durasi);
        this.arahKamera(Math.sin(t * 0.4) * 0.8, campur(2.6, 1.8, k), campur(8.5, 6.2, k), -0.1, 1.75, 0);
        break;
      }
      case 'produk': {
        this.podium.visible = true;
        this.podium.position.set(0, 0.1, 0);
        this.isiKotak(this.kotakUtama, a.produk_id);
        const muncul = pantul(t / 0.7);
        this.kotakUtama.scale.setScalar(Math.max(0.01, muncul));
        this.kotakUtama.rotation.y = (1 - keluar(t / 1.2)) * Math.PI * 2 + Math.sin(t * 1.4) * 0.35;
        this.kotakUtama.position.y = 1.25 + Math.sin(t * 2) * 0.06;
        const sudut = -0.7 + (t / a.durasi) * 1.2;
        this.arahKamera(Math.sin(sudut) * 3.8, 1.5, Math.cos(sudut) * 3.8, 0, 1.05, 0);
        break;
      }
      case 'drama': {
        const dialog = (a.dialog ?? []).filter((d) => d.teks);
        const n = Math.max(1, dialog.length);
        const per = Math.max(0.8, (a.durasi - 0.3) / n);
        const wb = a.waktu_baris && a.waktu_baris.length === n ? a.waktu_baris : null;
        let ke = Math.min(n - 1, Math.floor(t / per));
        if (wb) {
          ke = 0;
          while (ke < n - 1 && t >= wb[ke + 1]) ke++;
        }
        const baris = dialog[ke];
        const sebut = dialog.findIndex((d) => /star\s*jastip/i.test(d.teks));
        const titikJawab = sebut >= 0 ? sebut : n - 1;
        const sudahJawab = ke >= titikJawab;
        const tBaris = wb ? t - wb[ke] : t - ke * per;
        const bicaraStar = baris?.siapa === 'star' && tBaris > 0.15;
        const bicaraTeman = baris?.siapa === 'teman' && tBaris > 0.15;
        star.akar.visible = true;
        teman.akar.visible = true;
        star.akar.position.set(-0.7, 0.1, 0);
        teman.akar.position.set(0.7, 0.1, 0);
        star.akar.rotation.y = 0.35;
        teman.akar.rotation.y = -0.45;
        poseTokoh(star, sudahJawab && bicaraStar ? 'tunjuk' : 'makan', t, bicaraStar);
        const poseTeman: PoseMaskot = sudahJawab && ke > titikJawab ? 'sorak' : 'bingung';
        poseTokoh(teman, poseTeman, t + 1.3, bicaraTeman);
        temanBingung = poseTeman === 'bingung';
        // kamera mendekat & sedikit bergeser ke tokoh yang sedang bicara
        const arah = baris?.siapa === 'teman' ? 1 : -1;
        const geser = campur(0, arah * 0.2, keluar(tBaris / 0.6));
        this.arahKamera(geser, 1.7, campur(7.4, 6.6, keluar(t / a.durasi)), geser * 0.5, 1.5, 0);
        break;
      }
      case 'penutup': {
        this.korsel.visible = semuaId.length > 0;
        this.isiKorsel(semuaId);
        // kotak produk berputar rendah di panggung, di bawah tombol ajakan
        this.korselY = 0.5;
        this.korsel.scale.setScalar(0.75);
        this.arahKamera(Math.sin(t * 0.5) * 1.2, 2.6, 7.5, 0, 2.1, 0);
        break;
      }
      default: {
        // pembuka slide / kupon / hitung mundur: korsel produk berputar di belakang teks
        this.korsel.visible = semuaId.length > 0;
        this.isiKorsel(semuaId);
        this.korselY = 1.4;
        this.korsel.scale.setScalar(1);
        const s = t * 0.35 + i;
        this.arahKamera(Math.sin(s) * 7, 3.2, Math.cos(s) * 7, 0, 1.4, 0);
      }
    }

    // korsel berputar, tiap kotak juga berputar sendiri
    this.korsel.rotation.y = waktu * 0.5;
    this.korsel.children.forEach((k, j) => {
      k.rotation.y = -waktu * 0.5 + Math.sin(waktu * 1.5 + j) * 0.3;
      k.position.y = this.korselY / this.korsel.scale.y + Math.sin(waktu * 2 + j) * 0.12;
    });

    // konfeti jatuh berputar
    for (let j = 0; j < 70; j++) {
      const x = ((j * 2.37) % 12) - 6 + Math.sin(waktu * 0.7 + j) * 0.4;
      const y = 7 - ((waktu * (0.5 + (j % 5) * 0.12) + j * 0.53) % 8);
      const z = ((j * 1.91) % 8) - 5;
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(waktu * 2 + j, waktu * 3 + j * 0.5, 0);
      this.dummy.updateMatrix();
      this.konfeti.setMatrixAt(j, this.dummy.matrix);
    }
    this.konfeti.instanceMatrix.needsUpdate = true;

    this.renderer.render(this.scene, this.kamera);
    return {
      star: this.keLayar(star.kepala),
      teman: this.keLayar(teman.kepala),
      temanBingung,
    };
  }

  buang() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const b = m.material;
      if (Array.isArray(b)) b.forEach((x) => x.dispose());
      else b?.dispose();
    });
    this.bahanFoto.forEach((b) => {
      b.map?.dispose();
      b.dispose();
    });
    (this.scene.background as THREE.Texture | null)?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
