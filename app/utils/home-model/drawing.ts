import { BufferAttribute, DynamicDrawUsage, Raycaster, Triangle, Vector2, Vector3 } from "three";
import type { BufferGeometry, Face, InterleavedBuffer, InterleavedBufferAttribute, Intersection, Mesh, OrthographicCamera } from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { MeshBVH } from "three-mesh-bvh";

export interface ModelPoint {
    x: number;
    y: number;
}

export interface ModelView {
    camera: OrthographicCamera;
    width: number;
    height: number;
}

const strokeWidth = 2;
const sampleSpacing = 4;
const segmentsPerBatch = 256;
const surfaceLift = 0.0003;

interface CableAnchor {
    face: Face;
    weights: Vector3;
    lift: number;
}

interface Sample extends ModelPoint {
    mesh?: Mesh;
    local?: Vector3;
    contact?: Vector3;
    cableAnchor?: CableAnchor;
}

export function createModelDrawing(meshes: Mesh[], canvas: HTMLCanvasElement) {
    const cable = meshes.find(mesh => mesh.name === "PowerCable");
    const position = cable?.geometry.getAttribute("position");
    const cablePositions = position instanceof BufferAttribute ? position : undefined;
    let cableTreeVersion = cablePositions?.version;
    let cableStrokeVersion = cablePositions?.version;
    const trees = new Map<BufferGeometry, MeshBVH>();
    const surfaces = meshes
        .filter(mesh => mesh.name !== "Pencil" && mesh.name !== "PencilLead")
        .map((mesh) => {
            const { geometry } = mesh;
            let tree = trees.get(geometry);
            if (!tree) {
                // Build at scene load and preserve the GLB's original triangle index.
                tree = new MeshBVH(geometry, { indirect: true });
                trees.set(geometry, tree);
            }
            return { mesh, tree };
        });
    const ray = new Raycaster();
    ray.firstHitOnly = true;
    const ndc = new Vector2();
    const hits: Intersection[] = [];
    const context = canvas.getContext("2d");
    const gridSegments: number[] = [];
    const batches: LineSegments2[] = [];
    const openBatches = new Map<Mesh, LineSegments2>();
    const cableBatches = new Map<InterleavedBuffer, { offset: number; start: CableAnchor; end: CableAnchor }[]>();
    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const normal = new Vector3();
    const anchoredPoint = new Vector3();
    // Draw after blended model materials so an opaque texel on a blended atlas cannot cover its ink.
    // The outline pass reads green as white ink. Depth testing keeps the other side hidden.
    const material = new LineMaterial({
        color: 0x00ff00,
        linewidth: strokeWidth,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
    });
    let previous: Sample | undefined;

    function cablePoint({ face, weights, lift }: CableAnchor, positions: BufferAttribute, target: Vector3) {
        a.fromBufferAttribute(positions, face.a);
        b.fromBufferAttribute(positions, face.b);
        c.fromBufferAttribute(positions, face.c);
        Triangle.getNormal(a, b, c, normal);
        target.copy(a).multiplyScalar(weights.x).addScaledVector(b, weights.y).addScaledVector(c, weights.z);
        return target.addScaledVector(normal, lift);
    }

    function sample(point: ModelPoint, { width, height, camera }: ModelView): Sample {
        const { x, y } = point;
        ndc.set(x / width * 2 - 1, 1 - y / height * 2);
        ray.setFromCamera(ndc, camera);
        let hit: Intersection | undefined;
        let mesh: Mesh | undefined;
        for (const surface of surfaces) {
            if (!ray.layers.test(surface.mesh.layers)) continue;

            if (surface.mesh === cable && cablePositions && cableTreeVersion !== cablePositions.version) {
                surface.tree.refit();
                cableTreeVersion = cablePositions.version;
            }
            surface.tree.raycastObject3D(surface.mesh, ray, hits);
            const candidate = hits[0];
            if (candidate && (!hit || candidate.distance < hit.distance)) {
                hit = candidate;
                mesh = surface.mesh;
            }
            hits.length = 0;
        }
        if (!hit || !mesh) return { x, y };

        const local = mesh.worldToLocal(hit.point.clone());
        let cableAnchor: CableAnchor | undefined;
        if (mesh === cable && cablePositions && hit.face && hit.barycoord) {
            const lift = (hit.normal?.dot(hit.face.normal) ?? 1) < 0 ? -surfaceLift : surfaceLift;
            cableAnchor = { face: hit.face, weights: hit.barycoord, lift };
            cablePoint(cableAnchor, cablePositions, local);
        }
        else if (hit.normal) local.addScaledVector(hit.normal.normalize(), surfaceLift);
        return { x, y, mesh, local, contact: hit.point, cableAnchor };
    }

    function addSurfaceSegment(mesh: Mesh, start: Sample, end: Sample) {
        // Separate samples across a depth discontinuity even if both hit the same mesh.
        if (!start.local || !end.local || start.local.distanceToSquared(end.local) >= 0.012 ** 2) return;

        let line = openBatches.get(mesh);
        if (!line || line.geometry.instanceCount >= segmentsPerBatch) {
            const geometry = new LineSegmentsGeometry();
            geometry.setPositions(new Float32Array(segmentsPerBatch * 6));
            geometry.instanceCount = 0;
            (geometry.getAttribute("instanceStart") as InterleavedBufferAttribute).data.setUsage(DynamicDrawUsage);
            line = new LineSegments2(geometry, material);
            line.frustumCulled = false;
            line.renderOrder = 1;
            mesh.add(line);
            openBatches.set(mesh, line);
            batches.push(line);
        }

        const buffer = (line.geometry.getAttribute("instanceStart") as InterleavedBufferAttribute).data;
        const offset = line.geometry.instanceCount * 6;
        start.local.toArray(buffer.array, offset);
        end.local.toArray(buffer.array, offset + 3);
        if (start.cableAnchor && end.cableAnchor) {
            let segments = cableBatches.get(buffer);
            if (!segments) {
                segments = [];
                cableBatches.set(buffer, segments);
            }
            segments.push({ offset, start: start.cableAnchor, end: end.cableAnchor });
        }
        buffer.addUpdateRange(offset, 6);
        buffer.needsUpdate = true;
        line.geometry.instanceCount++;
    }

    function paintGridSegment(index: number, { width, height }: ModelView) {
        if (!context) return;

        context.beginPath();
        context.moveTo(gridSegments[index]! * width, gridSegments[index + 1]! * height);
        context.lineTo(gridSegments[index + 2]! * width, gridSegments[index + 3]! * height);
        context.stroke();
    }

    function drawSegment(last: Sample, next: Sample, view: ModelView) {
        if (next.mesh !== last.mesh) {
            // Narrow the break between surfaces to a pixel so it reads as one stroke at the edge.
            if (Math.hypot(next.x - last.x, next.y - last.y) <= 1) return;

            const middle = sample({ x: (last.x + next.x) / 2, y: (last.y + next.y) / 2 }, view);
            drawSegment(last, middle, view);
            drawSegment(middle, next, view);
        }
        else if (next.mesh) addSurfaceSegment(next.mesh, last, next);
        else if (!next.mesh && !last.mesh && context) {
            const index = gridSegments.length;
            gridSegments.push(last.x / view.width, last.y / view.height, next.x / view.width, next.y / view.height);
            paintGridSegment(index, view);
        }
    }

    return {
        begin(point: ModelPoint, view: ModelView) {
            previous = sample(point, view);
            return previous.contact;
        },
        move(point: ModelPoint, view: ModelView) {
            const start = previous;
            if (!start) return;

            const dx = point.x - start.x;
            const dy = point.y - start.y;
            const distance = Math.hypot(dx, dy);
            if (distance < 0.5) return start.contact;

            const steps = Math.min(32, Math.ceil(distance / sampleSpacing));
            let last = start;
            for (let i = 1; i <= steps; i++) {
                const next = sample({ x: start.x + dx * i / steps, y: start.y + dy * i / steps }, view);
                drawSegment(last, next, view);
                last = next;
            }
            previous = last;
            return last.contact;
        },
        end() {
            previous = undefined;
        },
        updateCableStrokes() {
            if (!cablePositions || cableStrokeVersion === cablePositions.version || !cableBatches.size) return;

            cableStrokeVersion = cablePositions.version;
            for (const [buffer, segments] of cableBatches) {
                for (const { offset, start, end } of segments) {
                    cablePoint(start, cablePositions, anchoredPoint).toArray(buffer.array, offset);
                    cablePoint(end, cablePositions, anchoredPoint).toArray(buffer.array, offset + 3);
                }
                // Active segments fill the batch's prefix. Upload that range together.
                const end = segments.at(-1)!.offset + 6;
                buffer.addUpdateRange(0, end);
                buffer.needsUpdate = true;
            }
        },
        setPowered(powered: boolean) {
            material.color.setHex(powered ? 0xffffff : 0x00ff00);
        },
        resize(view: ModelView, pixelRatio: number) {
            if (!context) return;

            const { width, height } = view;
            canvas.width = Math.round(width * pixelRatio);
            canvas.height = Math.round(height * pixelRatio);
            context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
            context.lineWidth = strokeWidth;
            context.lineCap = "round";
            context.strokeStyle = "#fff";
            for (let i = 0; i < gridSegments.length; i += 4) paintGridSegment(i, view);
        },
        dispose() {
            material.dispose();
            for (const line of batches) {
                line.removeFromParent();
                line.geometry.dispose();
            }
            canvas.width = 0;
            canvas.height = 0;
            batches.length = 0;
            gridSegments.length = 0;
            openBatches.clear();
            cableBatches.clear();
            previous = undefined;
            surfaces.length = 0;
            trees.clear();
        },
    };
}
