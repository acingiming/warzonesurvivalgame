'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls, Sky } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Heart, Shield, Skull, Trophy, Volume2, VolumeX, Zap,
  ShoppingCart, CircleDollarSign, Crosshair,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

/* ═══════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════ */
const CITY_SIZE = 200;
const BLOCK_SIZE = 20;
const ROAD_WIDTH = 6;
const PLAYER_HEIGHT = 1.7;
const PLAYER_SPEED = 8;
const SPRINT_SPEED = 12;
const ENEMY_SHOOT_INTERVAL = 2.5;

/* ═══════════════════════════════════════════
   WEAPON DEFINITIONS
   ═══════════════════════════════════════════ */
interface WeaponDef {
  name: string; damage: number; fireRate: number; magSize: number;
  reserveAmmo: number; reloadTime: number; range: number; spread: number;
  price: number; color: string; recoilAmount: number; pellets: number;
}
const WEAPONS: Record<string, WeaponDef> = {
  pistol: { name: 'Pistol', damage: 22, fireRate: 220, magSize: 12, reserveAmmo: 72, reloadTime: 1200, range: 100, spread: 0.01, price: 0, color: '#888', recoilAmount: 0.08, pellets: 1 },
  rifle: { name: 'Assault Rifle', damage: 18, fireRate: 100, magSize: 30, reserveAmmo: 150, reloadTime: 2000, range: 120, spread: 0.02, price: 200, color: '#4a7c59', recoilAmount: 0.05, pellets: 1 },
  shotgun: { name: 'Shotgun', damage: 14, fireRate: 800, magSize: 8, reserveAmmo: 40, reloadTime: 2500, range: 40, spread: 0.08, price: 350, color: '#8b6914', recoilAmount: 0.2, pellets: 6 },
  sniper: { name: 'Sniper Rifle', damage: 85, fireRate: 1200, magSize: 5, reserveAmmo: 25, reloadTime: 3000, range: 200, spread: 0.002, price: 500, color: '#2c3e50', recoilAmount: 0.15, pellets: 1 },
};
const WEAPON_KEYS = ['pistol', 'rifle', 'shotgun', 'sniper'] as const;

/* ═══════════════════════════════════════════
   UPGRADES
   ═══════════════════════════════════════════ */
const UPGRADES = [
  { name: 'Armor Plating', description: '+20 Max HP per level', price: 150, maxLevel: 5, icon: '🛡️' },
  { name: 'Quick Steps', description: '+15% Speed per level', price: 120, maxLevel: 4, icon: '👟' },
  { name: 'Scavenger', description: '+30% Money per level', price: 200, maxLevel: 4, icon: '💰' },
  { name: 'Regeneration', description: '+1 HP/sec per level', price: 250, maxLevel: 3, icon: '❤️‍🩹' },
];

/* ═══════════════════════════════════════════
   REALISTIC SOUND ENGINE v3 - MULTI-LAYER SYNTHESIS
   ═══════════════════════════════════════════ */
let audioCtx: AudioContext | null = null;
function getAudio() {
  if (!audioCtx) audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

/* Core: shaped noise burst with attack/decay envelope */
function shapedNoise(dur: number, vol: number, attackMs: number, decayMs: number, filterFreq: number, filterQ: number, filterType: BiquadFilterType = 'lowpass') {
  try {
    const c = getAudio();
    const sampleCount = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = (Math.random() * 2 - 1);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = filterType; filter.frequency.value = filterFreq; filter.Q.value = filterQ;
    const g = c.createGain();
    const attackTime = attackMs / 1000;
    const decayStart = attackTime;
    g.gain.setValueAtTime(0.001, c.currentTime);
    g.gain.linearRampToValueAtTime(vol, c.currentTime + attackTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(filter); filter.connect(g); g.connect(c.destination);
    src.start(); src.stop(c.currentTime + dur);
  } catch { /* */ }
}

/* Sub-bass impact thump */
function impactThump(vol: number) {
  try {
    const c = getAudio();
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(80, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(20, c.currentTime + 0.15);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.15);
  } catch { /* */ }
}

/* Metallic ring / click layer */
function metallicClick(vol: number, freq: number) {
  try {
    const c = getAudio();
    const o = c.createOscillator();
    const g = c.createGain();
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 15;
    o.type = 'square';
    o.frequency.setValueAtTime(freq, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(freq * 0.3, c.currentTime + 0.04);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.04);
    o.connect(filter); filter.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.04);
  } catch { /* */ }
}

/* Echo / reverb tail */
function echoTail(dur: number, vol: number, filterFreq: number) {
  try {
    const c = getAudio();
    const sampleCount = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(2, sampleCount, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < sampleCount; i++) {
        const t = i / c.sampleRate;
        const envelope = Math.exp(-t * 6);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = filterFreq; filter.Q.value = 1;
    const g = c.createGain();
    g.gain.value = vol;
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(filter); filter.connect(g); g.connect(c.destination);
    src.start(); src.stop(c.currentTime + dur);
  } catch { /* */ }
}

/* Mechanical action sound (slide/bolt) */
function mechanicalAction(vol: number) {
  try {
    const c = getAudio();
    const sampleCount = Math.floor(c.sampleRate * 0.08);
    const buffer = c.createBuffer(1, sampleCount, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / c.sampleRate;
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 40) * 0.5;
      data[i] += Math.sin(t * 3000) * Math.exp(-t * 50) * 0.3;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2000;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(hp); hp.connect(g); g.connect(c.destination);
    src.start();
  } catch { /* */ }
}

/* UPGRADE V3: Ultra-realistic weapon sounds with multi-layer synthesis */
const sfxShoot = (weapon: string) => {
  if (weapon === 'pistol') {
    /* Pistol: sharp crack + mid-body + metallic ring + echo */
    shapedNoise(0.12, 0.6, 1, 50, 3000, 2);          // Sharp crack
    shapedNoise(0.08, 0.4, 2, 30, 1200, 1);           // Mid body
    impactThump(0.35);                                  // Sub thump
    metallicClick(0.15, 2500);                          // Metallic ring
    echoTail(0.3, 0.12, 1500);                          // Short echo
    setTimeout(() => mechanicalAction(0.08), 80);        // Slide rack
  } else if (weapon === 'rifle') {
    /* Rifle: tight burst + body + metal + room echo */
    shapedNoise(0.06, 0.55, 1, 20, 4000, 3);           // Tight crack
    shapedNoise(0.05, 0.35, 1, 15, 1800, 1);           // Body
    impactThump(0.3);                                   // Thump
    metallicClick(0.12, 3200);                           // Metal ping
    echoTail(0.15, 0.08, 2000);                          // Quick echo
  } else if (weapon === 'shotgun') {
    /* Shotgun: massive boom + wide body + pump action */
    shapedNoise(0.25, 0.7, 1, 100, 2000, 1.5);         // Wide boom
    shapedNoise(0.15, 0.5, 2, 60, 800, 0.8);           // Deep body
    impactThump(0.55);                                   // Heavy thump
    metallicClick(0.1, 1800);                            // Metal ring
    echoTail(0.6, 0.2, 1000);                            // Long echo
    setTimeout(() => {                                   // Pump action
      mechanicalAction(0.2);
      shapedNoise(0.04, 0.1, 1, 10, 5000, 5);          // Pump click
    }, 350);
  } else if (weapon === 'sniper') {
    /* Sniper: powerful crack + long echo + bolt action */
    shapedNoise(0.15, 0.65, 1, 50, 5000, 3);           // Sharp crack
    shapedNoise(0.2, 0.45, 2, 80, 1500, 1);            // Body
    impactThump(0.5);                                    // Heavy thump
    metallicClick(0.18, 4000);                           // High metal ping
    echoTail(1.0, 0.25, 1200);                           // Long reverb
    setTimeout(() => {                                   // Bolt action
      mechanicalAction(0.25);
      setTimeout(() => mechanicalAction(0.15), 120);     // Double click
    }, 500);
  }
};

const sfxHit = () => {
  shapedNoise(0.08, 0.3, 1, 20, 2500, 3);
  metallicClick(0.1, 3500);
};
const sfxKill = () => {
  impactThump(0.3);
  shapedNoise(0.15, 0.4, 1, 50, 2000, 2);
  echoTail(0.4, 0.15, 1500);
};
const sfxPowerUp = () => {
  try {
    const c = getAudio();
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(600, c.currentTime);
    o.frequency.linearRampToValueAtTime(1400, c.currentTime + 0.15);
    g.gain.setValueAtTime(0.25, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.2);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.2);
  } catch { /* */ }
};
const sfxWave = () => {
  try {
    const c = getAudio();
    [500, 700, 1000].forEach((f, i) => {
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, c.currentTime + i * 0.1);
      g.gain.linearRampToValueAtTime(0.25, c.currentTime + i * 0.1 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + i * 0.1 + 0.15);
      o.connect(g); g.connect(c.destination);
      o.start(c.currentTime + i * 0.1); o.stop(c.currentTime + i * 0.1 + 0.15);
    });
  } catch { /* */ }
};
const sfxDamage = () => {
  impactThump(0.3);
  shapedNoise(0.1, 0.3, 2, 30, 1500, 2);
};
const sfxReload = () => {
  // Magazine eject
  shapedNoise(0.06, 0.25, 1, 10, 3500, 5);
  mechanicalAction(0.25);
  metallicClick(0.12, 1800);
  setTimeout(() => {
    // Magazine insert
    shapedNoise(0.04, 0.15, 1, 8, 4000, 6);
    metallicClick(0.1, 2200);
  }, 150);
  setTimeout(() => {
    // Charging handle / slide release
    mechanicalAction(0.3);
    shapedNoise(0.03, 0.12, 1, 5, 5000, 8);
    metallicClick(0.15, 3000);
    // Confirmation click
    try {
      const c = getAudio();
      const o = c.createOscillator(); const g = c.createGain();
      o.type = 'sine'; o.frequency.value = 600;
      g.gain.setValueAtTime(0.08, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.03);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + 0.03);
    } catch { /* */ }
  }, 350);
};
const sfxBuy = () => {
  try {
    const c = getAudio();
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1000, c.currentTime);
    o.frequency.linearRampToValueAtTime(1800, c.currentTime + 0.12);
    g.gain.setValueAtTime(0.2, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.15);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + 0.15);
  } catch { /* */ }
};
const sfxEmpty = () => { metallicClick(0.15, 2000); };
const sfxEnemyShoot = () => {
  shapedNoise(0.05, 0.25, 1, 15, 2500, 2);
  shapedNoise(0.03, 0.15, 1, 10, 1000, 1);
  impactThump(0.12);
  metallicClick(0.05, 3000);
};

/* ═══════════════════════════════════════════
   BRIGHTER CITY GENERATOR
   ═══════════════════════════════════════════ */
