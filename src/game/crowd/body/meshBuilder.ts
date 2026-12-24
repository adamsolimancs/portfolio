import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from "three";

type Vec3 = [number, number, number];

/** For `LoftOptions.orient`: lays a loft down so that it runs forward, toward −Z. */
export const layForward = ([x, y, z]: Vec3): Vec3 => [x, z, -y];

export type Ring = {
  /** Position along the limb, in the space of `bone`. */
  y: number;
  /** Half width and half depth. */
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  bone?: number;
  /** Share of the parent bone, for a soft bend at elbows, knees, waist and neck. */
  parent?: number;
  /** Baked occlusion, 1 is open. */
  ao?: number;
  /** Only used from this level of detail up. */
  detail?: number;
};

export type LoftOptions = {
  bone: number;
  part: number;
  segments: number;
  /** Left limbs are −1. 0 stands for a pair of limbs in one shape. */
  side?: 1 | 0 | -1;
  /** Superellipse exponent: 2 is an ellipse, more is boxier. */
  power?: number;
  /** Where the parts of a limb sit on one line, used for normals and texture coordinates. */
  boneStart?: Record<number, number>;
  /** Limb range that maps to v = 0..1. */
  span?: [number, number];
  /** Turns the finished shape inside its bone. Must be a pure rotation. */
  orient?: (point: Vec3) => Vec3;
};

/**
 * Collects simple shapes into one geometry. Every vertex carries its bone, side, parent share and
 * occlusion in `aRig` and its material in `aPart`.
 */
