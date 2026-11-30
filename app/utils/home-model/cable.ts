import { BufferAttribute, DynamicDrawUsage, MathUtils, Matrix3, Quaternion, Sphere, Vector3 } from "three";
import type { Mesh } from "three";

const ringCount = 72;
const anchor = 21;
const pinned = 2;
const step = 1 / 120;

/** Bend the authored rings between the plug and the first stationary cross-section. */
export function createCableMotion(cable: Mesh | undefined, outward: Vector3) {
    const positions = cable?.geometry.getAttribute("position");
    const uv = cable?.geometry.getAttribute("uv");
    if (!cable || !(positions instanceof BufferAttribute) || !uv) return;

    const normals = cable.geometry.getAttribute("normal");
    const rest = Float32Array.from(positions.array);
    const restNormals = normals && Float32Array.from(normals.array);
    const vertices: number[][] = Array.from({ length: anchor + 1 }, () => []);
    for (let i = 0; i < positions.count; i++) {
        vertices[Math.round(uv.getX(i) * ringCount)]?.push(i);
    }
    if (vertices.some(ring => !ring.length)) return;

    const vertex = new Vector3();
    const centers = vertices.map((ring) => {
        // UV 0 and 1 on the circumference describe the same seam.
        const unique = ring.filter(index => uv.getY(index) < 0.999);
        const sample = unique.length ? unique : ring;
        const center = new Vector3();
        for (const index of sample) center.add(vertex.fromBufferAttribute(positions, index));
        return center.divideScalar(sample.length);
    });
    const lengths = centers.slice(1).map((center, i) => center.distanceTo(centers[i]!));
    const reach = lengths.slice(pinned - 1).reduce((sum, length) => sum + length, 0) * 0.96;
    const points = centers.map(center => center.clone());
    const previous = centers.map(center => center.clone());
    const guidance = centers.map(center => center.clone());
    const weights = centers.map((_, i) => 1 - MathUtils.smoothstep(i, pinned - 1, anchor));
    const tangents = centers.map((_, i) => centers[Math.min(i + 1, anchor)]!.clone()
        .sub(centers[Math.max(i - 1, 0)]!).normalize());
    cable.updateMatrix();
    const toCable = new Matrix3().setFromMatrix4(cable.matrix.clone().invert());
    const cableOut = outward.clone().applyMatrix3(toCable).normalize();
    const offset = new Vector3();
    const scratch = new Vector3();
    const motion = new Vector3();
    const rotation = new Quaternion();
    const fixedEnd = centers[anchor]!;
    const plugEnd = centers[pinned - 1]!;
    const outerFace = Math.max(fixedEnd.dot(cableOut), plugEnd.dot(cableOut)) + 0.002;
    const clearances = centers.map(center => Math.min(center.dot(cableOut), outerFace));
    let accumulator = 0;
    let seated = true;

    positions.setUsage(DynamicDrawUsage);
    if (normals instanceof BufferAttribute) normals.setUsage(DynamicDrawUsage);
    cable.geometry.computeBoundingBox();
    const bounds = cable.geometry.boundingBox!;
    bounds.expandByScalar(reach);
    cable.geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());

    function constrain(iterations: number) {
        for (let pass = 0; pass < iterations; pass++) {
            for (let j = pinned - 1; j < anchor; j++) {
                const i = pass % 2 ? anchor + pinned - j - 2 : j;
                const a = points[i]!;
                const b = points[i + 1]!;
                const weightA = Number(i >= pinned);
                const weightB = Number(i + 1 !== anchor);

                motion.subVectors(b, a);
                const length = motion.length();
                if (!length) continue;

                motion.multiplyScalar((length - lengths[i]!) / (length * (weightA + weightB)));
                a.addScaledVector(motion, weightA);
                b.addScaledVector(motion, -weightB);
            }
            for (let i = pinned; i < anchor; i++) {
                // Clear the side of the case while preserving the authored approach to the fixed end.
                const point = points[i]!;
                const clearance = point.dot(cableOut) - clearances[i]!;
                if (clearance < 0) point.addScaledVector(cableOut, -clearance);
            }
        }
    }

    function write(resting: boolean) {
        for (let i = 0; i < anchor; i++) {
            rotation.identity();
            if (i >= pinned && !resting) {
                motion.subVectors(points[i + 1]!, points[i - 1]!).normalize();
                rotation.setFromUnitVectors(tangents[i]!, motion);
            }
            for (const index of vertices[i]!) {
                vertex.fromArray(rest, index * 3);
                if (!resting) vertex.sub(centers[i]!).applyQuaternion(rotation).add(points[i]!);
                positions!.setXYZ(index, vertex.x, vertex.y, vertex.z);
                if (normals && restNormals) {
                    vertex.fromArray(restNormals, index * 3);
                    if (i >= pinned && !resting) vertex.applyQuaternion(rotation);
                    normals.setXYZ(index, vertex.x, vertex.y, vertex.z);
                }
            }
        }
        positions!.needsUpdate = true;
        if (normals) normals.needsUpdate = true;
    }

    return {
        limit(target: Vector3, parked: Vector3) {
            scratch.copy(target).applyMatrix3(toCable).add(plugEnd);
            if (scratch.distanceToSquared(fixedEnd) <= reach ** 2) return;

            // The parked pose is feasible. Find the farthest feasible point towards the cursor.
            let low = 0;
            let high = 1;
            for (let i = 0; i < 16; i++) {
                const ratio = (low + high) / 2;
                scratch.copy(parked).lerp(target, ratio).applyMatrix3(toCable).add(plugEnd);
                if (scratch.distanceToSquared(fixedEnd) <= reach ** 2) low = ratio;
                else high = ratio;
            }
            target.lerp(parked, 1 - low);
        },
        update(displacement: Vector3, delta: number, animate: boolean) {
            if (displacement.lengthSq() === 0) {
                if (!seated) write(true);
                seated = true;
                accumulator = 0;
                return;
            }

            offset.copy(displacement).applyMatrix3(toCable);
            for (let i = 0; i < anchor; i++) {
                guidance[i]!.copy(centers[i]!).addScaledVector(offset, weights[i]!);
                if (seated || !animate || i < pinned) {
                    points[i]!.copy(guidance[i]!);
                    previous[i]!.copy(points[i]!);
                }
            }
            seated = false;
            if (animate) {
                accumulator = Math.min(accumulator + delta / 1000, step * 6);
                const gravity = Math.min(1, displacement.length() / 0.016) * 0.65;
                while (accumulator >= step) {
                    accumulator -= step;
                    for (let i = pinned; i < anchor; i++) {
                        const point = points[i]!;
                        motion.subVectors(point, previous[i]!).multiplyScalar(0.94);
                        previous[i]!.copy(point);
                        scratch.subVectors(guidance[i]!, point);
                        point.add(motion).addScaledVector(scratch, 80 * step ** 2);
                        point.y -= gravity * step ** 2;
                    }
                    constrain(20);
                }
            }
            else {
                accumulator = 0;
                constrain(80);
            }
            // The plug remains attached on frames where the fixed-step clock had no substep.
            constrain(4);
            write(false);
        },
    };
}
