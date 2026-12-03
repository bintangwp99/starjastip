import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { KARYAWAN_AI } from '../../../config/kantorAi';
import {
  JUMLAH_KURSI_RAPAT,
  KURSI_KERJA,
  MEJA_MANAJER,
  MEJA_MEETING,
  MEJA_SHARING,
  BAR_KOPI,
  ICE,
  RUANG_MANAJER,
  RUANG_MEETING,
  RUPA,
  type Ruang,
  SIMPUL_DENAH,
  SOFA,
  suasana,
  sudutKe,
  useKantorHidup,
  type Posisi,
  type SinyalRapat,
} from './otakKantor';

// =========================================================
// Ruang kantor 3D (Three.js lewat React Three Fiber): ruang manajer,
// meja sharing, ruang meeting (tim berkumpul saat ada perintah), pantry & sofa.
// Denah (x 0..100, y 38..100) → dunia: X = (x-50)·0.2, Z = (y-40)·0.25.
// Semua bentuk dibuat dari geometri dasar — tanpa file model/tekstur luar.
// =========================================================

const keX = (x: number) => (x - 50) * 0.2;
const keZ = (y: number) => (y - 40) * 0.25;
const SKALA_Y = 1.25; // 0.25 / 0.2 → kecepatan jalan sama ke segala arah
const MAJU = 0.45; // saat duduk, kursi digeser mendekat ke meja

const klikAman = (fn: () => void) => (e: ThreeEvent<MouseEvent>) => {
  e.stopPropagation();
  fn();
};
const kursorTangan = {
  onPointerOver: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
  },
  onPointerOut: () => {
    document.body.style.cursor = '';
  },
};