interface BuildingData {
  x: number; z: number; w: number; d: number; h: number; color: string;
  windowColor: string; hasAC: boolean;
}
function generateCity(): BuildingData[] {
  const buildings: BuildingData[] = [];
  const halfCity = CITY_SIZE / 2;
  const step = BLOCK_SIZE + ROAD_WIDTH;
  const colors = [
    '#7a8a9a', '#8a9aaa', '#6a7a8a', '#5a8aaa', '#4a7a9a',
    '#8a7a6a', '#9a8a7a', '#6a8a7a', '#5a7a6a', '#7a6a5a',
    '#9a9a8a', '#8a8a7a', '#aaa89a', '#8898a8', '#7a9a8a',
  ];
  for (let x = -halfCity; x < halfCity; x += step) {
    for (let z = -halfCity; z < halfCity; z += step) {
      if (Math.random() < 0.12) continue;
      const distFromCenter = Math.sqrt(x * x + z * z);
      if (distFromCenter < 25 && Math.random() < 0.4) continue;
      const bldgW = BLOCK_SIZE * (0.5 + Math.random() * 0.4);
      const bldgD = BLOCK_SIZE * (0.5 + Math.random() * 0.4);
      const maxH = distFromCenter < 40 ? 12 : distFromCenter < 80 ? 25 : 40;
      const bldgH = 5 + Math.random() * maxH;
      buildings.push({
        x: x + BLOCK_SIZE / 2, z: z + BLOCK_SIZE / 2,
        w: bldgW, d: bldgD, h: bldgH,
        color: colors[Math.floor(Math.random() * colors.length)],
        windowColor: Math.random() > 0.3 ? '#ffe4a0' : '#87ceeb',
        hasAC: Math.random() > 0.6,
      });
    }
  }
  return buildings;
}

/* ═══════════════════════════════════════════
   3D BUILDING - BRIGHTER WITH DETAILS
   ═══════════════════════════════════════════ */
function Building({ data }: { data: BuildingData }) {
  const windows = useMemo(() => {
    const win: { pos: [number, number, number]; lit: boolean }[] = [];
    const rows = Math.min(Math.floor(data.h / 3), 10);
    const cols = Math.min(Math.floor(data.w / 3), 5);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const lit = Math.random() > 0.3;
        win.push({ pos: [-data.w / 2 + 1.5 + col * 3, -data.h / 2 + 2 + row * 3, data.d / 2 + 0.02], lit });
        win.push({ pos: [-data.w / 2 + 1.5 + col * 3, -data.h / 2 + 2 + row * 3, -(data.d / 2 + 0.02)], lit });
      }
    return win;
  }, [data]);

  return (
    <group>
      {/* Main building */}
      <mesh position={[data.x, data.h / 2, data.z]} castShadow receiveShadow>
        <boxGeometry args={[data.w, data.h, data.d]} />
        <meshStandardMaterial color={data.color} roughness={0.6} metalness={0.2} />
      </mesh>
      {/* Roof edge */}
      <mesh position={[data.x, data.h + 0.1, data.z]}>
        <boxGeometry args={[data.w + 0.4, 0.2, data.d + 0.4]} />
        <meshStandardMaterial color="#555555" roughness={0.5} metalness={0.3} />
      </mesh>
      {/* AC unit */}
      {data.hasAC && (
        <mesh position={[data.x + data.w * 0.2, data.h + 0.3, data.z]}>
          <boxGeometry args={[1.5, 0.6, 1]} />
          <meshStandardMaterial color="#888888" metalness={0.5} roughness={0.4} />
        </mesh>
      )}
      {/* Windows - front & back - UPGRADE: emissiveIntensity 0.8 */}
      {windows.map((w, i) => (
        <mesh key={i} position={[data.x + w.pos[0], data.h / 2 + w.pos[1], data.z + w.pos[2]]}>
          <planeGeometry args={[1.2, 1.8]} />
          <meshStandardMaterial
            color={w.lit ? data.windowColor : '#4a6080'}
            emissive={w.lit ? '#ffe4a0' : '#1a2a3a'}
            emissiveIntensity={w.lit ? 0.8 : 0.05}
          />
        </mesh>
      ))}
    </group>
  );
}

/* ═══════════════════════════════════════════
   ENEMY DATA & MODEL - UPGRADED GLOW + HIT FLASH
   ═══════════════════════════════════════════ */
interface EnemyData {
  id: number; position: THREE.Vector3; hp: number; maxHp: number;
  type: 'soldier' | 'heavy' | 'scout'; speed: number; color: string;
  points: number; money: number; shootTimer: number; isShooting: boolean;
  lastHitTime: number; // UPGRADE: for blood splatter / hit flash
}

function EnemyModel({ data, playerPos, onEnemyShoot }: {
  data: EnemyData; playerPos: THREE.Vector3;
  onEnemyShoot: (enemyPos: THREE.Vector3, targetPos: THREE.Vector3) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const gunRef = useRef<THREE.Group>(null);
  const bodyMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const [muzzleOn, setMuzzleOn] = useState(false);
  const lastShootTimeRef = useRef(0);

  // Compute bodyColor early so it's available in useFrame
  const bodyColor = data.type === 'heavy' ? '#6d28d9' : data.type === 'scout' ? '#ea580c' : '#dc2626';

  useFrame(() => {
    if (!groupRef.current) return;
    const dx = playerPos.x - data.position.x;
    const dz = playerPos.z - data.position.z;
    const angle = Math.atan2(dx, dz);
    groupRef.current.rotation.y = angle;
    groupRef.current.position.set(data.position.x, 0, data.position.z);

    // Walking animation
    const isMoving = Math.abs(dx) + Math.abs(dz) > 3;
    const walkSpeed = data.speed * 1.5;
    const t = Date.now() * 0.005 * walkSpeed;
    if (isMoving) {
      if (leftLegRef.current) leftLegRef.current.rotation.x = Math.sin(t) * 0.5;
      if (rightLegRef.current) rightLegRef.current.rotation.x = -Math.sin(t) * 0.5;
      if (leftArmRef.current) leftArmRef.current.rotation.x = -Math.sin(t) * 0.4;
    } else {
      if (leftLegRef.current) leftLegRef.current.rotation.x = 0;
      if (rightLegRef.current) rightLegRef.current.rotation.x = 0;
      if (leftArmRef.current) leftArmRef.current.rotation.x = 0;
    }

    // Gun recoil when shooting
    if (data.isShooting && gunRef.current) {
      const elapsed = Date.now() - lastShootTimeRef.current;
      if (elapsed < 200) {
        gunRef.current.position.z = 0.3 - 0.15 * (1 - elapsed / 200);
      } else {
        gunRef.current.position.z = 0.3;
      }
    }

    // Muzzle flash
    if (data.isShooting) {
      const now = Date.now();
      if (now - lastShootTimeRef.current > 800) {
        lastShootTimeRef.current = now;
        setMuzzleOn(true);
        setTimeout(() => setMuzzleOn(false), 80);
      }
    }

    // UPGRADE: Hit flash - red emissive spike when recently hit
    if (bodyMatRef.current) {
      const timeSinceHit = Date.now() - data.lastHitTime;
      if (timeSinceHit < 200) {
        bodyMatRef.current.emissiveIntensity = 1.0 - (timeSinceHit / 200) * 0.4;
        bodyMatRef.current.emissive.set('#ff0000');
      } else {
        bodyMatRef.current.emissiveIntensity = 0.6;
        bodyMatRef.current.emissive.set(bodyColor);
      }
    }
  });

  const scale = data.type === 'heavy' ? 1.3 : data.type === 'scout' ? 0.85 : 1;
  const hpPct = data.hp / data.maxHp;

  return (
    <group ref={groupRef} scale={[scale, scale, scale]}>
      {/* Body - UPGRADE: emissiveIntensity 0.6 + point light */}
      <mesh position={[0, 0.9, 0]} castShadow>
        <boxGeometry args={[0.6, 0.9, 0.4]} />
        <meshStandardMaterial ref={bodyMatRef} color={bodyColor} emissive={bodyColor} emissiveIntensity={0.6} roughness={0.5} />
      </mesh>
      {/* UPGRADE: Point light on enemy for glow in the dark */}
      <pointLight position={[0, 1, 0]} intensity={1} distance={5} color={bodyColor} />
      {/* Tactical vest */}
      <mesh position={[0, 1.0, 0.2]}>
        <boxGeometry args={[0.5, 0.5, 0.06]} />
        <meshStandardMaterial color="#4b5563" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.6, 0]} castShadow>
        <sphereGeometry args={[0.18, 10, 10]} />
        <meshStandardMaterial color="#d4a574" roughness={0.6} />
      </mesh>
      {/* Helmet */}
      <mesh position={[0, 1.78, 0]}>
        <sphereGeometry args={[0.22, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={bodyColor} emissive={bodyColor} emissiveIntensity={0.6} roughness={0.3} metalness={0.5} />
      </mesh>
      <mesh position={[0, 1.72, 0]}>
        <cylinderGeometry args={[0.23, 0.23, 0.03, 10]} />
        <meshStandardMaterial color={bodyColor} emissive={bodyColor} emissiveIntensity={0.6} roughness={0.3} metalness={0.5} />
      </mesh>
      {/* Left arm */}
      <group ref={leftArmRef} position={[-0.42, 1.2, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.17, 0.6, 0.2]} />
          <meshStandardMaterial color={bodyColor} emissive={bodyColor} emissiveIntensity={0.4} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.6, 0]}>
          <boxGeometry args={[0.14, 0.15, 0.16]} />
          <meshStandardMaterial color="#d4a574" roughness={0.6} />
        </mesh>
      </group>
      {/* Right arm + gun */}
      <group ref={rightArmRef} position={[0.42, 1.2, 0.1]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.17, 0.6, 0.2]} />
          <meshStandardMaterial color={bodyColor} emissive={bodyColor} emissiveIntensity={0.4} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.6, 0]}>
          <boxGeometry args={[0.14, 0.15, 0.16]} />
          <meshStandardMaterial color="#d4a574" roughness={0.6} />
        </mesh>
        {/* Gun */}
        <group ref={gunRef} position={[0, -0.5, 0.3]}>
          <mesh>
            <boxGeometry args={[0.06, 0.06, 0.5]} />
            <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.2} />
          </mesh>
          <mesh position={[0, 0, -0.2]}>
            <boxGeometry args={[0.04, 0.08, 0.1]} />
            <meshStandardMaterial color="#3a2a1a" roughness={0.7} />
          </mesh>
          {/* UPGRADE: Enemy muzzle flash - BIGGER & BRIGHTER + point light at muzzle */}
          {muzzleOn && (
            <group position={[0, 0, 0.3]}>
              <mesh>
                <sphereGeometry args={[0.15, 6, 6]} />
                <meshBasicMaterial color="#ffcc00" transparent opacity={0.95} />
              </mesh>
              <mesh>
                <sphereGeometry args={[0.25, 6, 6]} />
                <meshBasicMaterial color="#ff6600" transparent opacity={0.4} />
              </mesh>
              <pointLight intensity={6} distance={12} color="#ff6600" />
            </group>
          )}
        </group>
      </group>
      {/* Left leg */}
      <group ref={leftLegRef} position={[-0.14, 0.5, 0]}>
        <mesh position={[0, -0.15, 0]} castShadow>
          <boxGeometry args={[0.18, 0.45, 0.2]} />
          <meshStandardMaterial color="#374151" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.4, 0.03]}>
          <boxGeometry args={[0.19, 0.12, 0.28]} />
          <meshStandardMaterial color="#1a1a1a" roughness={0.8} />
        </mesh>
      </group>
      {/* Right leg */}
      <group ref={rightLegRef} position={[0.14, 0.5, 0]}>
        <mesh position={[0, -0.15, 0]} castShadow>
          <boxGeometry args={[0.18, 0.45, 0.2]} />
          <meshStandardMaterial color="#374151" roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.4, 0.03]}>
          <boxGeometry args={[0.19, 0.12, 0.28]} />
          <meshStandardMaterial color="#1a1a1a" roughness={0.8} />
        </mesh>
      </group>
      {/* HP bar */}
      <group position={[0, 2.2, 0]}>
        <mesh>
          <planeGeometry args={[0.8, 0.08]} />
          <meshBasicMaterial color="#333333" transparent opacity={0.8} depthTest={false} />
        </mesh>
        <mesh position={[-0.4 + hpPct * 0.4, 0, 0.001]}>
          <planeGeometry args={[hpPct * 0.8, 0.06]} />
          <meshBasicMaterial color={hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#eab308' : '#ef4444'} depthTest={false} />
        </mesh>
      </group>
      {/* Name tag */}
      <group position={[0, 2.45, 0]}>
        <mesh>
          <planeGeometry args={[0.8, 0.12]} />
          <meshBasicMaterial color={bodyColor} transparent opacity={0.6} depthTest={false} />
        </mesh>
      </group>
    </group>
  );
}

