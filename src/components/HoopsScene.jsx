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
  base: '#0c0c10',
  wood: '#c48d5a',
  woodSide: '#6a4428',
  plank: '#a8744a',
  line: '#f3ece0',
  paint: '#6b2f27',
  steel: '#3a3a49',
  board: '#e9e9ec',
  jersey: '#e4e4e6',
  trim: '#5865f2',
  shorts: '#23242e',
  skin: '#c99a74',
  hair: '#141012',
  shoe: '#f3f3f3',
  ball: '#e8742a',
  rim: '#ff5a1f',
};

// Every possession rolls an outcome: 60% make (a third of those are dunks), 20% miss left, 20% miss right.
const rollOutcome = () => {
  const r = Math.random();
  if (r < 0.2) return 'missL';
  if (r < 0.4) return 'missR';
  return Math.random() < 1 / 3 ? 'dunk' : 'make';
};

// Jump shot timeline (seconds within one loop).
const DRIB = 1.0; // one full dribble period, so the loop starts and ends at the same pose
const GATHER = 0.35;
const RISE = 0.3;
const REL = DRIB + GATHER + RISE;
const G = 9.8;
const fallTime = (v0, h) => (-v0 + Math.sqrt(v0 * v0 + 2 * G * h)) / G; // drop h metres starting at v0 downward
const FALL = fallTime(0, RIM.y - 0.12); // free fall from rim to floor
const POST = FALL + 1.2; // fall + bounce back to the shooter

// Misses clank off the side of the rim and kick out.
const MISS_UP = 1.6; // vertical speed off the rim
const MISS_AIM = 0.24; // how far off centre the ball lands on the rim
const MISS_FALL = fallTime(-MISS_UP, RIM.y + 0.04 - 0.12);
const MISS_POST = MISS_FALL + 1.2;

// Dunk timeline: drive, gather, rise, slam, hang on the rim, drop, jog back.
const DRIVE_SPEED = 6.5;
const TAKEOFF = 1.9; // distance from the rim where the last step starts
const UNDER = 0.4; // distance from rim centre while hanging
const D_GATHER = 0.28;
const D_AIR = 0.42;
const D_SLAM = 0.16;
const D_HANG = 0.42;
const D_DROP = 0.3;
const JUMP_D = 1.15;
const HANG_Y = 1.0;
const DUNK_V0 = 3; // the ball leaves the rim moving down fast
const DUNK_FALL = fallTime(DUNK_V0, RIM.y - 0.12);
const RIM_BEND = 0.14;

const DOWN = new THREE.Vector3(0, -1, 0);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const ease = (u) => u * u * (3 - 2 * u);
const clamp01 = (u) => Math.min(1, Math.max(0, u));
const lerp = (a, b, u) => a + (b - a) * u;

const dribbleBall = (t) => new THREE.Vector3(0.32, 0.13 + 0.8 * Math.abs(Math.cos(2 * Math.PI * t)), 0.38);

// Ball bounces off the floor at (x, z) and comes back up to the hand.
const bounceBack = (out, x, z, tau, hand, height = 1.3) => {
  const k = ease(tau);
  const y = lerp(0.12, hand.y, tau) + height * Math.abs(Math.sin(Math.PI * 1.5 * tau)) * (1 - tau);
  return out.set(lerp(x, hand.x, k), y, lerp(z, hand.z, k));
};

// Through the net, then back to the shooter.
const throughNet = (out, tb, v0, fallT, postT, hand) => {
  if (tb < fallT) return out.set(RIM.x, RIM.y - v0 * tb - 0.5 * G * tb * tb, RIM.z);
  return bounceBack(out, RIM.x, RIM.z, clamp01((tb - fallT) / (postT - fallT)), hand);
};