/** Tekstur dari canvas 2D (papan nama, papan rencana) — memakai font halaman, tanpa unduhan. */
function useTeksturKanvas(lebar: number, tinggi: number, gambar: (c: CanvasRenderingContext2D) => void) {
  return useMemo(() => {
    const kanvas = document.createElement('canvas');
    kanvas.width = lebar;
    kanvas.height = tinggi;
    gambar(kanvas.getContext('2d')!);
    const t = new THREE.CanvasTexture(kanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

// ---------------------------------------------------------
// Karakter
// ---------------------------------------------------------
function Karakter({
  nama,
  p,
  sibuk,
  teks,
  onPilih,
}: {
  nama: string;
  p: Posisi;
  sibuk: boolean;
  teks: string | null;
  onPilih: () => void;
}) {
  const r = RUPA[nama] ?? RUPA.Bima;
  const akar = useRef<THREE.Group>(null);
  const tubuh = useRef<THREE.Group>(null);
  const kakiK = useRef<THREE.Group>(null);
  const kakiN = useRef<THREE.Group>(null);
  const lenganK = useRef<THREE.Group>(null);
  const lenganN = useRef<THREE.Group>(null);
  const mata = useRef<THREE.Group>(null);

  // Gerak: dari posisi sekarang ke target dalam p.dur detik (selaras dengan jadwal di useKantorHidup).
  const gerak = useRef({ dari: new THREE.Vector3(keX(p.x), 0, keZ(p.y)), ke: new THREE.Vector3(keX(p.x), 0, keZ(p.y)), mulai: 0, dur: 0 });
  const sekarang = useRef(new THREE.Vector3(keX(p.x), 0, keZ(p.y)));
  const arah = useRef(p.sudut);
  const dudukRef = useRef(p.mode === 'duduk' || p.mode === 'rapat' ? 1 : 0);
  const majuRef = useRef(p.mode === 'duduk' ? 1 : 0);

  useEffect(() => {
    const g = gerak.current;
    g.dari.copy(sekarang.current);
    g.ke.set(keX(p.x), 0, keZ(p.y));
    g.mulai = performance.now() / 1000;
    g.dur = p.dur;
  }, [p.x, p.y, p.dur]);

  useFrame((state, delta) => {
    const g = gerak.current;
    const t = state.clock.elapsedTime;
    const k = g.dur > 0 ? Math.min(1, (performance.now() / 1000 - g.mulai) / g.dur) : 1;
    const lama = sekarang.current.clone();
    sekarang.current.lerpVectors(g.dari, g.ke, k);
    const geser = sekarang.current.clone().sub(lama);
    const berjalan = p.mode === 'jalan' && k < 1 && geser.lengthSq() > 1e-8;
    const duduk = p.mode === 'duduk' || p.mode === 'rapat';

    // Arah hadap: arah jalan, atau arah tempat duduk/singgah.
    const tujuanArah = berjalan ? Math.atan2(geser.x, geser.z) : p.sudut;
    let selisih = tujuanArah - arah.current;
    selisih = Math.atan2(Math.sin(selisih), Math.cos(selisih));
    arah.current += selisih * Math.min(1, delta * 8);

    dudukRef.current += ((duduk ? 1 : 0) - dudukRef.current) * Math.min(1, delta * 6);
    majuRef.current += ((p.mode === 'duduk' ? 1 : 0) - majuRef.current) * Math.min(1, delta * 5);
    if (akar.current) {
      const m = MAJU * majuRef.current; // kursi kerja digeser mendekat ke meja
      akar.current.position.set(
        sekarang.current.x + Math.sin(p.sudut) * m,
        -0.24 * dudukRef.current,
        sekarang.current.z + Math.cos(p.sudut) * m,
      );
      akar.current.rotation.y = arah.current;
    }
    const ayun = berjalan ? Math.sin(t * 11) : 0;
    const dd = dudukRef.current;
    if (kakiK.current && kakiN.current) {
      kakiK.current.rotation.x = (-Math.PI / 2) * dd + ayun * 0.6 * (1 - dd);
      kakiN.current.rotation.x = (-Math.PI / 2) * dd - ayun * 0.6 * (1 - dd);
    }
    if (lenganK.current && lenganN.current) {
      if (p.mode === 'duduk') {
        const cepat = sibuk ? 26 : 9;
        lenganK.current.rotation.x = -1.25 + Math.sin(t * cepat) * 0.12;
        lenganN.current.rotation.x = -1.25 + Math.sin(t * cepat + 1.7) * 0.12;
      } else if (p.mode === 'rapat') {
        lenganK.current.rotation.x = -0.75 + Math.sin(t * 1.3) * 0.05;
        lenganN.current.rotation.x = -0.75 + Math.sin(t * 1.3 + 1) * 0.05;
      } else {
        lenganK.current.rotation.x = -ayun * 0.5;
        lenganN.current.rotation.x = ayun * 0.5;
      }
    }
    if (tubuh.current) tubuh.current.position.y = berjalan ? Math.abs(Math.sin(t * 11)) * 0.05 : Math.sin(t * 1.8 + nama.length) * 0.012;
    if (mata.current) mata.current.scale.y = (t + nama.length) % 4.3 < 0.12 ? 0.1 : 1;
  });

  const kain = (warna: string) => <meshStandardMaterial color={warna} roughness={0.8} />;
  const tampilSibuk = sibuk && p.mode === 'duduk';

  return (
    <group ref={akar} onClick={klikAman(onPilih)} {...kursorTangan}>
      <group ref={tubuh}>
        {/* kaki (poros di pinggul) */}
        {[
          [kakiK, -0.11],
          [kakiN, 0.11],
        ].map(([ref, x]) => (
          <group key={x as number} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 0.72, 0]}>
            <mesh position={[0, -0.34, 0]} castShadow>
              <capsuleGeometry args={[0.085, 0.5, 4, 8]} />
              {kain(r.celana)}
            </mesh>
            <mesh position={[0, -0.68, 0.05]} castShadow>
              <boxGeometry args={[0.15, 0.08, 0.24]} />
              <meshStandardMaterial color="#1f2937" />
            </mesh>
          </group>
        ))}
        {/* badan */}
        <mesh position={[0, 1.02, 0]} castShadow>
          <capsuleGeometry args={[0.22, 0.38, 6, 12]} />
          {kain(r.baju)}
        </mesh>
        {/* lengan (poros di bahu) */}
        {[
          [lenganK, -0.3],
          [lenganN, 0.3],
        ].map(([ref, x]) => (
          <group key={x as number} ref={ref as React.RefObject<THREE.Group>} position={[x as number, 1.24, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow>
              <capsuleGeometry args={[0.07, 0.34, 4, 8]} />
              {kain(r.baju)}
            </mesh>
            <mesh position={[0, -0.46, 0]}>
              <sphereGeometry args={[0.07, 10, 10]} />
              {kain(r.kulit)}
            </mesh>
          </group>
        ))}
        {/* kepala */}
        <group position={[0, 1.58, 0]}>
          {r.hijab ? (
            <>
              <mesh castShadow>
                <sphereGeometry args={[0.27, 20, 20]} />
                {kain(r.hijab)}
              </mesh>
              <mesh position={[0, -0.24, -0.02]} castShadow>
                <coneGeometry args={[0.33, 0.36, 20]} />
                {kain(r.hijab)}
              </mesh>
              <mesh position={[0, -0.02, 0.1]} scale={[0.82, 0.95, 0.75]}>
                <sphereGeometry args={[0.22, 20, 20]} />
                {kain(r.kulit)}
              </mesh>
            </>
          ) : (
            <>
              <mesh castShadow>
                <sphereGeometry args={[0.24, 20, 20]} />
                {kain(r.kulit)}
              </mesh>
              <mesh position={[0, 0.07, -0.03]} scale={[1.05, 0.8, 1.05]}>
                <sphereGeometry args={[0.245, 20, 20, 0, Math.PI * 2, 0, Math.PI / 1.8]} />
                {kain(r.rambut)}
              </mesh>
            </>
          )}
          <group ref={mata} position={[0, 0.02, 0.2]}>
            {[-0.075, 0.075].map((x) => (
              <mesh key={x} position={[x, 0, 0]}>
                <sphereGeometry args={[0.03, 8, 8]} />
                <meshBasicMaterial color="#111827" />
              </mesh>
            ))}
          </group>
          {r.kacamata &&
            [-0.075, 0.075].map((x) => (
              <mesh key={x} position={[x, 0.02, 0.215]}>
                <torusGeometry args={[0.055, 0.01, 6, 16]} />
                <meshBasicMaterial color="#111827" />
              </mesh>
            ))}
          <mesh position={[0, -0.08, 0.2]} rotation={[0, 0, Math.PI]}>
            <torusGeometry args={[0.05, 0.012, 6, 12, Math.PI]} />
            <meshBasicMaterial color="#7c2d12" />
          </mesh>
        </group>
      </group>

      {/* nama di atas kepala + gelembung obrolan */}
      <Html position={[0, 2.02, 0]} zIndexRange={[30, 10]} style={{ pointerEvents: 'none', transform: 'translate(-50%, -100%)' }}>
        <div className="flex flex-col items-center gap-1">
          {(teks || tampilSibuk) && (
            <span
              className={`k3-gelembung block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium shadow ${
                tampilSibuk ? 'bg-emas text-navy' : 'bg-white text-gray-700'
              }`}
            >
              {tampilSibuk ? '⏳ Sedang bekerja...' : teks}
            </span>
          )}
          <span
            className={`whitespace-nowrap rounded px-1.5 py-px text-[10px] font-bold leading-tight shadow-sm ${
              sibuk ? 'bg-emas text-navy' : 'bg-navy/85 text-white'
            }`}
          >
            {nama}
          </span>
        </div>
      </Html>
    </group>
  );
}

// ---------------------------------------------------------
// Perabot
// ---------------------------------------------------------
function Kursi({ di, sudut, warna = '#13235b' }: { di: [number, number]; sudut: number; warna?: string }) {
  return (
    <group position={[di[0], 0, di[1]]} rotation={[0, sudut, 0]}>
      <mesh position={[0, 0.46, 0]} castShadow>
        <boxGeometry args={[0.5, 0.07, 0.5]} />
        <meshStandardMaterial color={warna} />
      </mesh>
      <mesh position={[0, 0.82, -0.24]} castShadow>
        <boxGeometry args={[0.5, 0.62, 0.07]} />
        <meshStandardMaterial color={warna} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.44, 8]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
    </group>
  );
}

/** Layar dengan ikon peran; menyala lebih terang saat pemiliknya bekerja. */
function Layar({ ikon, sibuk, lebar, tinggi }: { ikon: string; sibuk: boolean; lebar: number; tinggi: number }) {
  const bahan = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (bahan.current) bahan.current.emissiveIntensity = sibuk ? 1.1 + Math.sin(clock.elapsedTime * 8) * 0.35 : 0.35;
  });
  const tekstur = useTeksturKanvas(128, 80, (c) => {
    c.fillStyle = '#0f172a';
    c.fillRect(0, 0, 128, 80);
    c.font = '44px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(ikon, 64, 44);
  });
  return (
    <mesh>
      <planeGeometry args={[lebar, tinggi]} />
      <meshStandardMaterial ref={bahan} map={tekstur} emissive={sibuk ? '#7dd3fc' : '#94a3b8'} emissiveMap={tekstur} />
    </mesh>
  );
}

/** Laptop di meja sharing. Layar menghadap pemakainya (arah +Z lokal = arah pemakai). */
function Laptop({ di, sudut, ikon, sibuk }: { di: [number, number]; sudut: number; ikon: string; sibuk: boolean }) {
  return (
    <group position={[di[0], 0.8, di[1]]} rotation={[0, sudut, 0]}>
      <mesh position={[0, 0.012, 0.05]} castShadow>
        <boxGeometry args={[0.5, 0.025, 0.34]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <group position={[0, 0.02, -0.12]} rotation={[-0.25, 0, 0]}>
        <mesh position={[0, 0.17, -0.012]} castShadow>
          <boxGeometry args={[0.5, 0.34, 0.02]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
        <group position={[0, 0.17, 0.001]}>
          <Layar ikon={ikon} sibuk={sibuk} lebar={0.44} tinggi={0.28} />
        </group>
      </group>
    </group>
  );
}

function MejaSharing({ ikon, aktif }: { ikon: Record<string, string>; aktif: string | null }) {
  const m = MEJA_SHARING;
  const x = (keX(m.x1) + keX(m.x2)) / 2;
  const z = (keZ(m.y1) + keZ(m.y2)) / 2;
  const p = keX(m.x2) - keX(m.x1);
  const l = keZ(m.y2) - keZ(m.y1);
  const kursiKerja = Object.entries(KURSI_KERJA).filter(([n]) => n !== 'Bima');
  return (
    <group>
      <RoundedBox args={[p, 0.08, l]} radius={0.04} position={[x, 0.76, z]} castShadow receiveShadow>
        <meshStandardMaterial color="#c49a6c" roughness={0.55} />
      </RoundedBox>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[x + sx * (p / 2 - 0.25), 0.38, z]} castShadow>
          <boxGeometry args={[0.1, 0.72, l - 0.3]} />
          <meshStandardMaterial color="#8b5e3c" />
        </mesh>
      ))}
      <mesh position={[x, 0.38, z]}>
        <boxGeometry args={[p - 0.6, 0.5, 0.06]} />
        <meshStandardMaterial color="#8b5e3c" />
      </mesh>
      {/* tanaman kecil & gelas di tengah meja */}
      <mesh position={[x, 0.9, z]} castShadow>
        <cylinderGeometry args={[0.12, 0.1, 0.2, 12]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[x, 1.08, z]}>
        <icosahedronGeometry args={[0.18, 0]} />
        <meshStandardMaterial color="#16a34a" flatShading />
      </mesh>
      {kursiKerja.map(([n, id]) => {
        const s = SIMPUL_DENAH[id];
        const belakangMeja = s.y < m.y1; // duduk di sisi belakang, menghadap kamera
        const sudut = belakangMeja ? 0 : Math.PI;
        const sx = keX(s.x);
        const kursiZ = keZ(s.y) + (belakangMeja ? MAJU : -MAJU);
        const laptopZ = belakangMeja ? keZ(m.y1) + 0.35 : keZ(m.y2) - 0.35;
        return (
          <group key={n}>
            <Kursi di={[sx, kursiZ]} sudut={sudut} />
            {/* Laptop menghadap pemakai: pemakai di belakang meja → layar menghadap -Z */}
            <Laptop di={[sx, laptopZ]} sudut={belakangMeja ? Math.PI : 0} ikon={ikon[n]} sibuk={aktif === n} />
          </group>
        );
      })}
    </group>
  );
}