/* ═══════════════════════════════════════════
   ENEMY BULLET TRACER - UPGRADED: BRIGHTER, LONGER, THICKER
   ═══════════════════════════════════════════ */
function EnemyBullet({ start, end }: { start: THREE.Vector3; end: THREE.Vector3 }) {
  const [visible, setVisible] = useState(true);
  const [opacity, setOpacity] = useState(1.0);
  useEffect(() => {
    const t = setTimeout(() => setVisible(false), 250); // UPGRADE: 150ms → 250ms
    const fadeInterval = setInterval(() => {
      setOpacity(prev => Math.max(0, prev - 0.08));
    }, 20);
    return () => { clearTimeout(t); clearInterval(fadeInterval); };
  }, []);
  if (!visible) return null;
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const len = start.distanceTo(end);
  const dir = new THREE.Vector3().subVectors(end, start).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return (
    <group>
      <mesh position={mid} quaternion={quat}>
        <cylinderGeometry args={[0.03, 0.03, len, 6]} /> {/* UPGRADE: 0.015 → 0.03 radius */}
        <meshBasicMaterial color="#ff8800" transparent opacity={opacity * 0.9} />
      </mesh>
      {/* UPGRADE: Glowing core */}
      <mesh position={mid} quaternion={quat}>
        <cylinderGeometry args={[0.015, 0.015, len, 4]} />
        <meshBasicMaterial color="#ffff00" transparent opacity={opacity * 0.7} />
      </mesh>
    </group>
  );
}

/* ═══════════════════════════════════════════
   KILL EXPLOSION EFFECT - UPGRADED
   ═══════════════════════════════════════════ */
function KillExplosion({ position }: { position: THREE.Vector3 }) {
  const [scale, setScale] = useState(0.5);
  const [opacity, setOpacity] = useState(0.8);
  const [visible, setVisible] = useState(true);

  // Orange particle positions around death point - compute before any early return
  const particles = useMemo(() => {
    const arr: [number, number, number][] = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const dist = 0.5 + Math.random() * 1.0;
      arr.push([Math.cos(angle) * dist, Math.random() * 1.5, Math.sin(angle) * dist]);
    }
    return arr;
  }, []);

  useEffect(() => {
    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / 500, 1);
      setScale(0.5 + progress * 1.5); // 0.5 → 2.0
      setOpacity(0.8 * (1 - progress));
      if (progress >= 1) { setVisible(false); clearInterval(interval); }
    }, 16);
    return () => clearInterval(interval);
  }, []);

  if (!visible) return null;

  return (
    <group position={[position.x, 1, position.z]}>
      {/* Main expanding red sphere */}
      <mesh>
        <sphereGeometry args={[scale, 8, 8]} />
        <meshBasicMaterial color="#ff2200" transparent opacity={opacity} />
      </mesh>
      {/* Inner orange glow */}
      <mesh>
        <sphereGeometry args={[scale * 0.6, 6, 6]} />
        <meshBasicMaterial color="#ff8800" transparent opacity={opacity * 0.8} />
      </mesh>
      {/* Orange particles */}
      {particles.map((pos, i) => (
        <mesh key={i} position={pos}>
          <sphereGeometry args={[0.1, 4, 4]} />
          <meshBasicMaterial color="#ff6600" transparent opacity={opacity * 0.9} />
        </mesh>
      ))}
      {/* Flash light */}
      <pointLight intensity={5 * opacity} distance={10} color="#ff4400" />
    </group>
  );
}

/* ═══════════════════════════════════════════
   POWER-UP MODEL
   ═══════════════════════════════════════════ */
function PowerUpModel({ position, type }: { position: THREE.Vector3; type: string }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (!meshRef.current) return;
    meshRef.current.rotation.y += 0.03;
    meshRef.current.position.y = position.y + 0.5 + Math.sin(Date.now() * 0.003) * 0.15;
    if (glowRef.current) { glowRef.current.position.copy(meshRef.current.position); glowRef.current.scale.setScalar(1 + Math.sin(Date.now() * 0.005) * 0.15); }
  });
  const color = type === 'health' ? '#22c55e' : type === 'shield' ? '#3b82f6' : type === 'money' ? '#fbbf24' : '#f59e0b';
  return (
    <group>
      <mesh ref={meshRef} position={[position.x, position.y + 0.5, position.z]}>
        <octahedronGeometry args={[0.3, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} transparent opacity={0.9} />
      </mesh>
      <mesh ref={glowRef} position={[position.x, position.y + 0.5, position.z]}>
        <sphereGeometry args={[0.5, 8, 8]} />
        <meshBasicMaterial color={color} transparent opacity={0.2} />
      </mesh>
    </group>
  );
}

/* ═══════════════════════════════════════════
   BRIGHTER CITY GROUND + ROADS - UPGRADED
   ═══════════════════════════════════════════ */
function CityGround() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[CITY_SIZE * 2, CITY_SIZE * 2]} />
        <meshStandardMaterial color="#5a5a6a" roughness={0.85} /> {/* UPGRADE: #3a3a4a → #5a5a6a */}
      </mesh>
      {Array.from({ length: Math.floor(CITY_SIZE / (BLOCK_SIZE + ROAD_WIDTH)) + 1 }).map((_, i) => {
        const pos = -CITY_SIZE / 2 + i * (BLOCK_SIZE + ROAD_WIDTH) + BLOCK_SIZE / 2;
        return (
          <group key={`road-${i}`}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, pos + BLOCK_SIZE / 2 + ROAD_WIDTH / 2]}>
              <planeGeometry args={[CITY_SIZE * 2, ROAD_WIDTH]} />
              <meshStandardMaterial color="#6a6a7a" roughness={0.7} /> {/* UPGRADE: #4a4a5a → #6a6a7a */}
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos + BLOCK_SIZE / 2 + ROAD_WIDTH / 2, 0.01, 0]}>
              <planeGeometry args={[ROAD_WIDTH, CITY_SIZE * 2]} />
              <meshStandardMaterial color="#6a6a7a" roughness={0.7} /> {/* UPGRADE: #4a4a5a → #6a6a7a */}
            </mesh>
            {/* Road markings */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, pos + BLOCK_SIZE / 2 + ROAD_WIDTH / 2]}>
              <planeGeometry args={[CITY_SIZE * 2, 0.15]} />
              <meshStandardMaterial color="#888888" emissive="#888888" emissiveIntensity={0.1} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[pos + BLOCK_SIZE / 2 + ROAD_WIDTH / 2, 0.02, 0]}>
              <planeGeometry args={[0.15, CITY_SIZE * 2]} />
              <meshStandardMaterial color="#888888" emissive="#888888" emissiveIntensity={0.1} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/* ═══════════════════════════════════════════
   STREET LIGHTS - BRIGHTER
   ═══════════════════════════════════════════ */
function StreetLights() {
  const lights = useMemo(() => {
    const arr: { x: number; z: number }[] = [];
    const step = BLOCK_SIZE + ROAD_WIDTH;
    for (let x = -CITY_SIZE / 2; x < CITY_SIZE / 2; x += step)
      for (let z = -CITY_SIZE / 2; z < CITY_SIZE / 2; z += step)
        if (Math.random() < 0.4) arr.push({ x: x + BLOCK_SIZE + ROAD_WIDTH / 2, z: z + BLOCK_SIZE + ROAD_WIDTH / 2 });
    return arr;
  }, []);
  return (
    <group>
      {lights.map((l, i) => (
        <group key={i} position={[l.x, 0, l.z]}>
          <mesh position={[0, 2.5, 0]}>
            <cylinderGeometry args={[0.05, 0.08, 5, 6]} />
            <meshStandardMaterial color="#6a6a6a" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 5.1, 0]}>
            <sphereGeometry args={[0.15, 6, 6]} />
            <meshStandardMaterial color="#fff8e0" emissive="#fff8e0" emissiveIntensity={2} />
          </mesh>
          <pointLight position={[0, 5, 0]} intensity={4} distance={20} color="#fff8e0" />
        </group>
      ))}
    </group>
  );
}

/* ═══════════════════════════════════════════
   FPS WEAPON VIEW
   ═══════════════════════════════════════════ */
function FPSWeapon({ weaponType, recoilTime, isReloading, muzzleFlashOn, shakeOffset }: {
  weaponType: string; recoilTime: number; isReloading: boolean; muzzleFlashOn: boolean;
  shakeOffset: THREE.Vector3; // UPGRADE: screen shake offset
}) {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const innerRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!groupRef.current) return;
    groupRef.current.position.copy(camera.position).add(shakeOffset);
    groupRef.current.quaternion.copy(camera.quaternion);
    if (!innerRef.current) return;
    const timeSinceRecoil = Date.now() - recoilTime;
    if (timeSinceRecoil < 150) {
      const progress = timeSinceRecoil / 150;
      const wep = WEAPONS[weaponType];
      const recoilZ = wep.recoilAmount * (1 - progress) * 2;
      const recoilRot = wep.recoilAmount * (1 - progress) * 1.5;
      innerRef.current.position.z = -0.5 + recoilZ;
      innerRef.current.rotation.x = -recoilRot;
    } else {
      innerRef.current.position.z = THREE.MathUtils.lerp(innerRef.current.position.z, -0.5, 0.2);
      innerRef.current.rotation.x = THREE.MathUtils.lerp(innerRef.current.rotation.x, 0, 0.2);
    }
    if (isReloading) {
      innerRef.current.rotation.x = THREE.MathUtils.lerp(innerRef.current.rotation.x, -0.5, 0.1);
      innerRef.current.position.y = THREE.MathUtils.lerp(innerRef.current.position.y, -0.5, 0.1);
    } else {
      innerRef.current.position.y = THREE.MathUtils.lerp(innerRef.current.position.y, -0.28, 0.1);
    }
    const sway = Math.sin(Date.now() * 0.002) * 0.003;
    const bob = Math.cos(Date.now() * 0.003) * 0.002;
    innerRef.current.position.x = 0.22 + sway;
    innerRef.current.position.y += bob;
  });

  return (
    <group ref={groupRef} renderOrder={999}>
      <group ref={innerRef} position={[0.22, -0.28, -0.5]}>
        {weaponType === 'pistol' && <PistolModel />}
        {weaponType === 'rifle' && <RifleModel />}
        {weaponType === 'shotgun' && <ShotgunModel />}
        {weaponType === 'sniper' && <SniperModel />}
        {muzzleFlashOn && (
          <group position={[0, 0.02, -0.7]}>
            <mesh><sphereGeometry args={[0.08, 6, 6]} /><meshBasicMaterial color="#ffff00" transparent opacity={0.95} depthTest={false} /></mesh>
            <mesh><sphereGeometry args={[0.15, 6, 6]} /><meshBasicMaterial color="#ff8800" transparent opacity={0.4} depthTest={false} /></mesh>
            <pointLight intensity={5} distance={8} color="#ff8800" />
          </group>
        )}
      </group>
    </group>
  );
}

