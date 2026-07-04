import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

/**
 * HeroConstellation — the landing-page signature.
 *
 * A drifting network of "voice" nodes. Bright pulses travel along the edges,
 * always trending inward toward a single glowing core: the literal shape of the
 * product — many voices distilled into one AI summary.
 *
 * Mounted only on desktop with motion enabled (see Landing.tsx). Lazy-loaded so
 * Three.js never touches first paint.
 */

const COL_OUTER = new THREE.Color("#6d5cf0"); // violet — distant voices
const COL_INNER = new THREE.Color("#e879f9"); // pink — near the summary core
const COL_PULSE = new THREE.Color("#c4b5fd");

const NODE_COUNT = 130;
const EDGES_PER_NODE = 2;
const PULSE_COUNT = 64;

function makeDotTexture(): THREE.Texture {
  const s = 64;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.7)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

interface Edge {
  ax: number; ay: number; az: number; // outer endpoint
  bx: number; by: number; bz: number; // inner endpoint (closer to core)
}

function Scene() {
  const groupRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Points>(null);
  const coreRef = useRef<THREE.Sprite>(null);
  const pointer = useRef({ x: 0, y: 0 });

  const dot = useMemo(makeDotTexture, []);

  // --- Build the network once -------------------------------------------------
  const built = useMemo(() => {
    const positions = new Float32Array(NODE_COUNT * 3);
    const colors = new Float32Array(NODE_COUNT * 3);
    const nodes: THREE.Vector3[] = [];

    for (let i = 0; i < NODE_COUNT; i++) {
      // flattened ellipsoid, sparser near the very center (the core's space)
      const r = 0.35 + Math.pow(Math.random(), 0.6) * 0.65;
      const v = new THREE.Vector3(
        (Math.random() * 2 - 1) * 6.6 * r,
        (Math.random() * 2 - 1) * 3.5 * r,
        (Math.random() * 2 - 1) * 2.4 * r
      );
      nodes.push(v);
      positions.set([v.x, v.y, v.z], i * 3);

      const t = THREE.MathUtils.clamp(v.length() / 7, 0, 1);
      const col = COL_INNER.clone().lerp(COL_OUTER, t);
      colors.set([col.r, col.g, col.b], i * 3);
    }

    // nearest-neighbour edges → constellation mesh
    const edges: Edge[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < NODE_COUNT; i++) {
      const ni = nodes[i]!;
      const dists = nodes
        .map((n, j) => ({ j, d: ni.distanceToSquared(n) }))
        .filter((o) => o.j !== i)
        .sort((a, b) => a.d - b.d)
        .slice(0, EDGES_PER_NODE);
      for (const { j } of dists) {
        const nj = nodes[j]!;
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // orient so a=outer, b=inner (toward core) → pulses flow inward
        const [a, b] = ni.length() >= nj.length() ? [ni, nj] : [nj, ni];
        edges.push({ ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z });
      }
    }

    const linePositions = new Float32Array(edges.length * 6);
    edges.forEach((e, k) => {
      linePositions.set([e.ax, e.ay, e.az, e.bx, e.by, e.bz], k * 6);
    });

    return { positions, colors, edges, linePositions };
  }, []);

  // --- Pulse state ------------------------------------------------------------
  const pulse = useMemo(() => {
    const edge = new Int32Array(PULSE_COUNT);
    const t = new Float32Array(PULSE_COUNT);
    const speed = new Float32Array(PULSE_COUNT);
    const positions = new Float32Array(PULSE_COUNT * 3);
    for (let i = 0; i < PULSE_COUNT; i++) {
      edge[i] = Math.floor(Math.random() * built.edges.length);
      t[i] = Math.random();
      speed[i] = 0.18 + Math.random() * 0.4;
    }
    return { edge, t, speed, positions };
  }, [built]);

  // --- Pointer parallax -------------------------------------------------------
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame((state, delta) => {
    const d = Math.min(delta, 0.05); // clamp after tab-switch stalls

    if (groupRef.current) {
      groupRef.current.rotation.y += d * 0.045;
      // ease toward the cursor for a gentle parallax tilt
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        pointer.current.y * 0.18,
        0.04
      );
      groupRef.current.position.x = THREE.MathUtils.lerp(
        groupRef.current.position.x,
        pointer.current.x * 0.6,
        0.04
      );
    }

    // advance pulses along their edge, recycle when they reach the core side
    const { edge, t, speed, positions } = pulse;
    for (let i = 0; i < PULSE_COUNT; i++) {
      let k = (t[i]! += speed[i]! * d);
      if (k >= 1) {
        k = t[i] = 0;
        edge[i] = Math.floor(Math.random() * built.edges.length);
        speed[i] = 0.18 + Math.random() * 0.4;
      }
      const e = built.edges[edge[i]!]!;
      positions[i * 3] = e.ax + (e.bx - e.ax) * k;
      positions[i * 3 + 1] = e.ay + (e.by - e.ay) * k;
      positions[i * 3 + 2] = e.az + (e.bz - e.az) * k;
    }
    if (pulseRef.current) {
      const attr = pulseRef.current.geometry.getAttribute("position") as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }

    if (coreRef.current) {
      const s = 2.6 + Math.sin(state.clock.elapsedTime * 1.6) * 0.18;
      coreRef.current.scale.setScalar(s);
    }
  });

  return (
    <group ref={groupRef}>
      {/* edges */}
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[built.linePositions, 3]}
          />
        </bufferGeometry>
        <lineBasicMaterial
          color="#6d5cf0"
          transparent
          opacity={0.13}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>

      {/* voice nodes */}
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[built.positions, 3]} />
          <bufferAttribute attach="attributes-color" args={[built.colors, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={0.16}
          sizeAttenuation
          vertexColors
          map={dot}
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* travelling pulses */}
      <points ref={pulseRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[pulse.positions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={0.13}
          sizeAttenuation
          color={COL_PULSE}
          map={dot}
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* summary core */}
      <sprite ref={coreRef}>
        <spriteMaterial
          map={dot}
          color="#d8b4fe"
          transparent
          opacity={0.85}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </sprite>
    </group>
  );
}

export default function HeroConstellation() {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 11], fov: 55 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Scene />
    </Canvas>
  );
}
