import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import * as THREE from 'three';

// World units are metres. Floor top is y = 0, baseline at z = -7.6, rim centre below.
const RIM = new THREE.Vector3(0, 3.05, -6.0);

// Each experience picks one of these. spot = [x, z] on the court.
export const SHOTS = {
  ft: { name: 'Free throw', spot: [0, -1.6], apex: 1.2, jump: 0.15 },
  top3: { name: 'Top of the key', spot: [0, 1.0], apex: 2.0, jump: 0.35 },
  corner3: { name: 'Corner three', spot: [-6.4, -5.5], apex: 1.8, jump: 0.35 },
  wing3: { name: 'Wing three', spot: [5.1, -1.3], apex: 1.9, jump: 0.35 },
  elbow: { name: 'Elbow jumper', spot: [2.4, -1.9], apex: 1.5, jump: 0.45 },
  layup: { name: 'Layup', spot: [1.0, -4.6], apex: 0.45, jump: 0.75 },
  wingL: { name: 'Left wing', spot: [-4.6, -2.2], apex: 1.7, jump: 0.35 },
};

export const shotDistance = (key) => {
  const [x, z] = SHOTS[key].spot;
  return Math.hypot(x - RIM.x, z - RIM.z);
};

const C = {
  base: '#141418',
  wood: '#c48d5a',
  woodSide: '#7d5130',
  plank: '#a8744a',
  line: '#f3ece0',
  paint: '#6b2f27',
  steel: '#3a3a49',
  board: '#e9e9ec',
  jersey: '#e4e4e6',
  trim: '#5865f2',
  shorts: '#23242e',
  skin: '#8a5a3c',
  shoe: '#f3f3f3',
  ball: '#e8742a',
  rim: '#ff5a1f',
};

// Shot timeline (seconds within one loop).
const DRIB = 1.0; // one full dribble period, so the loop starts and ends at the same pose
const GATHER = 0.35;
const RISE = 0.3;
const REL = DRIB + GATHER + RISE;
const FALL = Math.sqrt((2 * (RIM.y - 0.12)) / 9.8); // free fall from rim to floor
const POST = FALL + 1.2; // fall + bounce back to the shooter

const DOWN = new THREE.Vector3(0, -1, 0);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const ease = (u) => u * u * (3 - 2 * u);
const clamp01 = (u) => Math.min(1, Math.max(0, u));
const lerp = (a, b, u) => a + (b - a) * u;

const dribbleBall = (t) => new THREE.Vector3(0.32, 0.13 + 0.8 * Math.abs(Math.cos(2 * Math.PI * t)), 0.38);