function PistolModel() {
  return (
    <group>
      <mesh position={[0, 0, -0.08]}><boxGeometry args={[0.04, 0.05, 0.22]} /><meshStandardMaterial color="#333" metalness={0.85} roughness={0.15} depthTest={false} /></mesh>
      <mesh position={[0, -0.03, -0.03]}><boxGeometry args={[0.035, 0.04, 0.16]} /><meshStandardMaterial color="#444" metalness={0.7} roughness={0.3} depthTest={false} /></mesh>
      <mesh position={[0, 0.005, -0.22]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.008, 0.01, 0.1, 6]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} roughness={0.1} depthTest={false} /></mesh>
      <mesh position={[0, -0.07, 0.02]} rotation={[0.2, 0, 0]}><boxGeometry args={[0.035, 0.1, 0.04]} /><meshStandardMaterial color="#2a2a2a" roughness={0.9} depthTest={false} /></mesh>
      <mesh position={[0, -0.07, -0.01]}><boxGeometry args={[0.03, 0.07, 0.025]} /><meshStandardMaterial color="#222" metalness={0.6} roughness={0.4} depthTest={false} /></mesh>
      <mesh position={[0, 0.035, -0.17]}><boxGeometry args={[0.008, 0.015, 0.008]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} depthTest={false} /></mesh>
      <mesh position={[0, 0.035, 0.02]}><boxGeometry args={[0.025, 0.015, 0.008]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} depthTest={false} /></mesh>
    </group>
  );
}
function RifleModel() {
  return (
    <group>
      <mesh position={[0, 0, -0.12]}><boxGeometry args={[0.05, 0.06, 0.3]} /><meshStandardMaterial color="#4a7c59" metalness={0.6} roughness={0.35} depthTest={false} /></mesh>
      <mesh position={[0, 0.01, -0.38]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.012, 0.014, 0.25, 6]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} roughness={0.1} depthTest={false} /></mesh>
      <mesh position={[0, 0.01, -0.3]}><boxGeometry args={[0.04, 0.04, 0.2]} /><meshStandardMaterial color="#333" metalness={0.7} roughness={0.3} depthTest={false} /></mesh>
      <mesh position={[0, -0.01, 0.12]}><boxGeometry args={[0.04, 0.07, 0.18]} /><meshStandardMaterial color="#3a2a1a" roughness={0.8} depthTest={false} /></mesh>
      <mesh position={[0, -0.07, -0.02]} rotation={[0.25, 0, 0]}><boxGeometry args={[0.035, 0.1, 0.04]} /><meshStandardMaterial color="#2a2a2a" roughness={0.9} depthTest={false} /></mesh>
      <mesh position={[0, -0.08, -0.1]}><boxGeometry args={[0.03, 0.1, 0.035]} /><meshStandardMaterial color="#1a1a1a" metalness={0.7} roughness={0.3} depthTest={false} /></mesh>
      <mesh position={[0, 0.04, -0.1]}><boxGeometry args={[0.02, 0.015, 0.25]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} depthTest={false} /></mesh>
      <mesh position={[0, 0.055, -0.25]}><boxGeometry args={[0.008, 0.02, 0.008]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} depthTest={false} /></mesh>
    </group>
  );
}
function ShotgunModel() {
  return (
    <group>
      <mesh position={[0, 0, -0.1]}><boxGeometry args={[0.05, 0.06, 0.2]} /><meshStandardMaterial color="#8b6914" metalness={0.5} roughness={0.4} depthTest={false} /></mesh>
      <mesh position={[0, 0.015, -0.32]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.015, 0.018, 0.3, 6]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} roughness={0.1} depthTest={false} /></mesh>
      <mesh position={[0, -0.02, -0.28]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.012, 0.012, 0.25, 6]} /><meshStandardMaterial color="#333" metalness={0.7} roughness={0.3} depthTest={false} /></mesh>
      <mesh position={[0, -0.01, 0.1]}><boxGeometry args={[0.045, 0.065, 0.2]} /><meshStandardMaterial color="#5a3a1a" roughness={0.7} depthTest={false} /></mesh>
      <mesh position={[0, -0.07, 0]} rotation={[0.2, 0, 0]}><boxGeometry args={[0.035, 0.1, 0.04]} /><meshStandardMaterial color="#3a2a1a" roughness={0.9} depthTest={false} /></mesh>
      <mesh position={[0, -0.01, -0.25]}><boxGeometry args={[0.045, 0.04, 0.1]} /><meshStandardMaterial color="#5a3a1a" roughness={0.6} depthTest={false} /></mesh>
    </group>
  );
}
function SniperModel() {
  return (
    <group>
      <mesh position={[0, 0, -0.1]}><boxGeometry args={[0.045, 0.055, 0.28]} /><meshStandardMaterial color="#2c3e50" metalness={0.7} roughness={0.3} depthTest={false} /></mesh>
      <mesh position={[0, 0.01, -0.42]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.01, 0.013, 0.4, 6]} /><meshStandardMaterial color="#1a1a1a" metalness={0.95} roughness={0.05} depthTest={false} /></mesh>
      <mesh position={[0, -0.01, 0.15]}><boxGeometry args={[0.04, 0.06, 0.22]} /><meshStandardMaterial color="#3a2a1a" roughness={0.7} depthTest={false} /></mesh>
      <mesh position={[0, -0.07, -0.01]} rotation={[0.25, 0, 0]}><boxGeometry args={[0.03, 0.1, 0.035]} /><meshStandardMaterial color="#2a2a2a" roughness={0.9} depthTest={false} /></mesh>
      <group position={[0, 0.06, -0.08]}>
        <mesh rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.018, 0.018, 0.18, 8]} /><meshStandardMaterial color="#1a1a1a" metalness={0.9} roughness={0.1} depthTest={false} /></mesh>
        <mesh position={[0, 0, -0.1]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 0.01, 8]} /><meshStandardMaterial color="#4488ff" metalness={0.3} transparent opacity={0.7} depthTest={false} /></mesh>
      </group>
      <mesh position={[0, -0.06, -0.08]}><boxGeometry args={[0.025, 0.06, 0.03]} /><meshStandardMaterial color="#1a1a1a" metalness={0.7} depthTest={false} /></mesh>
    </group>
  );
}

/* ═══════════════════════════════════════════
   HIT MARKER - UPGRADED: Kill uses KillExplosion
   ═══════════════════════════════════════════ */
function HitMarker({ position, isKill }: { position: THREE.Vector3; isKill: boolean }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => { const t = setTimeout(() => setVisible(false), 400); return () => clearTimeout(t); }, []);
  if (!visible) return null;
  if (isKill) return <KillExplosion position={position} />;
  return (
    <group position={[position.x, position.y + 1, position.z]}>
      <mesh rotation={[0, 0, Math.PI / 4]}><planeGeometry args={[0.3, 0.03]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthTest={false} /></mesh>
      <mesh rotation={[0, 0, -Math.PI / 4]}><planeGeometry args={[0.3, 0.03]} /><meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthTest={false} /></mesh>
    </group>
  );
}

/* ═══════════════════════════════════════════
   FPS CONTROLLER - FIXED: Shooting now works!
   Bug fix: controlsRef.current was always null because
   PointerLockControls v10+ doesn't forward refs properly,
   so the `!controlsRef.current` check blocked ALL shooting.
   Also: mouse events now use document-level listeners
   which work correctly under Pointer Lock.
   ═══════════════════════════════════════════ */
function FPSController({
  onShoot, onPositionUpdate, enabled, currentWeapon, ammo, isReloading, upgradeLevels,
  shakeOffset,
}: {
  onShoot: (origin: THREE.Vector3, direction: THREE.Vector3) => void;
  onPositionUpdate: (pos: THREE.Vector3) => void;
  enabled: boolean; currentWeapon: string; ammo: number; isReloading: boolean; upgradeLevels: number[];
  shakeOffset: THREE.Vector3;
}) {
  const { camera, gl } = useThree();
  const keysRef = useRef(new Set<string>());
  const lastShootRef = useRef(0);
  const mouseDownRef = useRef(false);
  const isLockedRef = useRef(false);

  /* Keyboard events - use window for reliability */
  useEffect(() => {
    if (!enabled) return;
    const onDown = (e: KeyboardEvent) => keysRef.current.add(e.code);
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    window.addEventListener('keydown', onDown); window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onDown); window.removeEventListener('keyup', onUp); };
  }, [enabled]);

  /* FIX: Use document-level mouse events which work under Pointer Lock */
  useEffect(() => {
    if (!enabled) return;
    const onDown = (e: MouseEvent) => {
      if (e.button === 0) mouseDownRef.current = true;
    };
    const onUp = (e: MouseEvent) => {
      if (e.button === 0) mouseDownRef.current = false;
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('mouseup', onUp);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('mouseup', onUp);
    };
  }, [enabled]);

  /* Track pointer lock state */
  useEffect(() => {
    const onChange = () => {
      isLockedRef.current = document.pointerLockElement != null;
    };
    document.addEventListener('pointerlockchange', onChange);
    return () => document.removeEventListener('pointerlockchange', onChange);
  }, []);

  /* FIX: Removed the `!controlsRef.current` check that blocked ALL shooting.
     Now only checks `enabled` and `isLockedRef` */
  useFrame(() => {
    if (!enabled) return;
    if (mouseDownRef.current && isLockedRef.current && !isReloading && ammo > 0) {
      const now = Date.now();
      const wep = WEAPONS[currentWeapon];
      if (now - lastShootRef.current >= wep.fireRate) {
        lastShootRef.current = now;
        const origin = camera.position.clone();
        const direction = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        onShoot(origin, direction);
      }
    }
  });

  /* Movement - also removed controlsRef.current check */
  useFrame((_, delta) => {
    if (!enabled || !isLockedRef.current) return;
    const keys = keysRef.current;
    const speedBoost = 1 + upgradeLevels[1] * 0.15;
    const speed = (keys.has('ShiftLeft') ? SPRINT_SPEED : PLAYER_SPEED) * speedBoost;
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); forward.y = 0; forward.normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); right.y = 0; right.normalize();
    const moveDir = new THREE.Vector3();
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveDir.add(forward);
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveDir.sub(forward);
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveDir.add(right);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveDir.sub(right);
    const newPos = camera.position.clone();
    if (moveDir.length() > 0) { moveDir.normalize().multiplyScalar(speed * delta); newPos.add(moveDir); }
    newPos.y = PLAYER_HEIGHT;
    const bound = CITY_SIZE - 2;
    newPos.x = THREE.MathUtils.clamp(newPos.x, -bound, bound);
    newPos.z = THREE.MathUtils.clamp(newPos.z, -bound, bound);
    camera.position.copy(newPos.add(shakeOffset));
    onPositionUpdate(newPos.clone());
  });

  if (!enabled) return null;
  return <PointerLockControls />;
}

/* ═══════════════════════════════════════════
   GAME SCENE - UPGRADED BRIGHTER LIGHTING
   ═══════════════════════════════════════════ */
