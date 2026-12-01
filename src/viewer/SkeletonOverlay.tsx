/**
 * X-ray skeleton overlay (Studio) — the grown node graph drawn through the skin: every node a dot
 * sized to its radius, every edge a bone line, coloured by the genome part that grew it. It is the
 * fastest way to see *why* a body looks the way it does — which chain is the trunk, where the legs
 * root, how a tail or neck is articulated — without reading the genome.
 */
import { type ReactElement, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Phenotype } from '../engine/grow';
import type { RigInstance } from './rig';

/** Part-kind → colour (the legend the Studio inspector shows). */
export const BONE_COLORS: Record<string, string> = {
  spine: '#e8e6df',
  leg: '#f0a35e',
  arm: '#f5d36b',
  tail: '#b48cf2',
  wing: '#6fd3f0',
  fin: '#5d9cf5',
  horn: '#f06e6e',
  eyestalk: '#7fe0a0',
  maw: '#f28ab8',
  tentacle: '#d68cf2',
  other: '#8b8f9a',
};

/**
 * A bone's color, by its part's kind (see `BONE_COLORS`).
 *
 * @param kind - The part's kind; a spine's when absent.
 * @returns The color, as CSS.
 */
export function boneColor(kind: string | undefined): string {
  return BONE_COLORS[kind ?? 'spine'] ?? BONE_COLORS.other;
}

/**
 * The skeleton drawn over a creature: its nodes as dots and its edges as lines, colored by part, following
 * the rig when there is one.
 */
export function SkeletonOverlay({ phenotype, rig = null }: { phenotype: Phenotype; rig?: RigInstance | null }): ReactElement {
  const group = useRef<THREE.Group>(null);
  const dotRefs = useRef<(THREE.Mesh | null)[]>([]);
  const { lines, dots } = useMemo(() => {
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    for (const [a, b] of phenotype.edges) {
      const na = phenotype.nodes[a];
      const nb = phenotype.nodes[b];
      c.set(boneColor(nb.kind === 'spine' ? 'spine' : nb.part?.kind));
      pos.push(...na.pos, ...nb.pos);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const ds = phenotype.nodes.map((n) => ({
      pos: n.pos,
      r: Math.max(0.018, Math.min(n.radius * 0.18, 0.07)),
      color: boneColor(n.kind === 'spine' ? 'spine' : n.part?.kind),
    }));
    return { lines: lg, dots: ds };
  }, [phenotype]);

  // animated (Studio motion preview): follow the bones instead of the rest pose
  useFrame(() => {
    if (!rig || !group.current) return;
    const inv = new THREE.Matrix4().copy(group.current.matrixWorld).invert();
    const v = new THREE.Vector3();
    const at = (i: number) => v.setFromMatrixPosition(rig.bones[i].matrixWorld).applyMatrix4(inv);
    const pos = lines.getAttribute('position') as THREE.BufferAttribute;
    phenotype.edges.forEach(([a, b], k) => {
      at(a);
      pos.setXYZ(k * 2, v.x, v.y, v.z);
      at(b);
      pos.setXYZ(k * 2 + 1, v.x, v.y, v.z);
    });
    pos.needsUpdate = true;
    dotRefs.current.forEach((m, i) => {
      if (m) m.position.copy(at(i));
    });
  });
  return (
    <group ref={group} renderOrder={10}>
      <lineSegments geometry={lines} renderOrder={10}>
        <lineBasicMaterial vertexColors depthTest={false} transparent opacity={0.95} toneMapped={false} />
      </lineSegments>
      {dots.map((d, i) => (
        <mesh key={i} ref={(m) => { dotRefs.current[i] = m; }} position={d.pos} renderOrder={11}>
          <sphereGeometry args={[d.r, 8, 6]} />
          <meshBasicMaterial color={d.color} depthTest={false} transparent opacity={0.9} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
