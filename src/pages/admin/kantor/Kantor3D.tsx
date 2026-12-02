import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { KARYAWAN_AI } from '../../../config/kantorAi';
import { kursi, MEJA, RUPA, suasana, useKantorHidup, type Posisi } from './otakKantor';

// =========================================================
// Ruang kantor 3D (Three.js lewat React Three Fiber).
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
  const arah = useRef(0);
  const rapat = useRef(p.mode === 'duduk' ? 1 : 0); // 1 = kursi digeser mendekat ke meja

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

    // Arah hadap
    let tujuanArah = arah.current;
    if (berjalan) tujuanArah = Math.atan2(geser.x, geser.z);
    else if (p.mode === 'duduk')
      tujuanArah = 0; // menghadap kamera (ke depan meja)
    else if (p.mode === 'singgah') tujuanArah = Math.PI; // melihat ke depan tujuan
    let selisih = tujuanArah - arah.current;
    selisih = Math.atan2(Math.sin(selisih), Math.cos(selisih));
    arah.current += selisih * Math.min(1, delta * 8);

    const duduk = p.mode === 'duduk';
    rapat.current += ((duduk ? 1 : 0) - rapat.current) * Math.min(1, delta * 5);
    if (akar.current) {
      akar.current.position.set(sekarang.current.x, -0.24 * rapat.current, sekarang.current.z + MAJU * rapat.current);
      akar.current.rotation.y = arah.current;
    }
    const ayun = berjalan ? Math.sin(t * 11) : 0;
    if (kakiK.current && kakiN.current) {
      kakiK.current.rotation.x = duduk ? -Math.PI / 2 : ayun * 0.6;
      kakiN.current.rotation.x = duduk ? -Math.PI / 2 : -ayun * 0.6;
    }
    if (lenganK.current && lenganN.current) {
      if (duduk) {
        const cepat = sibuk ? 26 : 9;
        lenganK.current.rotation.x = -1.25 + Math.sin(t * cepat) * 0.12;
        lenganN.current.rotation.x = -1.25 + Math.sin(t * cepat + 1.7) * 0.12;
      } else {
        lenganK.current.rotation.x = -ayun * 0.5;
        lenganN.current.rotation.x = ayun * 0.5;
      }
    }
    if (tubuh.current) tubuh.current.position.y = berjalan ? Math.abs(Math.sin(t * 11)) * 0.05 : Math.sin(t * 1.8 + nama.length) * 0.012;
    if (mata.current) mata.current.scale.y = t % 4.3 < 0.12 ? 0.1 : 1;
  });

  const kain = (warna: string) => <meshStandardMaterial color={warna} roughness={0.8} />;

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

      {(teks || sibuk) && (
        <Html position={[0, 2.15, 0]} center zIndexRange={[30, 10]} style={{ pointerEvents: 'none' }}>
          <span
            className={`k3-gelembung block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium shadow ${
              sibuk ? 'bg-emas text-navy' : 'bg-white text-gray-700'
            }`}
          >
            {sibuk ? '⏳ Sedang bekerja...' : teks}
          </span>
        </Html>
      )}
    </group>
  );
}