function MejaManajer({ ikon, sibuk }: { ikon: string; sibuk: boolean }) {
  const x = keX(MEJA_MANAJER.x);
  const z = keZ(MEJA_MANAJER.y);
  const kursi = SIMPUL_DENAH[KURSI_KERJA.Bima];
  return (
    <group>
      <group position={[x, 0, z]}>
        <RoundedBox args={[2.3, 0.08, 1.3]} radius={0.03} position={[0, 0.76, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#7f5539" roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0.38, 0.6]} castShadow receiveShadow>
          <boxGeometry args={[2.2, 0.72, 0.06]} />
          <meshStandardMaterial color="#6b4430" />
        </mesh>
        {[-1.05, 1.05].map((sx) => (
          <mesh key={sx} position={[sx, 0.38, 0]} castShadow>
            <boxGeometry args={[0.06, 0.72, 1.2]} />
            <meshStandardMaterial color="#6b4430" />
          </mesh>
        ))}
        {/* monitor (menghadap penonton agar layar yang menyala terlihat) */}
        <group position={[-0.5, 0.8, -0.1]} rotation={[0, 0.35, 0]}>
          <mesh position={[0, 0.12, 0]}>
            <boxGeometry args={[0.08, 0.24, 0.08]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
          <mesh position={[0, 0.46, 0]} castShadow>
            <boxGeometry args={[0.8, 0.5, 0.05]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
          <group position={[0, 0.46, 0.028]}>
            <Layar ikon={ikon} sibuk={sibuk} lebar={0.72} tinggi={0.42} />
          </group>
        </group>
        <mesh position={[0.6, 0.86, 0.25]} castShadow>
          <cylinderGeometry args={[0.06, 0.05, 0.13, 12]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.3, 0.81, -0.1]}>
          <boxGeometry args={[0.35, 0.03, 0.25]} />
          <meshStandardMaterial color="#fef3c7" />
        </mesh>
      </group>
      <Kursi di={[keX(kursi.x), keZ(kursi.y) + MAJU]} sudut={0} warna="#1f2937" />
    </group>
  );
}

function MejaMeeting() {
  const x = keX(MEJA_MEETING.x);
  const z = keZ(MEJA_MEETING.y);
  const kursi = Array.from({ length: JUMLAH_KURSI_RAPAT }, (_, i) => SIMPUL_DENAH[`m${i}`]);
  return (
    <group>
      <group position={[x, 0, z]} scale={[MEJA_MEETING.rx * 0.2, 1, MEJA_MEETING.ry * 0.25]}>
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[1, 1, 0.08, 40]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.3} />
        </mesh>
      </group>
      <mesh position={[x, 0.38, z]} castShadow>
        <cylinderGeometry args={[0.25, 0.35, 0.72, 16]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {kursi.map((k, i) => (
        <Kursi key={i} di={[keX(k.x), keZ(k.y)]} sudut={sudutKe(k, MEJA_MEETING)} warna="#d4af37" />
      ))}
    </group>
  );
}

/** Dinding kaca dari (x1,z1) ke (x2,z2) di dunia 3D. */
function Kaca({ dari, ke }: { dari: [number, number]; ke: [number, number] }) {
  const dx = ke[0] - dari[0];
  const dz = ke[1] - dari[1];
  const panjang = Math.hypot(dx, dz);
  const sudut = Math.atan2(dx, dz) - Math.PI / 2;
  const cx = (dari[0] + ke[0]) / 2;
  const cz = (dari[1] + ke[1]) / 2;
  return (
    <group position={[cx, 0, cz]} rotation={[0, sudut, 0]}>
      <mesh position={[0, 1.25, 0]}>
        <boxGeometry args={[panjang, 2.5, 0.04]} />
        <meshStandardMaterial color="#bfdbfe" transparent opacity={0.22} roughness={0.1} metalness={0.1} depthWrite={false} />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <boxGeometry args={[panjang, 0.05, 0.06]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <boxGeometry args={[panjang, 0.05, 0.06]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * panjang) / 2, 1.25, 0]}>
          <boxGeometry args={[0.05, 2.5, 0.06]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      ))}
    </group>
  );
}