export class MeshBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private rig: number[] = [];
  private parts: number[] = [];
  private indices: number[] = [];

  /** A tube through a list of elliptical rings. End with a tiny ring to close it. */
  loft(rings: Ring[], options: LoftOptions) {
    const { segments, side = 1, power = 2, boneStart, orient } = options;
    const start = (ring: Ring) => ring.y + (boneStart?.[ring.bone ?? options.bone] ?? 0);
    const [from, to] = options.span ?? [start(rings[0]), start(rings[rings.length - 1])];
    const points = rings.map((ring) =>
      Array.from({ length: segments }, (_, j) => {
        const angle = (j / segments) * Math.PI * 2 - Math.PI;
        const curve = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / power);
        return new Vector3(
          (ring.cx ?? 0) + curve(Math.sin(angle)) * ring.rx,
          start(ring),
          (ring.cz ?? 0) - curve(Math.cos(angle)) * ring.rz,
        );
      }),
    );
    this.grid(points, true, side, (i, j, normal) => {
      const ring = rings[i];
      const point = points[i][j % segments];
      const local: Vec3 = [point.x, ring.y, point.z];
      return {
        position: orient ? orient(local) : local,
        normal: orient ? orient([normal.x, normal.y, normal.z]) : [normal.x, normal.y, normal.z],
        // Seen from the front, u runs left to right with the front of the body at 0.5.
        uv: [1 - j / segments, Math.min(1, Math.max(0, (start(ring) - from) / (to - from)))],
        rig: [ring.bone ?? options.bone, side, ring.parent ?? 0, ring.ao ?? 1],
        part: options.part,
      };
    });
  }

  /** An ellipsoid shaped by `shape`, from the bottom pole (v = 0) to the top (v = 1). */
  ball(
    rings: number,
    segments: number,
    shape: (direction: Vector3) => Vector3,
    vertex: { bone: number; part: number; ao?: (direction: Vector3) => number },
  ) {
    const directions = Array.from({ length: rings + 1 }, (_, i) =>
      Array.from({ length: segments }, (_, j) => {
        const polar = Math.PI * (1 - i / rings);
        const angle = (j / segments) * Math.PI * 2 - Math.PI;
        return new Vector3(
          Math.sin(polar) * Math.sin(angle),
          Math.cos(polar),
          -Math.sin(polar) * Math.cos(angle),
        );
      }),
    );
    const points = directions.map((row) => row.map((direction) => shape(direction.clone())));
    this.grid(points, true, 1, (i, j, normal) => {
      const point = points[i][j % segments];
      return {
        position: [point.x, point.y, point.z],
        normal: [normal.x, normal.y, normal.z],
        uv: [1 - j / segments, i / rings],
        rig: [vertex.bone, 1, 0, vertex.ao?.(directions[i][j % segments]) ?? 1],
        part: vertex.part,
      };
    });
  }

  /**
   * A surface whose real shape is decided in the shader: `position` holds the grid coordinates
   * (angle, along, 0). Used for hair, which has a different style on every head.
   */
  parametric(rings: number[], segments: number, bone: number, part: number) {
    const first = this.positions.length / 3;
    for (const along of rings) {
      for (let j = 0; j <= segments; j++) {
        this.positions.push((j / segments) * Math.PI * 2 - Math.PI, along, 0);
        this.normals.push(0, 1, 0);
        this.uvs.push(1 - j / segments, along);
        this.rig.push(bone, 1, 0, 1);
        this.parts.push(part);
      }
    }
    // Rings run from the crown down, so the winding is the reverse of a loft.
    this.stitch(first, rings.length, segments, true, rings[0] === 0);
  }

  /** A flat sheet with a front and a back, for cloth. */
  sheet(columns: number, rows: number, bone: number, part: number) {
    for (const facing of [1, -1]) {
      const first = this.positions.length / 3;
      for (let i = 0; i <= rows; i++) {
        for (let j = 0; j <= columns; j++) {
          this.positions.push(j / columns, i / rows - 0.5, 0);
          this.normals.push(0, 0, facing);
          this.uvs.push(j / columns, i / rows);
          this.rig.push(bone, 1, 0, 1);
          this.parts.push(part);
        }
      }
      this.stitch(first, rows + 1, columns, facing > 0);
    }
  }

  box(center: Vec3, size: Vec3, bone: number, faceParts: { front: number; back: number; sides: number }) {
    const faces: { axis: number; sign: number; part: number }[] = [
      { axis: 2, sign: -1, part: faceParts.front },
      { axis: 2, sign: 1, part: faceParts.back },
      { axis: 0, sign: 1, part: faceParts.sides },
      { axis: 0, sign: -1, part: faceParts.sides },
      { axis: 1, sign: 1, part: faceParts.sides },
      { axis: 1, sign: -1, part: faceParts.sides },
    ];
    for (const { axis, sign, part } of faces) {
      const normal = new Vector3().setComponent(axis, sign);
      const up = axis === 1 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
      const right = new Vector3().crossVectors(up, normal);
      const first = this.positions.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const point = normal
          .clone()
          .addScaledVector(right, u * 2 - 1)
          .addScaledVector(up, v * 2 - 1);
        this.positions.push(
          center[0] + (point.x * size[0]) / 2,
          center[1] + (point.y * size[1]) / 2,
          center[2] + (point.z * size[2]) / 2,
        );
        this.normals.push(normal.x, normal.y, normal.z);
        this.uvs.push(u, v);
        this.rig.push(bone, 1, 0, 1);
        this.parts.push(part);
      }
      this.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("aRig", new Float32BufferAttribute(this.rig, 4));
    geometry.setAttribute("aPart", new Float32BufferAttribute(this.parts, 1));
    geometry.setIndex(new Uint16BufferAttribute(this.indices, 1));
    return geometry;
  }

  private grid(
    points: Vector3[][],
    closed: boolean,
    side: 1 | 0 | -1,
    vertex: (
      ring: number,
      segment: number,
      normal: Vector3,
    ) => { position: Vec3; normal: Vec3; uv: [number, number]; rig: number[]; part: number },
  ) {
    const segments = points[0].length;
    const normals = smoothNormals(points);
    const first = this.positions.length / 3;
    points.forEach((_, i) => {
      for (let j = 0; j <= (closed ? segments : segments - 1); j++) {
        const { position, normal, uv, rig, part } = vertex(i, j, normals[i][j % segments]);
        this.positions.push(...position);
        this.normals.push(...normal);
        this.uvs.push(...uv);
        this.rig.push(...rig);
        this.parts.push(part);
      }
    });
    this.stitch(first, points.length, segments, side < 0);
  }

  /** `pole` says that the first ring is a single point, whatever its coordinates say. */
  private stitch(first: number, rings: number, segments: number, flip: boolean, pole = false) {
    const stride = segments + 1;
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < segments; j++) {
        const a = first + i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        const triangles = flip ? [[a, b, c], [b, d, c]] : [[a, c, b], [b, c, d]];
        if (pole && i === 0) triangles.shift();
        for (const triangle of triangles) if (!this.isEmpty(triangle)) this.indices.push(...triangle);
      }
    }
  }

  /** At a pole, half of the triangles have two corners in the same place. */
  private isEmpty([a, b, c]: number[]) {
    const same = (i: number, j: number) =>
      [0, 1, 2].every((axis) => Math.abs(this.positions[i * 3 + axis] - this.positions[j * 3 + axis]) < 1e-7);
    return same(a, b) || same(b, c) || same(a, c);
  }
}

/** Averages the faces around each point of a grid that wraps around its segments. */
const smoothNormals = (points: Vector3[][]) => {
  const segments = points[0].length;
  const normals = points.map((row) => row.map(() => new Vector3()));
  const edgeA = new Vector3();
  const edgeB = new Vector3();
  for (let i = 0; i < points.length - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const k = (j + 1) % segments;
      const quad = [normals[i][j], normals[i][k], normals[i + 1][j], normals[i + 1][k]];
      edgeA.subVectors(points[i + 1][k], points[i][j]);
      edgeB.subVectors(points[i][k], points[i + 1][j]);
      edgeA.cross(edgeB);
      quad.forEach((normal) => normal.add(edgeA));
    }
  }
  const pole = new Vector3();
  for (const row of [0, points.length - 1]) {
    // A closed end shares one normal, otherwise the tip looks pinched.
    const radius = points[row][0].distanceTo(points[row][Math.floor(segments / 2)]);
    if (radius > 0.03) continue;
    pole.set(0, 0, 0);
    normals[row].forEach((normal) => pole.add(normal));
    normals[row].forEach((normal) => normal.copy(pole));
  }
  normals.forEach((row) => row.forEach((normal) => normal.normalize()));
  return normals;
};