function Line({ x, z, w, d }) {
  return (
    <mesh position={[x, 0.004, z]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={C.line} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

function Arc({ x, z, r, start, length, width = 0.05 }) {
  return (
    <mesh position={[x, 0.005, z]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r - width / 2, r + width / 2, 96, 1, start, length]} />
      <meshStandardMaterial color={C.line} polygonOffset polygonOffsetFactor={-3} />
    </mesh>
  );
}

function Court() {
  const planks = useMemo(() => {
    const pts = [];
    for (let x = -7.5 + 0.45; x < 7.5; x += 0.45) pts.push(x, 0.002, -7.9, x, 0.002, 3.4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);

  // Three-point arc meets the corner lines where |x| = 6.6.
  const cut = Math.asin(Math.sqrt(6.75 ** 2 - 6.6 ** 2) / 6.75);
  const cornerZ = RIM.z + Math.sqrt(6.75 ** 2 - 6.6 ** 2);

  return (
    <group>
      {/* plinth + hardwood slab */}
      <mesh position={[0, -0.55, -2.25]} receiveShadow>
        <boxGeometry args={[16.4, 0.5, 12.3]} />
        <meshStandardMaterial color={C.base} />
        <Edges color="#2a2a33" />
      </mesh>
      <mesh position={[0, -0.15, -2.25]} receiveShadow>
        <boxGeometry args={[15.4, 0.3, 11.3]} />
        <meshStandardMaterial color={C.woodSide} />
      </mesh>
      <mesh position={[0, 0, -2.25]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[15.4, 11.3]} />
        <meshStandardMaterial color={C.wood} />
      </mesh>
      <lineSegments geometry={planks}>
        <lineBasicMaterial color={C.plank} transparent opacity={0.55} />
      </lineSegments>

      {/* painted key */}
      <mesh position={[0, 0.003, -4.7]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[4.9, 5.8]} />
        <meshStandardMaterial color={C.paint} polygonOffset polygonOffsetFactor={-1} />
      </mesh>

      {/* boundary + key lines */}
      <Line x={0} z={-7.6} w={15} d={0.05} />
      <Line x={-7.5} z={-2.25} w={0.05} d={10.7} />
      <Line x={7.5} z={-2.25} w={0.05} d={10.7} />
      <Line x={0} z={3.1} w={15} d={0.05} />
      <Line x={-2.45} z={-4.7} w={0.05} d={5.8} />
      <Line x={2.45} z={-4.7} w={0.05} d={5.8} />
      <Line x={0} z={-1.8} w={4.9} d={0.05} />
      <Arc x={0} z={-1.8} r={1.8} start={Math.PI} length={Math.PI} />
      <Arc x={0} z={3.1} r={1.8} start={0} length={Math.PI} />
      <Arc x={RIM.x} z={RIM.z} r={1.25} start={Math.PI} length={Math.PI} />

      {/* three-point line */}
      <Line x={-6.6} z={(-7.6 + cornerZ) / 2} w={0.05} d={cornerZ + 7.6} />
      <Line x={6.6} z={(-7.6 + cornerZ) / 2} w={0.05} d={cornerZ + 7.6} />
      <Arc x={RIM.x} z={RIM.z} r={6.75} start={Math.PI + cut} length={Math.PI - 2 * cut} />

      {/* hash marks along the key */}
      {[-6.6, -5.7, -4.8, -3.9].map((z) => (
        <group key={z}>
          <Line x={-2.6} z={z} w={0.25} d={0.05} />
          <Line x={2.6} z={z} w={0.25} d={0.05} />
        </group>
      ))}
    </group>
  );
}

function Hoop({ netRef }) {
  const netGeo = useMemo(() => new THREE.CylinderGeometry(0.23, 0.13, 0.42, 12, 3, true), []);
  return (
    <group>
      {/* pole base pad, pole, arm */}
      <mesh position={[0, 0.35, -8.35]} castShadow>
        <boxGeometry args={[0.9, 0.7, 0.9]} />
        <meshStandardMaterial color={C.steel} />
        <Edges color="#55556a" />
      </mesh>
      <mesh position={[0, 2.0, -8.35]} castShadow>
        <boxGeometry args={[0.18, 3.3, 0.18]} />
        <meshStandardMaterial color={C.steel} />
      </mesh>
      <mesh position={[0, 3.55, -7.4]} castShadow>
        <boxGeometry args={[0.12, 0.12, 2.0]} />
        <meshStandardMaterial color={C.steel} />
      </mesh>
      <mesh position={[0, 3.2, -7.35]} rotation-x={-0.55} castShadow>
        <boxGeometry args={[0.06, 0.06, 1.95]} />
        <meshStandardMaterial color={C.steel} />
      </mesh>

      {/* backboard with shooter's square */}
      <mesh position={[0, 3.42, -6.4]} castShadow>
        <boxGeometry args={[1.8, 1.05, 0.05]} />
        <meshStandardMaterial color={C.board} transparent opacity={0.85} />
        <Edges color="#1c1c21" />
      </mesh>
      <mesh position={[0, 3.3, -6.37]}>
        <boxGeometry args={[0.59, 0.45, 0.01]} />
        <meshBasicMaterial visible={false} />
        <Edges color={C.rim} />
      </mesh>

      {/* bracket, rim, net */}
      <mesh position={[0, 3.03, -6.3]}>
        <boxGeometry args={[0.2, 0.06, 0.12]} />
        <meshStandardMaterial color={C.rim} />
      </mesh>
      <mesh position={RIM} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[0.23, 0.018, 8, 32]} />
        <meshStandardMaterial color={C.rim} emissive={C.rim} emissiveIntensity={0.25} />
      </mesh>
      <mesh ref={netRef} geometry={netGeo} position={[RIM.x, RIM.y - 0.21, RIM.z]}>
        <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

const Limb = ({ len, r, color, children }) => (
  <>
    <mesh position={[0, -len / 2, 0]} castShadow>
      <capsuleGeometry args={[r, len - 2 * r, 4, 10]} />
      <meshStandardMaterial color={color} />
    </mesh>
    {children}
  </>
);

function Player({ shot }) {
  const root = useRef();
  const body = useRef();
  const armL = useRef();
  const armR = useRef();
  const thighL = useRef();
  const thighR = useRef();
  const shinL = useRef();
  const shinR = useRef();
  const ball = useRef();
  const net = useRef();

  const [sx, sz] = SHOTS[shot].spot;
  const s = useRef({ t: 0, shot, pos: new THREE.Vector3(sx, 0, sz), yaw: 0, walk: 0, R: null });

  const pointArm = (arm, side, target, bodyY) => {
    // Shoulder is in body space; aim the arm (which hangs along -y) at the hand target.
    tmp.set(side * 0.22, 1.45, 0);
    tmp2.copy(target).sub(new THREE.Vector3(0, bodyY, 0)).sub(tmp);
    arm.current.quaternion.setFromUnitVectors(DOWN, tmp2.normalize());
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const st = s.current;
    const total = () => REL + 0.7 + shotDistance(st.shot) * 0.05 + POST;

    // Only switch shots while the ball is in hand, so it never teleports mid-flight.
    if (st.t < DRIB) st.shot = shot;
    const cfg = SHOTS[st.shot];
    const tf = 0.7 + shotDistance(st.shot) * 0.05;

    // Walk to the spot (dribbling the whole way).
    tmp.set(cfg.spot[0], 0, cfg.spot[1]).sub(st.pos);
    const dist = tmp.length();
    const moving = dist > 0.08;
    if (moving) {
      const step = Math.min(dist, 3.2 * dt);
      st.pos.addScaledVector(tmp.normalize(), step);
      st.walk += dt * 9;
      if (st.t > DRIB - 0.05) st.t -= 1; // stay in the dribble, period 1 s keeps it seamless
    } else {
      st.walk *= 0.9;
    }

    st.t += dt;
    if (st.t >= total()) {
      st.t = 0;
      st.R = null;
    }
    const t = st.t;

    const yaw = Math.atan2(RIM.x - st.pos.x, RIM.z - st.pos.z);
    st.yaw += (((yaw - st.yaw + Math.PI) % (2 * Math.PI)) - Math.PI) * (1 - Math.exp(-6 * dt));
    root.current.position.copy(st.pos);
    root.current.rotation.y = st.yaw;

    // Crouch, then jump.
    const crouch = Math.sin(Math.PI * clamp01((t - DRIB) / (GATHER + RISE))) * 0.55;
    const jt = clamp01((t - (DRIB + GATHER)) / 0.6);
    const jumpY = cfg.jump * Math.sin(Math.PI * jt);
    const bodyY = -0.94 * (1 - Math.cos(crouch)) + jumpY;
    body.current.position.y = bodyY;

    const swing = moving ? Math.sin(st.walk) * 0.55 : 0;
    thighL.current.rotation.x = -crouch + swing;
    thighR.current.rotation.x = -crouch - swing;
    shinL.current.rotation.x = 2 * crouch + Math.max(0, swing) * 0.6;
    shinR.current.rotation.x = 2 * crouch + Math.max(0, -swing) * 0.6;

    // Ball and hands, in player-root space.
    const neutralR = new THREE.Vector3(0.3, 0.75 + bodyY, 0.1);
    const neutralL = new THREE.Vector3(-0.3, 0.75 + bodyY, 0.1);
    const chest = new THREE.Vector3(0.1, 1.2 + bodyY, 0.35);
    const top = new THREE.Vector3(0.12, 2.2 + bodyY, 0.25);
    let ballLocal = null;
    let handR;
    let handL;

    if (t < DRIB) {
      ballLocal = dribbleBall(t);
      handR = new THREE.Vector3(0.32, Math.max(0.7, ballLocal.y + 0.12), 0.38);
      handL = new THREE.Vector3(-0.4, 1.05, 0.45);
    } else if (t < REL) {
      const g = t < DRIB + GATHER;
      ballLocal = g
        ? dribbleBall(DRIB).lerp(chest, ease((t - DRIB) / GATHER))
        : chest.clone().lerp(top, ease((t - DRIB - GATHER) / RISE));
      handR = ballLocal.clone().add(new THREE.Vector3(0.02, -0.1, -0.04));
      handL = ballLocal.clone().add(new THREE.Vector3(-0.15, 0, -0.02));
    } else {
      const follow = ease(clamp01((t - REL - 0.4) / 0.6));
      const reach = ease(clamp01((t - (total() - 0.4)) / 0.4));
      const up = top.clone().add(new THREE.Vector3(0, 0, 0.15));
      handR = up.clone().lerp(neutralR, follow).lerp(new THREE.Vector3(0.32, 0.93, 0.38), reach);
      handL = up.clone().add(new THREE.Vector3(-0.2, -0.1, 0)).lerp(neutralL, follow);
    }
    pointArm(armR, 1, handR, bodyY);
    pointArm(armL, -1, handL, bodyY);

    root.current.updateMatrixWorld();
    if (ballLocal) {
      ball.current.position.copy(root.current.localToWorld(ballLocal));
    } else {
      if (!st.R) st.R = root.current.localToWorld(top.clone());
      const R = st.R;
      const u = (t - REL) / tf;
      if (u <= 1) {
        // Release -> rim on a parabola.
        ball.current.position.lerpVectors(R, RIM, u);
        ball.current.position.y += cfg.apex * 4 * u * (1 - u);
      } else {
        // Through the net, bounce back to the shooter.
        const tb = t - REL - tf;
        const hand = root.current.localToWorld(dribbleBall(0));
        const tau = clamp01((tb - FALL) / (POST - FALL));
        const k = ease(tau);
        const y =
          tb < FALL
            ? RIM.y - 4.9 * tb * tb
            : lerp(0.12, hand.y, tau) + 1.3 * Math.abs(Math.sin(Math.PI * 1.5 * tau)) * (1 - tau);
        ball.current.position.set(lerp(RIM.x, hand.x, k), y, lerp(RIM.z, hand.z, k));
        const n = clamp01(tb / 0.3);
        net.current.scale.set(1 - 0.15 * Math.sin(Math.PI * n), 1 + 0.35 * Math.sin(Math.PI * n), 1 - 0.15 * Math.sin(Math.PI * n));
      }
    }
    ball.current.rotation.x += dt * 6;
  });

  return (
    <>
      <Hoop netRef={net} />
      <mesh ref={ball} castShadow>
        <sphereGeometry args={[0.12, 24, 16]} />
        <meshStandardMaterial color={C.ball} emissive={C.ball} emissiveIntensity={0.35} roughness={0.6} />
      </mesh>
      <group ref={root}>
        <group ref={body}>
          {/* legs */}
          {[
            [-1, thighL, shinL],
            [1, thighR, shinR],
          ].map(([side, thigh, shin]) => (
            <group key={side} ref={thigh} position={[side * 0.12, 0.95, 0]}>
              <mesh position={[0, -0.18, 0]} castShadow>
                <cylinderGeometry args={[0.11, 0.1, 0.36, 10]} />
                <meshStandardMaterial color={C.shorts} />
              </mesh>
              <Limb len={0.47} r={0.065} color={C.skin}>
                <group ref={shin} position={[0, -0.47, 0]}>
                  <Limb len={0.47} r={0.055} color={C.skin}>
                    <mesh position={[0, -0.46, 0.06]} castShadow>
                      <boxGeometry args={[0.12, 0.09, 0.26]} />
                      <meshStandardMaterial color={C.shoe} />
                    </mesh>
                  </Limb>
                </group>
              </Limb>
            </group>
          ))}
          {/* torso, jersey number stripe, head */}
          <mesh position={[0, 1.22, 0]} castShadow>
            <boxGeometry args={[0.44, 0.58, 0.24]} />
            <meshStandardMaterial color={C.jersey} />
          </mesh>
          <mesh position={[0, 1.24, 0.121]}>
            <planeGeometry args={[0.12, 0.2]} />
            <meshStandardMaterial color={C.trim} />
          </mesh>
          <mesh position={[0, 0.96, 0]}>
            <boxGeometry args={[0.46, 0.06, 0.26]} />
            <meshStandardMaterial color={C.trim} />
          </mesh>
          <mesh position={[0, 1.57, 0]}>
            <cylinderGeometry args={[0.05, 0.06, 0.1, 8]} />
            <meshStandardMaterial color={C.skin} />
          </mesh>
          <mesh position={[0, 1.73, 0]} castShadow>
            <sphereGeometry args={[0.12, 20, 14]} />
            <meshStandardMaterial color={C.skin} />
          </mesh>
          <mesh position={[0, 1.79, -0.01]}>
            <sphereGeometry args={[0.122, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2.2]} />
            <meshStandardMaterial color="#1a1310" />
          </mesh>
          {/* arms */}
          <group ref={armL} position={[-0.22, 1.45, 0]}>
            <Limb len={0.68} r={0.05} color={C.skin} />
          </group>
          <group ref={armR} position={[0.22, 1.45, 0]}>
            <Limb len={0.68} r={0.05} color={C.skin} />
          </group>
        </group>
      </group>
    </>
  );
}

function IsoCamera() {
  const { camera, size } = useThree();
  const target = useMemo(() => new THREE.Vector3(0, 0.6, -2.6), []);
  useFrame((state) => {
    // Gentle pointer orbit around the classic 45 degree iso angle.
    const a = Math.PI / 4 + state.pointer.x * 0.12;
    const h = 13 + state.pointer.y * 1.2;
    camera.position.set(target.x + 18 * Math.sin(a), target.y + h, target.z + 18 * Math.cos(a));
    camera.lookAt(target);
    camera.zoom = Math.min(size.width / 14, size.height / 10);
    camera.updateProjectionMatrix();
  });
  return null;
}

const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function HoopsScene({ shot, active = true }) {
  return (
    <Canvas
      orthographic
      shadows
      dpr={[1, 1.5]}
      frameloop={reduceMotion ? 'demand' : active ? 'always' : 'never'}
      camera={{ position: [15, 13, 15], zoom: 40, near: -50, far: 200 }}
      aria-label={`Isometric basketball court, player shooting a ${SHOTS[shot].name.toLowerCase()}`}
      role="img">
      <IsoCamera />
      <hemisphereLight args={['#dfe3ff', '#1a1208', 0.9]} />
      <directionalLight
        position={[6, 14, 4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0004}
      />
      <Court />
      <Player shot={shot} />
    </Canvas>
  );
}