/** Plang nama ruangan (tekstur kanvas) yang ditempel di kaca. */
function Plang({ teks, x, z }: { teks: string; x: number; z: number }) {
  const tekstur = useTeksturKanvas(512, 120, (c) => {
    c.fillStyle = '#13235b';
    c.beginPath();
    c.roundRect(4, 4, 504, 112, 14);
    c.fill();
    c.strokeStyle = '#d4af37';
    c.lineWidth = 6;
    c.stroke();
    c.fillStyle = '#d4af37';
    c.font = 'bold 50px Inter, "Segoe UI", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(teks.toUpperCase(), 256, 64);
  });
  return (
    <mesh position={[x, 1.95, z]}>
      <planeGeometry args={[2.5, 0.59]} />
      <meshBasicMaterial map={tekstur} toneMapped={false} />
    </mesh>
  );
}

/** Ruang berdinding kaca: dinding samping (ke tengah kantor) + dinding depan dengan pintu. */
function RuangKaca({ r, sisi, label }: { r: Ruang; sisi: 'kanan' | 'kiri'; label: string }) {
  const x1 = keX(r.x1);
  const x2 = keX(r.x2);
  const zDepan = keZ(r.y2);
  const p1 = keX(r.pintu[0]);
  const p2 = keX(r.pintu[1]);
  const xSamping = sisi === 'kanan' ? x2 : x1;
  return (
    <group>
      <Kaca dari={[xSamping, 0]} ke={[xSamping, zDepan]} />
      <Kaca dari={[x1, zDepan]} ke={[p1, zDepan]} />
      <Kaca dari={[p2, zDepan]} ke={[x2, zDepan]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(x1 + x2) / 2, 0.004, zDepan / 2]} receiveShadow>
        <planeGeometry args={[x2 - x1, zDepan]} />
        <meshStandardMaterial color={sisi === 'kanan' ? '#d9c7a7' : '#d6dde8'} />
      </mesh>
      {/* plang nama ruangan, menempel di panel kaca terlebar */}
      <Plang teks={label} x={p1 - x1 > x2 - p2 ? (x1 + p1) / 2 : (p2 + x2) / 2} z={zDepan + 0.04} />
    </group>
  );
}