function GameScene({
  gameState, onShoot, onPositionUpdate, buildings, muzzleFlash, soundOn,
  currentWeapon, ammo, isReloading, recoilTime, upgradeLevels, shakeOffset,
}: {
  gameState: string;
  onShoot: (origin: THREE.Vector3, direction: THREE.Vector3) => void;
  onPositionUpdate: (pos: THREE.Vector3) => void;
  buildings: BuildingData[]; muzzleFlash: boolean; soundOn: boolean;
  currentWeapon: string; ammo: number; isReloading: boolean; recoilTime: number; upgradeLevels: number[];
  shakeOffset: THREE.Vector3;
}) {
  const enabled = gameState === 'playing';
  return (
    <>
      <ambientLight intensity={0.8} color="#e8e8ff" /> {/* UPGRADE: 0.6 → 0.8 */}
      {/* UPGRADE: directionalLight intensity 1.5 → 2.0 */}
      <directionalLight
        position={[80, 120, 60]} intensity={2.0} castShadow color="#fffaf0"
        shadow-mapSize-width={2048} shadow-mapSize-height={2048}
        shadow-camera-far={300} shadow-camera-left={-120} shadow-camera-right={120}
        shadow-camera-top={120} shadow-camera-bottom={-120}
      />
      <hemisphereLight args={['#87ceeb', '#4a4a3a', 0.8]} /> {/* UPGRADE: 0.6 → 0.8 */}
      <Sky distance={450000} sunPosition={[100, 80, 50]} inclination={0.5} azimuth={0.25} rayleigh={0.3} />
      <fog attach="fog" args={['#8899aa', 60, 220]} />
      <CityGround />
      {buildings.map((b, i) => <Building key={i} data={b} />)}
      <StreetLights />
      <FPSController
        onShoot={onShoot} onPositionUpdate={onPositionUpdate} enabled={enabled}
        currentWeapon={currentWeapon} ammo={ammo} isReloading={isReloading} upgradeLevels={upgradeLevels}
        shakeOffset={shakeOffset}
      />
      <FPSWeapon weaponType={currentWeapon} recoilTime={recoilTime} isReloading={isReloading} muzzleFlashOn={muzzleFlash} shakeOffset={shakeOffset} />
    </>
  );
}

/* ═══════════════════════════════════════════
   MINIMAP COMPONENT - UPGRADED
   ═══════════════════════════════════════════ */