// ---------------------------------------------------------
// Perabot
// ---------------------------------------------------------
function Meja({ i, nama, ikon, sibuk, onPilih }: { i: number; nama: string; ikon: string; sibuk: boolean; onPilih: () => void }) {
  const layar = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (layar.current) layar.current.emissiveIntensity = sibuk ? 1.1 + Math.sin(clock.elapsedTime * 8) * 0.35 : 0.35;
  });
  const x = keX(MEJA[i].x);
  const z = keZ(MEJA[i].y);
  const kx = keX(kursi(i).x) - x;
  const kz = keZ(kursi(i).y) - z;
  const ikonTekstur = useTeksturKanvas(128, 80, (c) => {
    c.fillStyle = '#0f172a';
    c.fillRect(0, 0, 128, 80);
    c.font = '44px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(ikon, 64, 44);
  });

  return (
    <group position={[x, 0, z]} onClick={klikAman(onPilih)} {...kursorTangan}>
      {/* meja */}
      <RoundedBox args={[2.3, 0.08, 1.3]} radius={0.03} position={[0, 0.76, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#b08968" roughness={0.6} />
      </RoundedBox>
      <mesh position={[0, 0.38, 0.6]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.72, 0.06]} />
        <meshStandardMaterial color="#9c6644" />
      </mesh>
      {[-1.05, 1.05].map((sx) => (
        <mesh key={sx} position={[sx, 0.38, 0]} castShadow>
          <boxGeometry args={[0.06, 0.72, 1.2]} />
          <meshStandardMaterial color="#9c6644" />
        </mesh>
      ))}
      {/* monitor (dibuat menghadap penonton agar layar yang menyala terlihat) */}
      <group position={[-0.5, 0.8, -0.1]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[0.08, 0.24, 0.08]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.8, 0.5, 0.05]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, 0.46, 0.028]}>
          <planeGeometry args={[0.72, 0.42]} />
          <meshStandardMaterial ref={layar} map={ikonTekstur} emissive={sibuk ? '#7dd3fc' : '#94a3b8'} emissiveMap={ikonTekstur} />
        </mesh>
      </group>
      {/* keyboard & cangkir */}
      <mesh position={[kx, 0.81, -0.45]}>
        <boxGeometry args={[0.55, 0.025, 0.18]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[0.95, 0.86, 0.3]} castShadow>
        <cylinderGeometry args={[0.06, 0.05, 0.13, 12]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* kursi */}
      <group position={[kx, 0, kz + MAJU]}>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.5, 0.07, 0.5]} />
          <meshStandardMaterial color="#13235b" />
        </mesh>
        <mesh position={[0, 0.82, -0.24]} castShadow>
          <boxGeometry args={[0.5, 0.62, 0.07]} />
          <meshStandardMaterial color="#13235b" />
        </mesh>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.44, 8]} />
          <meshStandardMaterial color="#64748b" />
        </mesh>
      </group>
      {/* papan nama */}
      <Html position={[0, 0.5, 0.66]} center zIndexRange={[9, 0]} style={{ pointerEvents: 'none' }}>
        <span
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${sibuk ? 'bg-emas text-navy' : 'bg-navy/85 text-white'}`}
        >
          {nama}
        </span>
      </Html>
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

function Uap() {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    g.current?.children.forEach((c, i) => {
      const k = (clock.elapsedTime * 0.5 + i / 3) % 1;
      c.position.y = k * 0.5;
      (c as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.5 * (1 - k);
    });
  });
  return (
    <group ref={g} position={[8.3, 2.05, 2.3]}>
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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8]} receiveShadow>
        <planeGeometry args={[22, 16]} />
        <meshStandardMaterial color="#e6d5b8" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.5, 0.005, 9]} receiveShadow>
        <circleGeometry args={[7, 48]} />
        <meshStandardMaterial color="#1e3a8a" transparent opacity={0.08} />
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
        <mesh key={x} position={[x, 3, 8]} receiveShadow>
          <boxGeometry args={[0.2, 6, 16]} />
          <meshStandardMaterial color="#efe6d4" />
        </mesh>
      ))}

      <Pemandangan malam={malam} senja={senja} />

      {/* papan nama & jam dinding */}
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

      {/* papan rencana */}
      <mesh position={[8.2, 2.7, 0.02]}>
        <planeGeometry args={[2.8, 1.86]} />
        <meshStandardMaterial map={papanRencana} />
      </mesh>

      {/* pantry: meja & mesin kopi */}
      <group position={[8.5, 0, 2.5]}>
        <RoundedBox args={[2.6, 1.0, 1.2]} radius={0.05} position={[0, 0.5, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#cbd5e1" />
        </RoundedBox>
        <mesh position={[0, 1.03, 0]}>
          <boxGeometry args={[2.7, 0.06, 1.3]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
        <mesh position={[-0.2, 1.4, -0.1]} castShadow>
          <boxGeometry args={[0.6, 0.7, 0.5]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[-0.2, 1.55, 0.16]}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
        <mesh position={[-0.2, 1.13, 0.2]}>
          <cylinderGeometry args={[0.07, 0.06, 0.14, 12]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0.8, 1.3, 0]}>
          <cylinderGeometry args={[0.18, 0.18, 0.5, 14]} />
          <meshStandardMaterial color="#bfdbfe" transparent opacity={0.85} />
        </mesh>
      </group>
      <Uap />

      {/* sofa */}
      <group position={[8.4, 0, 12.7]}>
        <RoundedBox args={[3, 0.45, 1.1]} radius={0.12} position={[0, 0.35, 0]} castShadow receiveShadow>
          <meshStandardMaterial color="#1e3a8a" />
        </RoundedBox>
        <RoundedBox args={[3, 0.8, 0.3]} radius={0.12} position={[0, 0.75, 0.45]} castShadow>
          <meshStandardMaterial color="#13235b" />
        </RoundedBox>
        <RoundedBox args={[0.6, 0.4, 0.15]} radius={0.06} position={[-0.8, 0.75, 0.25]} rotation={[-0.2, 0, 0]}>
          <meshStandardMaterial color="#d4af37" />
        </RoundedBox>
      </group>

      <Tanaman posisi={[-10.3, 0, 14.5]} />
      <Tanaman posisi={[10.4, 0, 6]} />
      <Tanaman posisi={[-10.3, 0, 0.8]} />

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
        shadow-camera-top={13}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0008}
      />
      {malam && [-5, 3].map((x) => <pointLight key={x} position={[x, 4.2, 8]} intensity={9} distance={14} color="#ffe4b5" />)}
    </group>
  );
}

export default function Kantor3D({ aktif, onPilih }: { aktif: string | null; onPilih: (nama: string) => void }) {
  const { pos, gelembung, jam } = useKantorHidup(aktif, SKALA_Y);
  useEffect(() => () => void (document.body.style.cursor = ''), []);

  return (
    <div className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-navy/10 bg-[#f5efe2] shadow-sm sm:h-[460px] lg:h-[520px]">
      <style>{`.k3-gelembung{animation:k3-muncul .25s ease-out}@keyframes k3-muncul{from{opacity:0;transform:translateY(4px) scale(.9)}to{opacity:1;transform:none}}`}</style>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [0, 8.2, 23.5], fov: 42, near: 0.5, far: 120 }}
        gl={{ antialias: true, powerPreference: 'low-power' }}
      >
        <Ruangan jam={jam} />
        {KARYAWAN_AI.map((k, i) => (
          <Meja key={`m-${k.nama}`} i={i} nama={k.nama} ikon={k.ikon} sibuk={aktif === k.nama} onPilih={() => onPilih(k.nama)} />
        ))}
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
          target={[0, 0.9, 7]}
          enablePan={false}
          minDistance={9}
          maxDistance={30}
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