function Tanaman({ posisi }: { posisi: [number, number, number] }) {
  return (
    <group position={posisi}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.22, 0.5, 14]} />
        <meshStandardMaterial color="#b45309" />
      </mesh>
      {[0, 1.2, 2.4, 3.6, 4.8].map((a, i) => (
        <mesh
          key={a}
          position={[Math.sin(a) * 0.15, 0.85 + (i % 2) * 0.2, Math.cos(a) * 0.15]}
          rotation={[Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5]}
          castShadow
        >
          <coneGeometry args={[0.16, 0.9, 6]} />
          <meshStandardMaterial color={i % 2 ? '#15803d' : '#16a34a'} />
        </mesh>
      ))}
    </group>
  );
}

function Uap({ posisi }: { posisi: [number, number, number] }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    g.current?.children.forEach((c, i) => {
      const k = (clock.elapsedTime * 0.5 + i / 3) % 1;
      c.position.y = k * 0.5;
      (c as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.5 * (1 - k);
    });
  });
  return (
    <group ref={g} position={posisi}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[(i - 1) * 0.06, 0, 0]}>
          <sphereGeometry args={[0.05, 8, 8]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Pesawat({ malam }: { malam: boolean }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (g.current) g.current.position.x = -26 + ((clock.elapsedTime * 2.2) % 52);
  });
  return (
    <group ref={g} position={[-26, -2.5, -16]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.25, 2, 4, 8]} />
        <meshBasicMaterial color={malam ? '#cbd5e1' : '#ffffff'} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.5, 0.06, 2.2]} />
        <meshBasicMaterial color={malam ? '#94a3b8' : '#e2e8f0'} />
      </mesh>
      <mesh position={[-1.05, 0.35, 0]}>
        <boxGeometry args={[0.35, 0.6, 0.06]} />
        <meshBasicMaterial color={malam ? '#94a3b8' : '#e2e8f0'} />
      </mesh>
      {malam && (
        <mesh position={[1.2, 0, 0]}>
          <sphereGeometry args={[0.08, 6, 6]} />
          <meshBasicMaterial color="#ef4444" />
        </mesh>
      )}
    </group>
  );
}

/** Pemandangan Dubai di balik jendela: langit, gedung, Burj Khalifa, Burj Al Arab. */
function Pemandangan({ malam, senja }: { malam: boolean; senja: boolean }) {
  const langit = malam ? '#14245e' : senja ? '#fb923c' : '#8fd3fb';
  const gedung = malam ? '#1e293b' : senja ? '#7c4a3a' : '#94a3b8';
  const gedung2 = malam ? '#0f172a' : senja ? '#5b3428' : '#64748b';
  const GEDUNG: [number, number, number][] = [
    [-13, 7, -14],
    [-10, 10, -18],
    [-7.5, 8, -15],
    [-4.5, 12, -20],
    [3.5, 9, -16],
    [6, 13, -19],
    [9, 8, -14],
    [12, 11, -17],
  ];
  return (
    <group>
      <mesh position={[0, -7, -24]}>
        <planeGeometry args={[50, 15]} />
        <meshBasicMaterial color={langit} />
      </mesh>
      {malam ? (
        <mesh position={[10, -4.6, -23]}>
          <sphereGeometry args={[1, 20, 20]} />
          <meshBasicMaterial color="#fef9c3" />
        </mesh>
      ) : (
        <mesh position={senja ? [-9, -6.5, -23] : [10, -4.6, -23]}>
          <sphereGeometry args={[1.4, 20, 20]} />
          <meshBasicMaterial color={senja ? '#f97316' : '#fde047'} />
        </mesh>
      )}
      {GEDUNG.map(([x, h, z]) => (
        <group key={x} position={[0, -5, 0]}>
          <mesh position={[x, h / 2 - 8, z]}>
            <boxGeometry args={[2, h, 2]} />
            <meshBasicMaterial color={gedung} />
          </mesh>
          {malam &&
            [0, 1, 2].map((j) => (
              <mesh key={j} position={[x - 0.4 + j * 0.4, h - 9.5 - j * 1.3, z + 1.01]}>
                <planeGeometry args={[0.18, 0.18]} />
                <meshBasicMaterial color="#fde68a" />
              </mesh>
            ))}
        </group>
      ))}
      {/* Burj Khalifa: tumpukan silinder mengecil */}
      <group position={[-0.8, -17, -21]} scale={0.5}>
        {
          [
            [1.4, 7],
            [1.0, 6],
            [0.7, 5],
            [0.45, 4],
            [0.25, 3],
          ].reduce<{ y: number; el: JSX.Element[] }>(
            (acc, [rad, h], i) => {
              acc.el.push(
                <mesh key={i} position={[0, acc.y + h / 2, 0]}>
                  <cylinderGeometry args={[rad * 0.85, rad, h, 6]} />
                  <meshBasicMaterial color={gedung2} />
                </mesh>,
              );
              acc.y += h;
              return acc;
            },
            { y: 0, el: [] },
          ).el
        }
        <mesh position={[0, 27.5, 0]}>
          <coneGeometry args={[0.18, 3, 6]} />
          <meshBasicMaterial color={gedung2} />
        </mesh>
      </group>
      {/* Burj Al Arab: layar */}
      <mesh position={[8, -14, -17]} scale={0.6}>
        <shapeGeometry
          args={[
            (() => {
              const s = new THREE.Shape();
              s.moveTo(0, 0);
              s.lineTo(0, 15);
              s.quadraticCurveTo(3.5, 9, 4.5, 0);
              s.lineTo(0, 0);
              return s;
            })(),
          ]}
        />
        <meshBasicMaterial color={gedung2} side={THREE.DoubleSide} />
      </mesh>
      <Pesawat malam={malam} />
    </group>
  );
}