function Minimap({ playerPos, enemies, buildings, playerRotation }: {
  playerPos: THREE.Vector3; enemies: EnemyData[]; buildings: BuildingData[];
  playerRotation: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const size = 180;
    const scale = size / (CITY_SIZE * 2);

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0d0d1a';
    ctx.fillRect(0, 0, size, size);

    // Building outlines
    ctx.fillStyle = '#2a2a4a';
    for (const b of buildings) {
      const bx = (b.x - b.w / 2 + CITY_SIZE) * scale;
      const bz = (b.z - b.d / 2 + CITY_SIZE) * scale;
      const bw = b.w * scale;
      const bd = b.d * scale;
      ctx.fillRect(bx, bz, bw, bd);
    }

    // Enemy dots with glow
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const ex = (e.position.x + CITY_SIZE) * scale;
      const ez = (e.position.z + CITY_SIZE) * scale;
      // Glow
      ctx.beginPath();
      ctx.arc(ex, ez, 6, 0, Math.PI * 2);
      ctx.fillStyle = e.type === 'heavy' ? 'rgba(124,58,237,0.2)' : e.type === 'scout' ? 'rgba(249,115,22,0.2)' : 'rgba(239,68,68,0.2)';
      ctx.fill();
      // Dot
      ctx.beginPath();
      ctx.arc(ex, ez, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = e.type === 'heavy' ? '#9333ea' : e.type === 'scout' ? '#fb923c' : '#ef4444';
      ctx.fill();
    }

    // Player position
    const px = (playerPos.x + CITY_SIZE) * scale;
    const pz = (playerPos.z + CITY_SIZE) * scale;

    // Player direction triangle
    const facingAngle = playerRotation || 0;
    ctx.save();
    ctx.translate(px, pz);
    ctx.rotate(-facingAngle);
    // Triangle pointing up (forward)
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(-5, 4);
    ctx.lineTo(5, 4);
    ctx.closePath();
    ctx.fillStyle = '#3b82f6';
    ctx.fill();
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Direction line extending forward
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(0, -20);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // COMPASS - N/S/E/W labels
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', size / 2, 10);
    ctx.fillStyle = 'rgba(255,100,100,0.7)';
    ctx.fillText('S', size / 2, size - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText('W', 8, size / 2);
    ctx.fillText('E', size - 8, size / 2);

    // Border with glow
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }, [playerPos, enemies, buildings]);

  return (
    <canvas
      ref={canvasRef}
      width={180}
      height={180}
      className="pointer-events-none rounded-lg border border-blue-500/30 bg-black/70"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

/* ═══════════════════════════════════════════
   DAMAGE INDICATOR - UPGRADED
   ═══════════════════════════════════════════ */
function DamageIndicator({ angle }: { angle: number | null }) {
  if (angle === null) return null;
  return (
    <div
      className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{
        width: '200px',
        height: '200px',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '0',
          transformOrigin: '50% 100px',
          transform: `rotate(${angle}deg)`,
          width: '0',
          height: '0',
          borderLeft: '8px solid transparent',
          borderRight: '8px solid transparent',
          borderBottom: '20px solid rgba(255, 0, 0, 0.7)',
          marginLeft: '-8px',
          filter: 'drop-shadow(0 0 4px rgba(255,0,0,0.5))',
        }}
      />
    </div>
  );
}

/* ═══════════════════════════════════════════
   MAIN GAME COMPONENT
   ═══════════════════════════════════════════ */
function WarZoneFPSGame() {
  const [phase, setPhase] = useState<'menu' | 'playing' | 'gameover'>('menu');
  const [soundOn, setSoundOn] = useState(true);
  const [hp, setHp] = useState(100);
  const [maxHp, setMaxHp] = useState(100);
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(0);
  const [kills, setKills] = useState(0);
  const [enemiesAlive, setEnemiesAlive] = useState(0);
  const [money, setMoney] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);
  const [rapidFire, setRapidFire] = useState(false);
  const [muzzleFlash, setMuzzleFlash] = useState(false);
  const [damageFlash, setDamageFlash] = useState(false);
  const [waveAnnounce, setWaveAnnounce] = useState('');
  const [recoilTime, setRecoilTime] = useState(0);
  const [currentWeapon, setCurrentWeapon] = useState('pistol');
  const [ownedWeapons, setOwnedWeapons] = useState<Set<string>>(new Set(['pistol']));
  const ownedWeaponsRef = useRef<Set<string>>(new Set(['pistol']));
  useEffect(() => { ownedWeaponsRef.current = ownedWeapons; }, [ownedWeapons]);
  const [ammo, setAmmo] = useState(12);
  const [reserveAmmo, setReserveAmmo] = useState(72);
  const [isReloading, setIsReloading] = useState(false);
  const [reloadProgress, setReloadProgress] = useState(0);
  const [shopOpen, setShopOpen] = useState(false);
  const [upgradeLevels, setUpgradeLevels] = useState([0, 0, 0, 0]);
  const [renderEnemies, setRenderEnemies] = useState<EnemyData[]>([]);
  const [renderPowerUps, setRenderPowerUps] = useState<{ id: number; position: THREE.Vector3; type: string }[]>([]);
  const [hitMarkers, setHitMarkers] = useState<{ id: number; position: THREE.Vector3; isKill: boolean }[]>([]);
  const [killFeed, setKillFeed] = useState<{ id: number; text: string; time: number }[]>([]);
  const [enemyBullets, setEnemyBullets] = useState<{ id: number; start: THREE.Vector3; end: THREE.Vector3 }[]>([]);
  const [damageDirection, setDamageDirection] = useState<number | null>(null); // UPGRADE: damage indicator angle
  const [shakeOffset, setShakeOffset] = useState(new THREE.Vector3()); // UPGRADE: screen shake

  const enemiesRef = useRef<EnemyData[]>([]);
  const powerUpsRef = useRef<{ id: number; position: THREE.Vector3; type: string }[]>([]);
  const playerPosRef = useRef(new THREE.Vector3(0, PLAYER_HEIGHT, 0));
  const playerRotRef = useRef(0); // UPGRADE: track player rotation for damage indicator
  const nextEnemyId = useRef(0);
  const nextPowerUpId = useRef(0);
  const nextMarkerId = useRef(0);
  const nextKillFeedId = useRef(0);
  const nextBulletId = useRef(0);
  const waveTimerRef = useRef(0);
  const gameActiveRef = useRef(false);
  const soundRef = useRef(soundOn);
  const hpRef = useRef(100);
  const maxHpRef = useRef(100);
  const scoreRef = useRef(0);
  const waveRef = useRef(0);
  const killsRef = useRef(0);
  const moneyRef = useRef(0);
  const shieldRef = useRef(false);
  const rapidRef = useRef(false);
  const lastDamageRef = useRef(0);
  const currentWeaponRef = useRef('pistol');
  const ammoRef = useRef(12);
  const reserveAmmoRef = useRef(72);
  const isReloadingRef = useRef(false);
  const upgradeLevelsRef = useRef([0, 0, 0, 0]);
  const weaponAmmoState = useRef<Record<string, { mag: number; reserve: number }>>({ pistol: { mag: 12, reserve: 72 } });
  const shakeTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const shopOpenRef = useRef(false);
  useEffect(() => { shopOpenRef.current = shopOpen; }, [shopOpen]);

  useEffect(() => { soundRef.current = soundOn; }, [soundOn]);
  useEffect(() => { hpRef.current = hp; }, [hp]);
  useEffect(() => { maxHpRef.current = maxHp; }, [maxHp]);
  useEffect(() => { shieldRef.current = shieldActive; }, [shieldActive]);
  useEffect(() => { rapidRef.current = rapidFire; }, [rapidFire]);
  useEffect(() => { currentWeaponRef.current = currentWeapon; }, [currentWeapon]);
  useEffect(() => { ammoRef.current = ammo; }, [ammo]);
  useEffect(() => { reserveAmmoRef.current = reserveAmmo; }, [reserveAmmo]);
  useEffect(() => { isReloadingRef.current = isReloading; }, [isReloading]);
  useEffect(() => { upgradeLevelsRef.current = upgradeLevels; }, [upgradeLevels]);
  useEffect(() => { weaponAmmoState.current[currentWeapon] = { mag: ammo, reserve: reserveAmmo }; }, [ammo, reserveAmmo, currentWeapon]);

  // Sync render
  useEffect(() => {
    if (phase !== 'playing') return;
    const interval = setInterval(() => {
      setRenderEnemies(enemiesRef.current.filter(e => e.hp > 0));
      setRenderPowerUps([...powerUpsRef.current]);
    }, 80);
    return () => clearInterval(interval);
  }, [phase]);

  const buildings = useMemo(() => generateCity(), []);
  const buildingBoxes = useMemo(() =>
    buildings.map(b => new THREE.Box3(
      new THREE.Vector3(b.x - b.w / 2, 0, b.z - b.d / 2),
      new THREE.Vector3(b.x + b.w / 2, b.h, b.z + b.d / 2)
    )),
    [buildings]
  );

  // Weapon switching
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Digit1' && ownedWeapons.has('pistol')) switchWeapon('pistol');
      if (e.code === 'Digit2' && ownedWeapons.has('rifle')) switchWeapon('rifle');
      if (e.code === 'Digit3' && ownedWeapons.has('shotgun')) switchWeapon('shotgun');
      if (e.code === 'Digit4' && ownedWeapons.has('sniper')) switchWeapon('sniper');
      if (e.code === 'KeyR') startReload();
      if (e.code === 'KeyB') {
        // B = open/close shop AND unlock cursor
        const willOpen = !shopOpenRef.current;
        setShopOpen(willOpen);
        if (willOpen) {
          // Opening shop - exit pointer lock so cursor appears
          try { document.exitPointerLock(); } catch {}
        }
      }
      if (e.code === 'KeyK') {
        // K = unlock/lock cursor for clicking in shop
        if (document.pointerLockElement) {
          try { document.exitPointerLock(); } catch {}
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, ownedWeapons]);

  const switchWeapon = useCallback((weapon: string) => {
    if (isReloadingRef.current || weapon === currentWeaponRef.current) return;
    const wep = WEAPONS[weapon];
    currentWeaponRef.current = weapon;
    setCurrentWeapon(weapon);
    const saved = weaponAmmoState.current[weapon];
    if (saved) { ammoRef.current = saved.mag; reserveAmmoRef.current = saved.reserve; setAmmo(saved.mag); setReserveAmmo(saved.reserve); }
    else { ammoRef.current = wep.magSize; reserveAmmoRef.current = wep.reserveAmmo; setAmmo(wep.magSize); setReserveAmmo(wep.reserveAmmo); }
  }, []);

  const startReload = useCallback(() => {
    if (isReloadingRef.current) return;
    const wep = WEAPONS[currentWeaponRef.current];
    if (ammoRef.current >= wep.magSize || reserveAmmoRef.current <= 0) return;
    isReloadingRef.current = true; setIsReloading(true);
    if (soundRef.current) sfxReload();
    const startTime = Date.now();
    const interval = setInterval(() => {
      const progress = Math.min((Date.now() - startTime) / wep.reloadTime, 1);
      setReloadProgress(progress);
      if (progress >= 1) {
        clearInterval(interval);
        const needed = wep.magSize - ammoRef.current;
        const toReload = Math.min(needed, reserveAmmoRef.current);
        ammoRef.current += toReload; reserveAmmoRef.current -= toReload;
        setAmmo(ammoRef.current); setReserveAmmo(reserveAmmoRef.current);
        isReloadingRef.current = false; setIsReloading(false); setReloadProgress(0);
      }
    }, 50);
  }, []);

  // Regen
  useEffect(() => {
    if (phase !== 'playing') return;
    const regenLevel = upgradeLevels[3];
    if (regenLevel <= 0) return;
    const interval = setInterval(() => {
      if (hpRef.current < maxHpRef.current) {
        const newHp = Math.min(maxHpRef.current, hpRef.current + regenLevel);
        hpRef.current = newHp; setHp(newHp);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [phase, upgradeLevels]);

  // UPGRADE: Screen shake helper
  const triggerScreenShake = useCallback(() => {
    const shake = () => {
      const offset = new THREE.Vector3(
        (Math.random() - 0.5) * 0.15,
        (Math.random() - 0.5) * 0.1,
        (Math.random() - 0.5) * 0.15
      );
      setShakeOffset(offset);
    };
    shake();
    let count = 0;
    const interval = setInterval(() => {
      shake();
      count++;
      if (count >= 10) { // 200ms total (10 * 20ms)
        clearInterval(interval);
        setShakeOffset(new THREE.Vector3());
      }
    }, 20);
  }, []);

  /* ── Spawn wave - UPGRADED: wave transition with prep time ── */
  const spawnWave = useCallback(() => {
    const w = waveRef.current + 1;
    waveRef.current = w; setWave(w);
    const count = Math.min(3 + w * 2, 25);
    const hasHeavy = w >= 3;
    const hasScout = w >= 2;
    let waveDesc = `${count} enemies`;
    if (hasHeavy && hasScout) waveDesc += ' (Soldiers + Scouts + Heavies)';
    else if (hasHeavy) waveDesc += ' (Soldiers + Heavies)';
    else if (hasScout) waveDesc += ' (Soldiers + Scouts)';
    // Show wave title
    setWaveAnnounce(`WAVE ${w} - ${waveDesc}`);
    if (soundRef.current) sfxWave();
    // Show prep message
    setTimeout(() => {
      setWaveAnnounce('PREPARE! Press [B] to shop');
      setTimeout(() => setWaveAnnounce(''), 2500);
    }, 2500);
    // Delay enemy spawn for prep time (5s total)
    setTimeout(() => {
      const enemies: EnemyData[] = [];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 30 + Math.random() * 40;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        let type: EnemyData['type'] = 'soldier';
        const hpMult = 1 + w * 0.15;
        const speedMult = 1 + w * 0.05;
        let hp = Math.floor((40 + w * 8) * hpMult); let speed = (2 + w * 0.15) * speedMult; let color = '#dc2626'; let points = 10 + w * 2; let money = 50;
        if (w >= 3 && Math.random() < 0.2) { type = 'heavy'; hp = Math.floor((100 + w * 15) * hpMult); speed = (1 + w * 0.08) * speedMult; color = '#7c3aed'; points = 30 + w * 3; money = 100; }
        else if (w >= 2 && Math.random() < 0.3) { type = 'scout'; hp = Math.floor((20 + w * 5) * hpMult); speed = (4 + w * 0.2) * speedMult; color = '#f97316'; points = 15 + w * 2; money = 30; }
        enemies.push({ id: nextEnemyId.current++, position: new THREE.Vector3(x, 0, z), hp, maxHp: hp, type, speed, color, points, money, shootTimer: Math.random() * ENEMY_SHOOT_INTERVAL, isShooting: false, lastHitTime: 0 });
      }
      enemiesRef.current = enemies; setEnemiesAlive(enemies.length);
      setWaveAnnounce('FIGHT!');
      setTimeout(() => setWaveAnnounce(''), 1500);
    }, 5000);
  }, []);

  /* ── Enemy AI tick ── */
  useEffect(() => {
    if (phase !== 'playing') return;
    gameActiveRef.current = true;
    const interval = setInterval(() => {
      if (!gameActiveRef.current) return;
      const pPos = playerPosRef.current;
      for (const e of enemiesRef.current) {
        if (e.hp <= 0) continue;
        const dx = pPos.x - e.position.x;
        const dz = pPos.z - e.position.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        const dirX = dx / (dist || 1);
        const dirZ = dz / (dist || 1);
        if (dist > (e.type === 'heavy' ? 15 : e.type === 'scout' ? 3 : 10)) {
          const newX = e.position.x + dirX * e.speed * 0.016;
          const newZ = e.position.z + dirZ * e.speed * 0.016;
          let blocked = false;
          const testBox = new THREE.Box3(new THREE.Vector3(newX - 0.5, 0, newZ - 0.5), new THREE.Vector3(newX + 0.5, 2, newZ + 0.5));
          for (const bb of buildingBoxes) { if (testBox.intersectsBox(bb)) { blocked = true; break; } }
          if (!blocked) { e.position.x = newX; e.position.z = newZ; }
        }
        // Enemy shooting with visuals
        e.shootTimer -= 0.05;
        if (e.shootTimer <= 0 && dist < 60) {
          e.shootTimer = ENEMY_SHOOT_INTERVAL + Math.random();
          e.isShooting = true;
          setTimeout(() => { e.isShooting = false; }, 200);
          if (soundRef.current) sfxEnemyShoot();
          // Visual bullet tracer from enemy to player
          const bulletId = nextBulletId.current++;
          const start = e.position.clone().setY(1);
          const end = pPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
          setEnemyBullets(prev => [...prev, { id: bulletId, start, end }]);
          setTimeout(() => setEnemyBullets(prev => prev.filter(b => b.id !== bulletId)), 300); // UPGRADE: longer tracer time
          // Hit chance
          const hitChance = Math.max(0.05, 0.4 - dist * 0.005);
          if (Math.random() < hitChance && !shieldRef.current) {
            const now = Date.now();
            if (now - lastDamageRef.current > 300) {
              lastDamageRef.current = now;
              const dmg = e.type === 'heavy' ? 15 : e.type === 'scout' ? 5 : 10;
              const newHp = Math.max(0, hpRef.current - dmg);
              hpRef.current = newHp; setHp(newHp);
              setDamageFlash(true); setTimeout(() => setDamageFlash(false), 200);
              if (soundRef.current) sfxDamage();

              // UPGRADE: Damage indicator direction
              const enemyAngle = Math.atan2(dx, dz) * (180 / Math.PI);
              const indicatorAngle = enemyAngle - playerRotRef.current * (180 / Math.PI);
              setDamageDirection(indicatorAngle);
              setTimeout(() => setDamageDirection(null), 800);

              // UPGRADE: Screen shake
              triggerScreenShake();

              if (newHp <= 0) {
                gameActiveRef.current = false; setPhase('gameover');
                try {
                  const prev = parseInt(localStorage.getItem('warzonedfps-hs') || '0', 10);
                  if (scoreRef.current > prev) localStorage.setItem('warzonedfps-hs', String(scoreRef.current));
                } catch { /* */ }
              }
            }
          }
        }
      }
      const alive = enemiesRef.current.filter(e => e.hp > 0);
      setEnemiesAlive(alive.length);
      if (alive.length === 0 && enemiesRef.current.length > 0) { waveTimerRef.current++; if (waveTimerRef.current > 40) { waveTimerRef.current = 0; setWaveAnnounce('WAVE COMPLETE! Prepare for next wave...');
          // AUTO-RELOAD: Refill all owned weapons ammo after wave complete
          const currentWep = WEAPONS[currentWeaponRef.current];
          ammoRef.current = currentWep.magSize;
          reserveAmmoRef.current = currentWep.reserveAmmo;
          setAmmo(currentWep.magSize); setReserveAmmo(currentWep.reserveAmmo);
          isReloadingRef.current = false; setIsReloading(false); setReloadProgress(0);
          // Refill ammo for all owned weapons
          for (const key of ownedWeaponsRef.current) {
            const w = WEAPONS[key];
            weaponAmmoState.current[key] = { mag: w.magSize, reserve: w.reserveAmmo };
          }
          if (soundRef.current) sfxPowerUp();
          setTimeout(() => spawnWave(), 1000); } }
      // Power-up collision
      powerUpsRef.current = powerUpsRef.current.filter(pu => {
        const d = Math.sqrt((pPos.x - pu.position.x) ** 2 + (pPos.z - pu.position.z) ** 2);
        if (d < 2) {
          if (pu.type === 'health') { const newHp = Math.min(maxHpRef.current, hpRef.current + 30); hpRef.current = newHp; setHp(newHp); }
          else if (pu.type === 'shield') { shieldRef.current = true; setShieldActive(true); setTimeout(() => { shieldRef.current = false; setShieldActive(false); }, 5000); }
          else if (pu.type === 'rapid') { rapidRef.current = true; setRapidFire(true); setTimeout(() => { rapidRef.current = false; setRapidFire(false); }, 6000); }
          else if (pu.type === 'money') { moneyRef.current += 25; setMoney(moneyRef.current); }
          if (soundRef.current) sfxPowerUp();
          return false;
        }
        return true;
      });
    }, 50);
    return () => { gameActiveRef.current = false; clearInterval(interval); };
  }, [phase, spawnWave, buildingBoxes, triggerScreenShake]);

  /* ── Handle shooting - UPGRADED: hit flash on enemy ── */
  const handleShoot = useCallback((origin: THREE.Vector3, direction: THREE.Vector3) => {
    if (!gameActiveRef.current || isReloadingRef.current) return;
    if (ammoRef.current <= 0) { if (soundRef.current) sfxEmpty(); startReload(); return; }
    const wep = WEAPONS[currentWeaponRef.current];
    ammoRef.current--; setAmmo(ammoRef.current);
    for (let p = 0; p < wep.pellets; p++) {
      const spreadDir = direction.clone();
      spreadDir.x += (Math.random() - 0.5) * wep.spread;
      spreadDir.y += (Math.random() - 0.5) * wep.spread;
      spreadDir.z += (Math.random() - 0.5) * wep.spread;
      spreadDir.normalize();
      const ray = new THREE.Raycaster(origin, spreadDir, 0.1, wep.range);
      let hitEnemy: EnemyData | null = null; let hitDist = Infinity;
      for (const e of enemiesRef.current) {
        if (e.hp <= 0) continue;
        const sphere = new THREE.Sphere(e.position.clone().setY(1), e.type === 'heavy' ? 1.5 : 0.8);
        const intersection = new THREE.Vector3();
        if (ray.ray.intersectSphere(sphere, intersection)) { const d = origin.distanceTo(intersection); if (d < hitDist) { hitDist = d; hitEnemy = e; } }
      }
      if (hitEnemy) {
        const dmg = rapidRef.current ? wep.damage * 1.5 : wep.damage;
        const enemyIdx = enemiesRef.current.findIndex(e => e.id === hitEnemy!.id);
        const newHp = hitEnemy.hp - dmg;
        // UPGRADE: Set lastHitTime for blood splatter / hit flash
        if (enemyIdx >= 0) enemiesRef.current[enemyIdx] = { ...hitEnemy, hp: newHp, lastHitTime: Date.now() };
        const markerId = nextMarkerId.current++;
        setHitMarkers(prev => [...prev, { id: markerId, position: hitEnemy.position.clone(), isKill: newHp <= 0 }]);
        setTimeout(() => setHitMarkers(prev => prev.filter(m => m.id !== markerId)), 500); // UPGRADE: longer for kill explosion
        if (newHp <= 0) {
          const moneyBonus = 1 + upgradeLevelsRef.current[2] * 0.3;
          const earnedMoney = Math.floor(hitEnemy.money * moneyBonus);
          scoreRef.current += hitEnemy.points; killsRef.current++; moneyRef.current += earnedMoney;
          setScore(scoreRef.current); setKills(killsRef.current); setMoney(moneyRef.current);
          setEnemiesAlive(enemiesRef.current.filter(e => e.hp > 0).length);
          if (soundRef.current) sfxKill();
          const feedId = nextKillFeedId.current++;
          const typeLabel = hitEnemy.type === 'heavy' ? 'Heavy' : hitEnemy.type === 'scout' ? 'Scout' : 'Soldier';
          setKillFeed(prev => [{ id: feedId, text: `${typeLabel} eliminated +$${earnedMoney}`, time: Date.now() }, ...prev.slice(0, 4)]);
          setTimeout(() => setKillFeed(prev => prev.filter(f => f.id !== feedId)), 3000);
          if (Math.random() < 0.3) {
            const types = ['health', 'shield', 'rapid', 'money'];
            powerUpsRef.current.push({ id: nextPowerUpId.current++, position: hitEnemy.position.clone(), type: types[Math.floor(Math.random() * types.length)] });
          }
        } else { if (soundRef.current) sfxHit(); }
      }
    }
    setMuzzleFlash(true); setRecoilTime(Date.now());
    if (soundRef.current) sfxShoot(currentWeaponRef.current);
    setTimeout(() => setMuzzleFlash(false), 60);
    if (ammoRef.current <= 0 && reserveAmmoRef.current > 0) setTimeout(() => startReload(), 300);
  }, [startReload]);

  const handlePositionUpdate = useCallback((pos: THREE.Vector3) => {
    playerPosRef.current = pos;
    // UPGRADE: Track player rotation for damage indicator
    const cam = document.querySelector('canvas');
    if (cam) {
      // Get player Y rotation from the pointer lock controls
      // We'll compute it from the position delta or just track mouse movement
    }
  }, []);

  // UPGRADE: Track player rotation for damage indicator
  useEffect(() => {
    if (phase !== 'playing') return;
    const onMouseMove = (e: MouseEvent) => {
      playerRotRef.current -= e.movementX * 0.002;
    };
    document.addEventListener('mousemove', onMouseMove);
    return () => document.removeEventListener('mousemove', onMouseMove);
  }, [phase]);

  const buyWeapon = useCallback((key: string) => {
    const wep = WEAPONS[key];
    if (moneyRef.current < wep.price || ownedWeapons.has(key)) return;
    moneyRef.current -= wep.price; setMoney(moneyRef.current);
    const newOwned = new Set(ownedWeapons); newOwned.add(key); setOwnedWeapons(newOwned);
    weaponAmmoState.current[key] = { mag: wep.magSize, reserve: wep.reserveAmmo };
    if (soundRef.current) sfxBuy();
  }, [ownedWeapons]);

  const buyUpgrade = useCallback((idx: number) => {
    const upg = UPGRADES[idx];
    const level = upgradeLevelsRef.current[idx];
    if (level >= upg.maxLevel) return;
    const cost = upg.price * (level + 1);
    if (moneyRef.current < cost) return;
    moneyRef.current -= cost; setMoney(moneyRef.current);
    const newLevels = [...upgradeLevelsRef.current]; newLevels[idx]++; upgradeLevelsRef.current = newLevels; setUpgradeLevels(newLevels);
    if (idx === 0) { const newMax = 100 + newLevels[0] * 20; maxHpRef.current = newMax; setMaxHp(newMax); hpRef.current = Math.min(hpRef.current + 20, newMax); setHp(hpRef.current); }
    if (soundRef.current) sfxBuy();
  }, []);

  const startGame = useCallback(() => {
    enemiesRef.current = []; powerUpsRef.current = [];
    nextEnemyId.current = 0; nextPowerUpId.current = 0; nextMarkerId.current = 0; nextKillFeedId.current = 0; nextBulletId.current = 0;
    waveTimerRef.current = 0; hpRef.current = 100; maxHpRef.current = 100; scoreRef.current = 0; waveRef.current = 0;
    killsRef.current = 0; moneyRef.current = 0; shieldRef.current = false; rapidRef.current = false; lastDamageRef.current = 0;
    currentWeaponRef.current = 'pistol'; ammoRef.current = 12; reserveAmmoRef.current = 72; isReloadingRef.current = false;
    playerRotRef.current = 0;
    setHp(100); setMaxHp(100); setScore(0); setWave(0); setKills(0); setMoney(0); setEnemiesAlive(0);
    setShieldActive(false); setRapidFire(false); setCurrentWeapon('pistol'); setAmmo(12); setReserveAmmo(72);
    setIsReloading(false); setReloadProgress(0); setShopOpen(false); setUpgradeLevels([0, 0, 0, 0]);
    upgradeLevelsRef.current = [0, 0, 0, 0]; setOwnedWeapons(new Set(['pistol']));
    weaponAmmoState.current = { pistol: { mag: 12, reserve: 72 } };
    setHitMarkers([]); setKillFeed([]); setEnemyBullets([]);
    setDamageDirection(null); setShakeOffset(new THREE.Vector3());
    setPhase('playing');
    setTimeout(() => spawnWave(), 1500);
  }, [spawnWave]);

  const highScore = useMemo(() => {
    if (typeof window !== 'undefined') { try { return parseInt(localStorage.getItem('warzonedfps-hs') || '0', 10); } catch { /* */ } }
    return 0;
  }, [phase]);

  const wep = WEAPONS[currentWeapon];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black select-none">
      <Canvas shadows camera={{ fov: 75, near: 0.1, far: 300, position: [0, PLAYER_HEIGHT, 0] }} style={{ width: '100%', height: '100%' }}>
        <GameScene
          gameState={phase} onShoot={handleShoot} onPositionUpdate={handlePositionUpdate}
          buildings={buildings} muzzleFlash={muzzleFlash} soundOn={soundOn}
          currentWeapon={currentWeapon} ammo={ammo} isReloading={isReloading}
          recoilTime={recoilTime} upgradeLevels={upgradeLevels} shakeOffset={shakeOffset}
        />
        {phase === 'playing' && renderEnemies.map((e) => (
          <EnemyModel key={e.id} data={e} playerPos={playerPosRef.current} onEnemyShoot={() => {}} />
        ))}
        {phase === 'playing' && renderPowerUps.map((pu) => (
          <PowerUpModel key={pu.id} position={pu.position} type={pu.type} />
        ))}
        {phase === 'playing' && hitMarkers.map((hm) => (
          <HitMarker key={hm.id} position={hm.position} isKill={hm.isKill} />
        ))}
        {phase === 'playing' && enemyBullets.map((b) => (
          <EnemyBullet key={b.id} start={b.start} end={b.end} />
        ))}
      </Canvas>

      {/* HUD */}
      {phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-20">
          {/* Crosshair */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="relative h-10 w-10">
              <div className="absolute left-1/2 top-0 h-4 w-0.5 -translate-x-1/2 bg-white/80" />
              <div className="absolute bottom-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-white/80" />
              <div className="absolute left-0 top-1/2 h-0.5 w-4 -translate-y-1/2 bg-white/80" />
              <div className="absolute right-0 top-1/2 h-0.5 w-4 -translate-y-1/2 bg-white/80" />
              <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500/70" />
            </div>
          </div>
          {damageFlash && <div className="absolute inset-0 border-4 border-red-500/50 bg-red-900/20" />}
          {/* UPGRADE: Damage direction indicator */}
          <DamageIndicator angle={damageDirection} />
          {isReloading && (
            <div className="absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2">
              <div className="rounded-lg border border-white/20 bg-black/60 px-4 py-2 backdrop-blur-sm">
                <p className="mb-1 text-center text-xs text-white/60">RELOADING</p>
                <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${reloadProgress * 100}%` }} />
                </div>
              </div>
            </div>
          )}
          <AnimatePresence>
            {waveAnnounce && (
              <motion.div initial={{ opacity: 0, scale: 0.5 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.5 }}
                className="absolute left-1/2 top-1/3 -translate-x-1/2 -translate-y-1/2 text-center">
                <p className="text-6xl font-black text-red-500 drop-shadow-lg">{waveAnnounce}</p>
                <p className="mt-2 text-sm text-white/50">Eliminate all enemies!</p>
              </motion.div>
            )}
          </AnimatePresence>
          {/* Kill feed */}
          <div className="absolute right-4 top-4 space-y-1">
            {killFeed.map((f) => (
              <motion.div key={f.id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
                className="rounded border border-white/10 bg-black/50 px-3 py-1 text-xs text-white/70 backdrop-blur-sm">
                {f.text}
              </motion.div>
            ))}
          </div>
          {/* UPGRADE: Minimap */}
          <div className="absolute left-4 bottom-24">
            <Minimap playerPos={playerPosRef.current} enemies={renderEnemies} buildings={buildings} playerRotation={playerRotRef.current} />
          </div>
          {/* Bottom HUD */}
          <div className="absolute bottom-0 left-0 right-0">
            <div className="flex items-center justify-between border-t border-white/5 bg-gradient-to-t from-black/80 to-transparent px-4 pt-2 pb-3">
              {/* Left: HP */}
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-white/10 bg-black/60 px-4 py-2 backdrop-blur-md">
                  <div className="mb-1 flex items-center gap-2">
                    <Heart className={`h-4 w-4 ${hp > maxHp * 0.5 ? 'text-green-400' : hp > maxHp * 0.25 ? 'text-yellow-400' : 'text-red-400'}`} />
                    <span className="text-[10px] text-white/50">HP</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Progress value={(hp / maxHp) * 100} className="h-2.5 w-28 bg-white/10" />
                    <span className={`text-xs font-bold ${hp > maxHp * 0.5 ? 'text-green-400' : hp > maxHp * 0.25 ? 'text-yellow-400' : 'text-red-400'}`}>{hp}/{maxHp}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1">
                  {shieldActive && <Badge className="border-blue-500/30 bg-blue-500/20 text-blue-300 backdrop-blur-md"><Shield className="mr-1 h-3 w-3" /> SHIELD</Badge>}
                  {rapidFire && <Badge className="border-amber-500/30 bg-amber-500/20 text-amber-300 backdrop-blur-md"><Zap className="mr-1 h-3 w-3" /> RAPID</Badge>}
                </div>
              </div>
              {/* Center: Weapon */}
              <div className="flex flex-col items-center">
                <div className="rounded-xl border border-cyan-500/20 bg-black/60 px-5 py-2 backdrop-blur-md">
                  <div className="flex items-center gap-3">
                    <div>
                      <p className="text-[10px] text-white/40">{wep.name.toUpperCase()}</p>
                      <div className="flex items-baseline gap-1">
                        <span className={`text-2xl font-black ${ammo <= wep.magSize * 0.25 ? 'text-red-400' : 'text-white'}`}>{ammo}</span>
                        <span className="text-sm text-white/30">/ {reserveAmmo}</span>
                      </div>
                    </div>
                    <div className="h-8 w-px bg-white/10" />
                    <div className="text-center">
                      <p className="text-[10px] text-white/40">DMG</p>
                      <p className="text-sm font-bold text-orange-400">{wep.damage}{wep.pellets > 1 ? `x${wep.pellets}` : ''}</p>
                    </div>
                  </div>
                </div>
                <div className="mt-1 flex gap-1.5">
                  {WEAPON_KEYS.map((key) => (
                    <div key={key} className={`h-1.5 w-8 rounded-full ${ownedWeapons.has(key) ? (key === currentWeapon ? 'bg-cyan-400' : 'bg-white/20') : 'bg-white/5'}`} />
                  ))}
                </div>
              </div>
              {/* Right: Stats */}
              <div className="rounded-xl border border-white/10 bg-black/60 px-4 py-2 backdrop-blur-md">
                <div className="flex items-center gap-4">
                  <div className="text-center"><p className="text-[10px] text-white/40">MONEY</p><p className="text-base font-bold text-yellow-400">${money}</p></div>
                  <div className="text-center"><p className="text-[10px] text-white/40">SCORE</p><p className="text-base font-bold text-cyan-400">{score}</p></div>
                  <div className="text-center"><p className="text-[10px] text-white/40">KILLS</p><p className="text-base font-bold text-red-400">{kills}</p></div>
                  <div className="text-center"><p className="text-[10px] text-white/40">WAVE</p><p className="text-base font-bold text-orange-400">{wave}</p></div>
                </div>
              </div>
            </div>
          </div>
          {/* Top-left buttons */}
          <div className="absolute left-4 top-4 flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSoundOn(!soundOn)} className="pointer-events-auto h-8 w-8 p-0 text-white/30 hover:text-white/70">
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShopOpen(!shopOpen)} className="pointer-events-auto h-8 gap-1 px-3 text-white/30 hover:text-yellow-400/70">
              <ShoppingCart className="h-4 w-4" /><span className="text-xs">SHOP [B]</span>
            </Button>
          </div>
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 text-center">
            <p className="text-[9px] text-white/15">WASD Move | Mouse Aim | Click Shoot | R Reload | 1-4 Switch | B Shop | K Show Cursor | Shift Sprint</p>
          </div>
        </div>
      )}

      {/* SHOP */}
      {phase === 'playing' && shopOpen && (
        <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-[600px] max-h-[80vh] overflow-y-auto rounded-2xl border border-white/10 bg-gray-900/95 p-6 shadow-2xl custom-scrollbar">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2"><ShoppingCart className="h-5 w-5 text-yellow-400" /><h2 className="text-xl font-bold text-white">ARMORY</h2></div>
              <div className="flex items-center gap-2"><CircleDollarSign className="h-4 w-4 text-yellow-400" /><span className="text-lg font-bold text-yellow-400">${money}</span></div>
            </div>
            <div className="mb-6">
              <h3 className="mb-2 text-sm font-semibold text-white/50">WEAPONS</h3>
              <div className="grid grid-cols-2 gap-2">
                {WEAPON_KEYS.map((key) => {
                  const w = WEAPONS[key]; const owned = ownedWeapons.has(key); const active = key === currentWeapon; const canBuy = !owned && money >= w.price;
                  return (
                    <div key={key} className={`rounded-lg border p-3 ${active ? 'border-cyan-500/50 bg-cyan-900/20' : owned ? 'border-green-500/20 bg-green-900/10' : 'border-white/10 bg-white/5'}`}>
                      <div className="flex items-center justify-between">
                        <div><p className="text-sm font-bold text-white">{w.name}</p><p className="text-[10px] text-white/40">DMG: {w.damage}{w.pellets > 1 ? `x${w.pellets}` : ''} | MAG: {w.magSize} | {Math.round(60000 / w.fireRate)}rpm</p></div>
                        {owned ? (active ? <Badge className="bg-cyan-500/20 text-cyan-300 text-[10px]">EQUIPPED</Badge> : <Badge className="bg-green-500/20 text-green-300 text-[10px]">OWNED</Badge>)
                          : <Button size="sm" variant={canBuy ? 'default' : 'ghost'} className="text-[10px] h-6" disabled={!canBuy} onClick={() => buyWeapon(key)}>${w.price}</Button>}
                      </div>
                      {owned && !active && <Button size="sm" variant="outline" className="mt-1 h-5 w-full text-[9px] border-white/10" onClick={() => switchWeapon(key)}>Equip</Button>}
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-white/50">UPGRADES</h3>
              <div className="space-y-2">
                {UPGRADES.map((upg, idx) => {
                  const level = upgradeLevels[idx]; const maxed = level >= upg.maxLevel; const cost = upg.price * (level + 1); const canBuy = !maxed && money >= cost;
                  return (
                    <div key={idx} className="flex items-center justify-between rounded-lg border border-white/10 bg-white/5 p-3">
                      <div className="flex items-center gap-3">
                        <span className="text-lg">{upg.icon}</span>
                        <div><p className="text-sm font-medium text-white">{upg.name} <span className="text-[10px] text-white/30">Lv.{level}/{upg.maxLevel}</span></p><p className="text-[10px] text-white/40">{upg.description}</p></div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex gap-0.5">{Array.from({ length: upg.maxLevel }).map((_, l) => (<div key={l} className={`h-1.5 w-3 rounded-full ${l < level ? 'bg-cyan-400' : 'bg-white/10'}`} />))}</div>
                        {maxed ? <Badge className="bg-green-500/20 text-green-300 text-[9px]">MAX</Badge> : <Button size="sm" variant={canBuy ? 'default' : 'ghost'} className="text-[10px] h-6" disabled={!canBuy} onClick={() => buyUpgrade(idx)}>${cost}</Button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <Button className="mt-4 w-full" variant="outline" onClick={() => setShopOpen(false)}>Close [B]</Button>
          </div>
        </div>
      )}

      {/* MENU */}
      {phase === 'menu' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-b from-gray-900 via-gray-800 to-black">
          <div className="text-center">
            <motion.div initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
              <h1 className="mb-2 text-7xl font-black tracking-wider"><span className="bg-gradient-to-r from-red-500 via-orange-500 to-yellow-500 bg-clip-text text-transparent">WAR ZONE</span></h1>
              <p className="mb-8 text-xl font-light tracking-[0.3em] text-white/40">FIRST PERSON SHOOTER</p>
            </motion.div>
            {highScore > 0 && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}><Badge className="mb-6 border-yellow-500/30 bg-yellow-500/10 px-4 py-1 text-yellow-400"><Trophy className="mr-2 h-4 w-4" /> HIGH SCORE: {highScore}</Badge></motion.div>}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
              <Card className="mb-8 border-white/5 bg-white/5 backdrop-blur-md"><CardContent className="grid grid-cols-2 gap-x-8 gap-y-2 p-5 text-sm text-white/50">
                <p>WASD - Move</p><p>Mouse - Aim/Look</p><p>Left Click - Shoot</p><p>Shift - Sprint</p><p>R - Reload</p><p>1-4 - Switch Weapon</p><p>B - Open Shop</p><p>K - Show Cursor</p>
              </CardContent></Card>
            </motion.div>
            <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8 }}>
              <Button onClick={startGame} className="h-14 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 px-12 text-lg font-bold text-white shadow-lg shadow-red-900/30 hover:from-red-500 hover:to-orange-500">
                <Crosshair className="mr-2 h-5 w-5" /> START BATTLE
              </Button>
            </motion.div>
          </div>
        </div>
      )}

      {/* GAME OVER */}
      {phase === 'gameover' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 backdrop-blur-md">
          <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
            <Skull className="mx-auto mb-4 h-16 w-16 text-red-500" />
            <h2 className="mb-2 text-5xl font-black text-red-500">K.I.A.</h2>
            <p className="mb-6 text-white/40">You have been eliminated</p>
            <div className="mb-6 grid grid-cols-2 gap-4">
              <Card className="border-white/5 bg-white/5"><CardContent className="p-4"><p className="text-xs text-white/40">SCORE</p><p className="text-2xl font-bold text-cyan-400">{score}</p></CardContent></Card>
              <Card className="border-white/5 bg-white/5"><CardContent className="p-4"><p className="text-xs text-white/40">MONEY</p><p className="text-2xl font-bold text-yellow-400">${money}</p></CardContent></Card>
              <Card className="border-white/5 bg-white/5"><CardContent className="p-4"><p className="text-xs text-white/40">WAVE</p><p className="text-2xl font-bold text-orange-400">{wave}</p></CardContent></Card>
              <Card className="border-white/5 bg-white/5"><CardContent className="p-4"><p className="text-xs text-white/40">KILLS</p><p className="text-2xl font-bold text-red-400">{kills}</p></CardContent></Card>
            </div>
            {score >= highScore && score > 0 && <motion.div animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 1.5 }}><Badge className="mb-4 border-yellow-500/30 bg-yellow-500/10 px-4 py-1 text-yellow-400"><Trophy className="mr-1 h-4 w-4" /> NEW HIGH SCORE!</Badge></motion.div>}
            <Button onClick={startGame} className="h-12 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 px-8 text-lg font-bold text-white hover:from-red-500 hover:to-orange-500">
              <Crosshair className="mr-2 h-4 w-4" /> FIGHT AGAIN
            </Button>
          </motion.div>
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   CLIENT-ONLY WRAPPER (prevents hydration mismatch)
   ═══════════════════════════════════════════ */
import dynamic from 'next/dynamic';
export default dynamic(() => Promise.resolve(WarZoneFPSGame), { ssr: false });