const planDunk = (home) => {
  const dir = new THREE.Vector3(RIM.x - home.x, 0, RIM.z - home.z);
  const d = dir.length();
  dir.normalize();
  const driveDist = Math.max(0, d - TAKEOFF);
  const drive = driveDist > 0 ? Math.max(0.3, driveDist / DRIVE_SPEED) : 0;
  const takeoff = home.clone().addScaledVector(dir, driveDist);
  const leap = takeoff.clone().addScaledVector(dir, 0.2);
  const under = new THREE.Vector3(RIM.x, 0, RIM.z).addScaledVector(dir, -UNDER);
  const land = under.clone().addScaledVector(dir, -0.15);
  const back = Math.max(0.9, home.distanceTo(land) / 3.8);
  const t1 = DRIB + drive;
  const t2 = t1 + D_GATHER;
  const t3 = t2 + D_AIR;
  const t4 = t3 + D_SLAM;
  const t5 = t4 + D_HANG;
  const t6 = t5 + D_DROP;
  const t7 = t6 + back;
  return { drive, nDrib: Math.max(1, Math.round(drive * 2.5)), takeoff, leap, under, land, t1, t2, t3, t4, t5, t6, t7, end: t7 + 0.2 };
};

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
      <mesh position={[0, -0.155, -2.25]} receiveShadow>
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