// ---------------------------------------------------------
// Area santai: bar kopi, sofa, pojok ice breaking
// ---------------------------------------------------------
function BarKopi() {
  const b = BAR_KOPI;
  const x1 = keX(b.x1);
  const x2 = keX(b.x2);
  const z = (keZ(b.y1) + keZ(b.y2)) / 2;
  const p = x2 - x1;
  const l = keZ(b.y2) - keZ(b.y1);
  const cx = (x1 + x2) / 2;
  return (
    <group>
      <RoundedBox args={[p, 1.0, l]} radius={0.05} position={[cx, 0.5, z]} castShadow receiveShadow>
        <meshStandardMaterial color="#7f5539" />
      </RoundedBox>
      <mesh position={[cx, 1.03, z]} castShadow>
        <boxGeometry args={[p + 0.1, 0.06, l + 0.1]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
      {/* list emas di depan bar */}
      <mesh position={[cx, 0.75, z + l / 2 + 0.005]}>
        <planeGeometry args={[p - 0.1, 0.06]} />
        <meshStandardMaterial color="#d4af37" />
      </mesh>
      {/* mesin kopi */}
      <mesh position={[x2 - 0.5, 1.4, z]} castShadow>
        <boxGeometry args={[0.55, 0.7, 0.5]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      <mesh position={[x2 - 0.5, 1.55, z - 0.26]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshBasicMaterial color="#22c55e" />
      </mesh>
      {/* cangkir, toples kurma, teko */}
      {[-0.9, -0.6, -0.3].map((dx, i) => (
        <mesh key={dx} position={[cx + dx, 1.13, z + (i % 2 ? 0.15 : -0.1)]} castShadow>
          <cylinderGeometry args={[0.07, 0.06, 0.14, 12]} />
          <meshStandardMaterial color={i === 1 ? '#d4af37' : '#ffffff'} />
        </mesh>
      ))}
      <mesh position={[cx + 0.15, 1.2, z]} castShadow>
        <cylinderGeometry args={[0.16, 0.16, 0.28, 14]} />
        <meshStandardMaterial color="#bfdbfe" transparent opacity={0.7} />
      </mesh>
      <mesh position={[cx + 0.15, 1.12, z]}>
        <sphereGeometry args={[0.12, 10, 10]} />
        <meshStandardMaterial color="#7c2d12" />
      </mesh>
      <Uap posisi={[x2 - 0.5, 1.8, z]} />
    </group>
  );
}

function SofaSantai() {
  const s = SOFA;
  const z = (keZ(s.y1) + keZ(s.y2)) / 2;
  const panjang = keZ(s.y2) - keZ(s.y1);
  return (
    <group>
      {/* menghadap +X (ke pojok ice breaking), sandaran di sisi dinding */}
      <group position={[keX(s.x2) - 0.35, 0, z]} rotation={[0, Math.PI / 2, 0]}>
        <RoundedBox args={[panjang, 0.42, 1.0]} radius={0.1} position={[0, 0.27, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#1e3a8a" />
        </RoundedBox>
        <RoundedBox args={[panjang, 0.85, 0.28]} radius={0.1} position={[0, 0.65, -0.48]} castShadow>
          <meshStandardMaterial color="#13235b" />
        </RoundedBox>
        {[-1, 1].map((sx) => (
          <RoundedBox key={sx} args={[0.25, 0.6, 1.0]} radius={0.08} position={[(sx * panjang) / 2, 0.45, 0]} castShadow>
            <meshStandardMaterial color="#13235b" />
          </RoundedBox>
        ))}
        <RoundedBox args={[0.5, 0.38, 0.14]} radius={0.06} position={[-0.6, 0.66, -0.3]} rotation={[-0.25, 0, 0]}>
          <meshStandardMaterial color="#d4af37" />
        </RoundedBox>
      </group>
    </group>
  );
}

const WARNA_BEAN_BAG = ['#f59e0b', '#ef4444', '#14b8a6', '#8b5cf6', '#ec4899'];

function PojokIceBreaking() {
  const cx = keX(ICE.x);
  const cz = keZ(ICE.y);
  const dadu = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (dadu.current) dadu.current.rotation.y = clock.elapsedTime * 0.6;
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.008, cz]} receiveShadow>
        <circleGeometry args={[1.75, 48]} />
        <meshStandardMaterial color="#fde68a" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.01, cz]}>
        <ringGeometry args={[1.55, 1.68, 48]} />
        <meshStandardMaterial color="#d4af37" />
      </mesh>
      {/* meja kecil + kartu + dadu */}
      <mesh position={[cx, 0.18, cz]} castShadow receiveShadow>
        <cylinderGeometry args={[0.45, 0.45, 0.36, 24]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {[
        ['#ef4444', -0.15, 0.05, 0.3],
        ['#3b82f6', 0.1, -0.12, -0.4],
        ['#22c55e', 0.12, 0.15, 0.9],
      ].map(([warna, dx, dz, r]) => (
        <mesh key={warna as string} position={[cx + (dx as number), 0.37, cz + (dz as number)]} rotation={[0, r as number, 0]}>
          <boxGeometry args={[0.16, 0.01, 0.24]} />
          <meshStandardMaterial color={warna as string} />
        </mesh>
      ))}
      <mesh ref={dadu} position={[cx - 0.18, 0.43, cz - 0.15]} castShadow>
        <boxGeometry args={[0.1, 0.1, 0.1]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      {/* bean bag */}
      {Array.from({ length: 5 }, (_, i) => {
        const k = SIMPUL_DENAH[`i${i}`];
        return (
          <mesh key={i} position={[keX(k.x), 0.2, keZ(k.y)]} scale={[1, 0.55, 1]} castShadow receiveShadow>
            <sphereGeometry args={[0.42, 18, 14]} />
            <meshStandardMaterial color={WARNA_BEAN_BAG[i]} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}

function Ruangan({ jam }: { jam: Date }) {
  const { wib, malam, senja } = suasana(jam);
  const papanNama = useTeksturKanvas(512, 192, (c) => {
    c.fillStyle = '#13235b';
    c.beginPath();
    c.roundRect(0, 0, 512, 192, 28);
    c.fill();
    c.fillStyle = '#d4af37';
    c.font = 'bold 64px "Playfair Display", Georgia, serif';
    c.textAlign = 'center';
    c.fillText('★ STARJASTIP', 256, 100);
    c.fillStyle = '#e2e8f0';
    c.font = '600 30px Inter, sans-serif';
    c.fillText('K A N T O R   A I', 256, 152);
  });
  const papanRencana = useTeksturKanvas(512, 340, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 512, 340);
    c.strokeStyle = '#cbd5e1';
    c.lineWidth = 14;
    c.strokeRect(0, 0, 512, 340);
    c.fillStyle = '#13235b';
    c.font = 'bold 34px Inter, sans-serif';
    c.fillText('Rencana Minggu Ini', 34, 62);
    c.strokeStyle = '#94a3b8';
    c.lineWidth = 10;
    c.lineCap = 'round';
    [
      [110, 230],
      [160, 300],
      [210, 190],
    ].forEach(([y, w]) => {
      c.beginPath();
      c.moveTo(40, y);
      c.lineTo(40 + w, y);
      c.stroke();
    });
    c.strokeStyle = '#16a34a';
    c.beginPath();
    c.moveTo(300, 100);
    c.lineTo(315, 116);
    c.lineTo(342, 86);
    c.stroke();
    c.fillStyle = '#fde68a';
    c.fillRect(380, 210, 92, 88);
    c.fillStyle = '#bae6fd';
    c.fillRect(290, 240, 80, 76);
  });

  const dinding = '#f5efe2';
  const sudutJam = -((wib % 12) / 12) * Math.PI * 2;
  const sudutMenit = -(jam.getUTCMinutes() / 60) * Math.PI * 2;

  return (
    <group>
      {/* lantai & karpet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 6.5]} receiveShadow>
        <planeGeometry args={[22, 13]} />
        <meshStandardMaterial color="#e6d5b8" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.4, 0.006, 5.5]} scale={[1.6, 1, 1]} receiveShadow>
        <circleGeometry args={[3, 48]} />
        <meshStandardMaterial color="#1e3a8a" transparent opacity={0.1} />
      </mesh>

      {/* dinding belakang dengan lubang jendela (X -6.6..6, Y 1.2..3.8) */}
      {(
        [
          [-8.8, 3, 4.4, 6],
          [8.5, 3, 5, 6],
          [-0.3, 0.6, 12.6, 1.2],
          [-0.3, 4.9, 12.6, 2.2],
        ] as const
      ).map(([x, y, w, h]) => (
        <mesh key={`${x}${y}`} position={[x, y, -0.1]} receiveShadow>
          <boxGeometry args={[w, h, 0.2]} />
          <meshStandardMaterial color={dinding} />
        </mesh>
      ))}
      <mesh position={[-0.3, 0.06, 0.02]}>
        <boxGeometry args={[22, 0.12, 0.05]} />
        <meshStandardMaterial color="#d6c7a8" />
      </mesh>
      {/* bingkai jendela */}
      {[-6.6, -2.4, 1.8, 6].map((x) => (
        <mesh key={x} position={[x, 2.5, 0]}>
          <boxGeometry args={[0.14, 2.6, 0.14]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {[1.2, 3.8].map((y) => (
        <mesh key={y} position={[-0.3, y, 0.02]}>
          <boxGeometry args={[12.75, 0.14, 0.2]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
      {/* dinding samping */}
      {[-11, 11].map((x) => (
        <mesh key={x} position={[x, 3, 6.5]} receiveShadow>
          <boxGeometry args={[0.2, 6, 13]} />
          <meshStandardMaterial color="#efe6d4" />
        </mesh>
      ))}

      <Pemandangan malam={malam} senja={senja} />

      {/* papan nama & jam dinding (di ruang manajer) */}
      <mesh position={[-8.9, 3.3, 0.02]}>
        <planeGeometry args={[2.4, 0.9]} />
        <meshBasicMaterial map={papanNama} toneMapped={false} />
      </mesh>
      <group position={[-8.9, 1.95, 0.03]}>
        <mesh>
          <circleGeometry args={[0.42, 32]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, -0.005]}>
          <circleGeometry args={[0.48, 32]} />
          <meshStandardMaterial color="#13235b" />
        </mesh>
        <group rotation={[0, 0, sudutJam]}>
          <mesh position={[0, 0.12, 0.01]}>
            <planeGeometry args={[0.05, 0.24]} />
            <meshBasicMaterial color="#13235b" />
          </mesh>
        </group>
        <group rotation={[0, 0, sudutMenit]}>
          <mesh position={[0, 0.17, 0.012]}>
            <planeGeometry args={[0.035, 0.34]} />
            <meshBasicMaterial color="#d4af37" />
          </mesh>
        </group>
      </group>

      {/* papan rencana (di ruang meeting) */}
      <mesh position={[8.2, 2.7, 0.02]}>
        <planeGeometry args={[2.8, 1.86]} />
        <meshStandardMaterial map={papanRencana} />
      </mesh>

      <RuangKaca r={RUANG_MANAJER} sisi="kanan" label="Ruang Manajer" />
      <RuangKaca r={RUANG_MEETING} sisi="kiri" label="Ruang Meeting" />

      {/* ===== Area santai (depan) ===== */}
      <BarKopi />
      <SofaSantai />
      <PojokIceBreaking />

      <Tanaman posisi={[-10.3, 0, 12.4]} />
      <Tanaman posisi={[10.3, 0, 12.4]} />
      <Tanaman posisi={[-10.3, 0, 0.8]} />
      <Tanaman posisi={[10.3, 0, 0.8]} />

      {/* cahaya */}
      <hemisphereLight args={[malam ? '#93a4d6' : '#ffffff', '#c8b089', malam ? 0.7 : 0.85]} />
      <directionalLight
        position={[6, 12, 10]}
        intensity={malam ? 0.45 : 1.25}
        color={senja ? '#ffd8a8' : '#ffffff'}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-13}
        shadow-camera-right={13}
        shadow-camera-top={16}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0008}
      />
      {malam &&
        [
          [-5, 5.5],
          [3, 5.5],
          [0, 10.5],
        ].map(([x, z]) => <pointLight key={`${x}${z}`} position={[x, 4.2, z]} intensity={9} distance={14} color="#ffe4b5" />)}
    </group>
  );
}

export default function Kantor3D({ aktif, onPilih, rapat }: { aktif: string | null; onPilih: (nama: string) => void; rapat: SinyalRapat }) {
  const { pos, gelembung, jam } = useKantorHidup(aktif, SKALA_Y, rapat);
  useEffect(() => () => void (document.body.style.cursor = ''), []);
  const ikon = useMemo(() => Object.fromEntries(KARYAWAN_AI.map((k) => [k.nama, k.ikon])), []);

  return (
    <div className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-navy/10 bg-[#f5efe2] shadow-sm sm:h-[460px] lg:h-[540px]">
      <style>{`.k3-gelembung{animation:k3-muncul .25s ease-out}@keyframes k3-muncul{from{opacity:0;transform:translateY(4px) scale(.9)}to{opacity:1;transform:none}}`}</style>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [0, 8.4, 19.6], fov: 44, near: 0.5, far: 120 }}
        gl={{ antialias: true, powerPreference: 'low-power' }}
      >
        <Ruangan jam={jam} />
        <MejaManajer ikon={ikon.Bima} sibuk={aktif === 'Bima'} />
        <MejaSharing ikon={ikon} aktif={aktif} />
        <MejaMeeting />
        {KARYAWAN_AI.map((k) => (
          <Karakter
            key={`o-${k.nama}`}
            nama={k.nama}
            p={pos[k.nama]}
            sibuk={aktif === k.nama}
            teks={gelembung[k.nama] ?? null}
            onPilih={() => onPilih(k.nama)}
          />
        ))}
        <OrbitControls
          target={[0, 0.8, 5.9]}
          enablePan={false}
          minDistance={6}
          maxDistance={24}
          minPolarAngle={0.35}
          maxPolarAngle={1.3}
          minAzimuthAngle={-1.1}
          maxAzimuthAngle={1.1}
          enableDamping
        />
      </Canvas>
      <p className="pointer-events-none absolute bottom-2 left-3 rounded bg-white/70 px-2 py-0.5 text-[11px] text-gray-600">
        🖱️ Geser untuk memutar · scroll / cubit untuk zoom · klik karyawan
      </p>
    </div>
  );
}