function Hoop({ netRef, rimRef }) {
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

      {/* bracket, then rim + net on a hinge at the bracket so dunks and clanks can flex it */}
      <mesh position={[0, 3.03, -6.3]}>
        <boxGeometry args={[0.2, 0.06, 0.12]} />
        <meshStandardMaterial color={C.rim} />
      </mesh>
      <group ref={rimRef} position={[RIM.x, RIM.y, -6.3]}>
        <mesh position={[0, 0, RIM.z + 6.3]} rotation-x={Math.PI / 2} castShadow>
          <torusGeometry args={[0.23, 0.018, 8, 32]} />
          <meshStandardMaterial color={C.rim} emissive={C.rim} emissiveIntensity={0.25} />
        </mesh>
        <mesh ref={netRef} geometry={netGeo} position={[0, -0.21, RIM.z + 6.3]}>
          <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.75} />
        </mesh>
      </group>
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

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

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
  const rim = useRef();

  const [sx, sz] = SHOTS[shot].spot;
  const s = useRef({
    t: 0,
    shot,
    pos: new THREE.Vector3(sx, 0, sz),
    yaw: 0,
    walk: 0,
    mode: rollOutcome(),
    R: null,
    plan: null,
  });
  const scratch = useMemo(() => ({ pos: new THREE.Vector3(), rimL: new THREE.Vector3() }), []);

  const pointArm = (arm, side, target, bodyY) => {
    // Shoulder is in body space; aim the arm (which hangs along -y) at the hand target.
    tmp.set(side * 0.22, 1.45, 0);
    tmp2.copy(target).sub(new THREE.Vector3(0, bodyY, 0)).sub(tmp);
    arm.current.quaternion.setFromUnitVectors(DOWN, tmp2.normalize());
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const st = s.current;

    // Only switch shots while the ball is in hand, so it never teleports mid-flight.
    if (st.t < DRIB) st.shot = shot;
    const cfg = SHOTS[st.shot];
    const tf = 0.7 + shotDistance(st.shot) * 0.05;
    const total = () => {
      if (st.mode === 'dunk') return st.plan ? st.plan.end : Infinity;
      return REL + tf + (st.mode === 'make' ? POST : MISS_POST);
    };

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
      st.plan = null;
      st.mode = rollOutcome();
    }
    const t = st.t;
    if (st.mode === 'dunk' && !st.plan && t >= DRIB) st.plan = planDunk(st.pos);
    const P = st.mode === 'dunk' ? st.plan : null;

    // ---- where the player is and how the body is posed ----
    let phase;
    let u = 0;
    const pos = scratch.pos.copy(st.pos);
    let swing = moving ? Math.sin(st.walk) * 0.55 : 0;
    let bend = 0;
    let bodyY = 0;
    let tilt = 0;

    if (P && t >= DRIB) {
      if (t < P.t1) {
        phase = 'drive';
        u = (t - DRIB) / P.drive;
        pos.lerpVectors(st.pos, P.takeoff, u);
        st.walk += dt * 13;
        swing = Math.sin(st.walk) * 0.7;
      } else if (t < P.t2) {
        phase = 'gather';
        u = (t - P.t1) / D_GATHER;
        pos.lerpVectors(P.takeoff, P.leap, u);
        bend = 0.5 * Math.sin((u * Math.PI) / 2);
        bodyY = -0.94 * (1 - Math.cos(bend));
      } else if (t < P.t3) {
        phase = 'rise';
        u = (t - P.t2) / D_AIR;
        const e = Math.sin((u * Math.PI) / 2);
        pos.lerpVectors(P.leap, P.under, e);
        bend = lerp(0.5, 0.15, u) + 0.45 * Math.sin(Math.PI * u); // knees tuck in the air
        bodyY = lerp(-0.94 * (1 - Math.cos(0.5)), 0, u) + JUMP_D * e;
      } else if (t < P.t4) {
        phase = 'slam';
        u = (t - P.t3) / D_SLAM;
        pos.copy(P.under);
        bend = 0.15;
        bodyY = lerp(JUMP_D, HANG_Y, ease(u));
      } else if (t < P.t5) {
        phase = 'hang';
        u = (t - P.t4) / D_HANG;
        pos.copy(P.under);
        bend = 0.12;
        swing = 0.3 * Math.sin(u * Math.PI * 2) * (1 - u);
        bodyY = HANG_Y;
      } else if (t < P.t6) {
        phase = 'drop';
        u = (t - P.t5) / D_DROP;
        pos.lerpVectors(P.under, P.land, u);
        bend = lerp(0.12, 0.3, u);
        bodyY = HANG_Y * (1 - u * u);
      } else {
        phase = 'back';
        const k = t - P.t6;
        u = clamp01((k - 0.25) / (P.t7 - P.t6 - 0.25));
        pos.lerpVectors(P.land, st.pos, ease(u));
        bend = 0.45 * Math.sin(Math.PI * clamp01(k / 0.35)); // absorb the landing
        bodyY = -0.94 * (1 - Math.cos(bend));
        if (u > 0 && u < 1) {
          st.walk += dt * 10;
          swing = Math.sin(st.walk) * 0.45;
        }
      }
      if (t >= P.t4) {
        // Rim bends down while he hangs, then springs back.
        const tau = t - P.t5;
        tilt = tau < 0 ? RIM_BEND * ease(clamp01((t - P.t4) / 0.12)) : RIM_BEND * Math.cos(22 * tau) * Math.exp(-5 * tau);
      }
    } else {
      // Jump shot: crouch, then jump.
      const crouch = Math.sin(Math.PI * clamp01((t - DRIB) / (GATHER + RISE))) * 0.55;
      const jt = clamp01((t - (DRIB + GATHER)) / 0.6);
      bend = crouch;
      bodyY = -0.94 * (1 - Math.cos(crouch)) + cfg.jump * Math.sin(Math.PI * jt);
      phase = t < DRIB ? 'dribble' : t < REL ? 'shoot' : 'flight';
    }

    const yaw = Math.atan2(RIM.x - pos.x, RIM.z - pos.z);
    st.yaw += (((yaw - st.yaw + Math.PI) % (2 * Math.PI)) - Math.PI) * (1 - Math.exp(-6 * dt));
    root.current.position.copy(pos);
    root.current.rotation.y = st.yaw;
    body.current.position.y = bodyY;

    thighL.current.rotation.x = -bend + swing;
    thighR.current.rotation.x = -bend - swing;
    shinL.current.rotation.x = 2 * bend + Math.max(0, swing) * 0.6;
    shinR.current.rotation.x = 2 * bend + Math.max(0, -swing) * 0.6;

    // ---- ball and hands, in player-root space ----
    root.current.updateMatrixWorld();
    const neutralR = v3(0.3, 0.75 + bodyY, 0.1);
    const neutralL = v3(-0.3, 0.75 + bodyY, 0.1);
    const ready = v3(0.32, 0.93, 0.38);
    const chest = v3(0.1, 1.2 + bodyY, 0.35);
    const top = v3(0.12, 2.2 + bodyY, 0.25);
    const cocked = v3(0, 2.25 + bodyY, -0.12); // ball behind the head before the slam
    const rimL = root.current.worldToLocal(scratch.rimL.copy(RIM));
    let ballLocal = null;
    let handR;
    let handL;
    const onBall = (b) => {
      handR = b.clone().add(v3(0.02, -0.1, -0.04));
      handL = b.clone().add(v3(-0.15, 0, -0.02));
    };
    const dribbleHands = (b) => {
      handR = v3(0.32, Math.max(0.7, b.y + 0.12), 0.38);
      handL = v3(-0.4, 1.05, 0.45);
    };
    const gripR = rimL.clone().add(v3(0.13, 0, -0.2));
    const gripL = rimL.clone().add(v3(-0.13, 0, -0.2));

    switch (phase) {
      case 'dribble':
        ballLocal = dribbleBall(t);
        dribbleHands(ballLocal);
        break;
      case 'drive':
        ballLocal = dribbleBall(u * P.nDrib);
        dribbleHands(ballLocal);
        break;
      case 'gather':
        ballLocal = dribbleBall(0).lerp(chest, ease(u));
        onBall(ballLocal);
        break;
      case 'rise':
        ballLocal = chest.clone().lerp(cocked, ease(u));
        handR = ballLocal.clone().add(v3(0.13, 0.02, 0));
        handL = ballLocal.clone().add(v3(-0.13, 0.02, 0));
        break;
      case 'slam': {
        // Quadratic arc from behind the head, over the rim, down through it.
        const e = u * u;
        const ctrl = rimL.clone().add(v3(0, 0.55, 0));
        ballLocal = cocked
          .clone()
          .multiplyScalar((1 - e) * (1 - e))
          .addScaledVector(ctrl, 2 * (1 - e) * e)
          .addScaledVector(rimL, e * e);
        handR = ballLocal.clone().add(v3(0.1, 0.08, -0.06));
        handL = ballLocal.clone().add(v3(-0.1, 0.08, -0.06));
        break;
      }
      case 'hang':
        handR = gripR;
        handL = gripL;
        break;
      case 'drop':
        handR = gripR.lerp(neutralR, ease(u));
        handL = gripL.lerp(neutralL, ease(u));
        break;
      case 'back': {
        const reach = ease(clamp01((t - (P.end - 0.45)) / 0.45));
        handR = neutralR.clone().lerp(ready, reach);
        handL = neutralL;
        break;
      }
      case 'shoot': {
        const g = t < DRIB + GATHER;
        ballLocal = g
          ? dribbleBall(DRIB).lerp(chest, ease((t - DRIB) / GATHER))
          : chest.clone().lerp(top, ease((t - DRIB - GATHER) / RISE));
        onBall(ballLocal);
        break;
      }
      default: {
        // flight: follow-through, then reach for the ball coming back
        const follow = ease(clamp01((t - REL - 0.4) / 0.6));
        const reach = ease(clamp01((t - (total() - 0.4)) / 0.4));
        const up = top.clone().add(v3(0, 0, 0.15));
        handR = up.clone().lerp(neutralR, follow).lerp(ready, reach);
        handL = up.clone().add(v3(-0.2, -0.1, 0)).lerp(neutralL, follow);
      }
    }
    pointArm(armR, 1, handR, bodyY);
    pointArm(armL, -1, handL, bodyY);

    const hand = () => root.current.localToWorld(dribbleBall(0));
    const shakeNet = (tb, amt) => {
      const n = Math.sin(Math.PI * clamp01(tb / 0.3));
      net.current.scale.set(1 - amt * 0.43 * n, 1 + amt * n, 1 - amt * 0.43 * n);
    };

    if (ballLocal) {
      ball.current.position.copy(root.current.localToWorld(ballLocal));
    } else if (P) {
      // After the slam: down through the net hard, bounce, back to him.
      const tb = t - P.t4;
      throughNet(ball.current.position, tb, DUNK_V0, DUNK_FALL, P.end - P.t4, hand());
      shakeNet(tb, 0.55);
    } else {
      if (!st.R) {
        st.R = root.current.localToWorld(top.clone());
        // Left of a shooter facing f is (f.z, 0, -f.x).
        const f = v3(RIM.x - st.R.x, 0, RIM.z - st.R.z).normalize();
        const side = st.mode === 'missL' ? 1 : st.mode === 'missR' ? -1 : 0;
        const lat = v3(f.z, 0, -f.x).multiplyScalar(side);
        st.aim = RIM.clone().addScaledVector(lat, MISS_AIM);
        if (side) st.aim.y += 0.04;
        st.carom = lat.multiplyScalar(1.5).addScaledVector(f, -0.5); // kicks out and back toward him
      }
      const R = st.R;
      const fu = (t - REL) / tf;
      if (fu <= 1) {
        // Release -> rim on a parabola.
        ball.current.position.lerpVectors(R, st.aim, fu);
        ball.current.position.y += cfg.apex * 4 * fu * (1 - fu);
      } else {
        const tb = t - REL - tf;
        if (st.mode === 'make') {
          throughNet(ball.current.position, tb, 0, FALL, POST, hand());
          shakeNet(tb, 0.35);
        } else {
          tilt = 0.06 * Math.sin(45 * tb) * Math.exp(-8 * tb); // clank
          const { aim, carom } = st;
          if (tb < MISS_FALL) {
            ball.current.position.set(
              aim.x + carom.x * tb,
              aim.y + MISS_UP * tb - 0.5 * G * tb * tb,
              aim.z + carom.z * tb,
            );
          } else {
            const tau = clamp01((tb - MISS_FALL) / (MISS_POST - MISS_FALL));
            bounceBack(ball.current.position, aim.x + carom.x * MISS_FALL, aim.z + carom.z * MISS_FALL, tau, hand(), 1.1);
          }
        }
      }
    }
    rim.current.rotation.x = tilt;
    ball.current.rotation.x += dt * 6;
  });

  return (
    <>
      <Hoop netRef={net} rimRef={rim} />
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
            <meshStandardMaterial color={C.hair} />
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

// Arena lighting: dim ambient, a cool rim light from behind the hoop, and one warm spotlight
// hung up on the camera side so it lights the player's front as well as the floor.
const SPOT = { pos: [4.5, 15, 3.5], target: [0, 0, -2.8], angle: 0.5 };

function Lights() {
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...SPOT.target);
    return o;
  }, []);
  return (
    <>
      <hemisphereLight args={['#8890c8', '#0a0705', 0.35]} />
      <directionalLight position={[-8, 10, -14]} intensity={0.45} color="#8090ff" />
      <primitive object={target} />
      <spotLight
        position={SPOT.pos}
        target={target}
        angle={SPOT.angle}
        penumbra={0.7}
        intensity={3.6}
        decay={0}
        color="#fff1dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={4}
        shadow-camera-far={22}
        shadow-bias={-0.0004}
      />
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
    // On desktop the canvas spans the full width with the copy overlaid on the right,
    // so frame the court in the left ~60% of the screen.
    const wide = size.width >= 1024;
    camera.zoom = Math.min((wide ? size.width * 0.62 : size.width) / 14, size.height / 10);
    if (wide) camera.setViewOffset(size.width, size.height, size.width * 0.19, -size.height * 0.035, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  });
  return null;
}

const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function HoopsScene({ shot, active = true, eventSource }) {
  return (
    <Canvas
      orthographic
      shadows
      dpr={[1, 1.5]}
      eventSource={eventSource}
      eventPrefix={eventSource ? 'client' : 'offset'}
      frameloop={reduceMotion ? 'demand' : active ? 'always' : 'never'}
      camera={{ position: [15, 13, 15], zoom: 40, near: -50, far: 200 }}
      aria-label={`Isometric basketball court, player shooting a ${SHOTS[shot].name.toLowerCase()}`}
      role="img">
      <IsoCamera />
      <Lights />
      <Court />
      <Player shot={shot} />
    </Canvas>
  );
}
