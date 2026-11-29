import { Box3, MathUtils, Matrix4, Quaternion, Vector2, Vector3 } from "three";
import type { Mesh } from "three";
import { createCableMotion } from "./home-model-cable";
import { createModelDrawing } from "./home-model-drawing";
import type { ModelPoint, ModelView } from "./home-model-drawing";

export type ModelToggle = "PowerKnob" | "PowerPlug" | "Pencil";
type SetToggle = (name: ModelToggle, on: boolean) => void;
type ToolName = Exclude<ModelToggle, "PowerKnob">;

const plugTravel = 0.016;
const plugRadius = 0.035;
const plugSnapDistance = 0.005;
const tapSlop = 8;

function smoothing(delta: number, animate: boolean, settlingTime: number) {
    return animate ? 1 - Math.exp(-Math.min(delta, 64) / settlingTime) : 1;
}

function project(point: Vector3, { camera, width, height }: ModelView) {
    point.project(camera);
    return new Vector2((point.x + 1) * width / 2, (1 - point.y) * height / 2);
}

function createPowerPlug(plug: Mesh, cable: Mesh | undefined, onToggle: SetToggle) {
    const parent = plug.parent!;
    const rest = plug.position.clone();
    const outward = new Vector3(0, -1, 0).applyQuaternion(plug.quaternion).normalize();
    const parked = outward.clone().multiplyScalar(plugTravel);
    const cableMotion = createCableMotion(cable, outward);
    const seated = new Vector3();
    const offset = new Vector3();
    const requested = new Vector3();
    const lateral = new Vector3();
    let connected = true;
    let gesture: {
        start: ModelPoint;
        depth: number;
        grip: Vector3;
        dockOffset: Vector3;
        endOn: boolean;
        target: Vector3;
        moved: boolean;
        dock: boolean;
    } | undefined;

    function setConnected(next: boolean) {
        if (connected === next) return;

        connected = next;
        onToggle("PowerPlug", connected);
    }

    function pointerOnPlane(point: ModelPoint, view: ModelView, depth: number) {
        return requested.set(point.x / view.width * 2 - 1, 1 - point.y / view.height * 2, depth).unproject(view.camera);
    }

    function move(point: ModelPoint, view: ModelView) {
        if (!gesture) return;

        const { start, depth, grip, dockOffset, target, endOn } = gesture;
        const dx = point.x - start.x;
        const dy = point.y - start.y;
        if (Math.hypot(dx, dy) > tapSlop) gesture.moved = true;
        if (connected) return;

        parent.worldToLocal(pointerOnPlane(point, view, depth)).sub(grip).sub(rest);
        gesture.dock = endOn
            ? dx >= 32 && Math.abs(dy) <= 18
            : requested.distanceToSquared(dockOffset) <= plugSnapDistance ** 2;
        const axial = requested.dot(outward);
        lateral.copy(requested).addScaledVector(outward, -axial);
        // Let the aligned plug preview insertion. Loose poses stay beyond the case.
        const aligned = axial >= -plugSnapDistance && axial < plugTravel && lateral.lengthSq() <= plugSnapDistance ** 2;
        if (!endOn && (gesture.dock || aligned)) {
            target.copy(outward).multiplyScalar(MathUtils.clamp(axial, 0, plugTravel));
        }
        else {
            const clearance = MathUtils.clamp(axial, plugTravel, plugRadius);
            lateral.clampLength(0, Math.sqrt(plugRadius ** 2 - clearance ** 2));
            target.copy(outward).multiplyScalar(clearance).add(lateral);
            cableMotion?.limit(target, parked);
        }
    }

    return {
        get action() { return connected ? "unplug" as const : "drag" as const; },
        begin(point: ModelPoint, view: ModelView) {
            const socket = project(parent.localToWorld(rest.clone()), view);
            const open = project(parent.localToWorld(rest.clone().add(parked)), view);
            const depth = plug.getWorldPosition(new Vector3()).project(view.camera).z;
            const grip = parent.worldToLocal(pointerOnPlane(point, view, depth)).sub(plug.position).clone();
            // Project the socket onto the held plane so angled views still have a docking target.
            const dockOffset = parent.worldToLocal(pointerOnPlane(socket, view, depth)).sub(rest).clone();
            gesture = {
                start: point, depth, grip, dockOffset, endOn: socket.distanceToSquared(open) < 12 ** 2,
                target: offset.clone(), moved: false, dock: false,
            };
        },
        move,
        end(point: ModelPoint | undefined, view: ModelView) {
            if (point && gesture) {
                move(point, view);
                if (connected && !gesture.moved) setConnected(false);
                else if (!connected && gesture.moved && gesture.dock) setConnected(true);
            }
            gesture = undefined;
        },
        toggle() {
            setConnected(!connected);
        },
        update(_view: ModelView, delta: number, animate: boolean) {
            const target = connected ? seated : gesture?.target ?? parked;
            offset.lerp(target, smoothing(delta, animate && !gesture, 55));
            if (offset.distanceToSquared(target) < 0.000001 ** 2) offset.copy(target);
            plug.position.copy(rest).add(offset);
            cableMotion?.update(offset, delta, animate);
        },
    };
}

function createPencil(
    pencil: Mesh,
    lead: Mesh | undefined,
    magnet: Mesh | undefined,
    modelBounds: Box3,
    drawing: ReturnType<typeof createModelDrawing>,
    onToggle: SetToggle,
) {
    const parent = pencil.parent!;
    const rest = pencil.position.clone();
    const restRotation = pencil.quaternion.clone();
    pencil.geometry.computeBoundingBox();
    const pencilBounds = pencil.geometry.boundingBox!;
    lead?.geometry.computeBoundingBox();
    lead?.updateMatrix();
    magnet?.geometry.computeBoundingBox();
    const tipBounds = lead?.geometry.boundingBox ?? pencilBounds;
    const tip = tipBounds.getCenter(new Vector3());
    tip.y = tipBounds.min.y;
    if (lead) tip.applyMatrix4(lead.matrix);

    const handTilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -0.58)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.28));
    const matrix = new Matrix4();
    const box = new Box3();
    const target = new Vector3();
    const targetRotation = new Quaternion();
    const tipOffset = new Vector3();
    const scale = new Vector3();
    let mounted = true;
    let settled = true;
    let gesture: { start: ModelPoint; at: ModelPoint; contact?: Vector3; moved: boolean } | undefined;

    function setMounted(next: boolean) {
        if (mounted === next) return;

        mounted = next;
        settled = false;
        onToggle("Pencil", mounted);
    }

    function nearMagnet(point: ModelPoint, { camera, width, height }: ModelView) {
        const bounds = magnet?.geometry.boundingBox;
        if (!magnet || !bounds) return false;

        magnet.updateWorldMatrix(true, false);
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(magnet.matrixWorld);
        box.copy(bounds).applyMatrix4(matrix);
        const margin = 18;
        return point.x >= (box.min.x + 1) * width / 2 - margin
            && point.x <= (box.max.x + 1) * width / 2 + margin
            && point.y >= (1 - box.max.y) * height / 2 - margin
            && point.y <= (1 - box.min.y) * height / 2 + margin;
    }

    function move(point: ModelPoint, view: ModelView) {
        if (!gesture) return;

        const { start } = gesture;
        if (Math.hypot(point.x - start.x, point.y - start.y) > tapSlop) gesture.moved = true;
        if (mounted) return;

        gesture.at = point;
        gesture.contact = drawing.move(point, view);
    }

    return {
        get action() { return mounted ? "detach" as const : "draw" as const; },
        begin(point: ModelPoint, view: ModelView) {
            gesture = { start: point, at: point, moved: false };
            if (!mounted) gesture.contact = drawing.begin(point, view);
        },
        move,
        end(point: ModelPoint | undefined, view: ModelView) {
            if (point && gesture) {
                move(point, view);
                if (mounted && !gesture.moved) setMounted(false);
                else if (!mounted && gesture.moved && nearMagnet(point, view)) setMounted(true);
            }
            if (gesture && !mounted) settled = false;
            gesture = undefined;
            drawing.end();
        },
        toggle() {
            setMounted(!mounted);
        },
        update(view: ModelView, delta: number, animate: boolean, phase: number) {
            if (mounted && settled) return;
            const { camera, width, height } = view;
            if (!width || !height) return;

            if (mounted) {
                target.copy(rest);
                targetRotation.copy(restRotation);
            }
            else {
                parent.updateWorldMatrix(true, false);
                matrix.multiplyMatrices(camera.matrixWorldInverse, parent.matrixWorld);
                box.copy(modelBounds).applyMatrix4(matrix);
                target.z = box.max.z + 0.045;
                parent.getWorldQuaternion(targetRotation).invert().multiply(camera.quaternion);
                if (gesture) {
                    const { at, contact } = gesture;
                    if (contact) target.copy(contact).addScaledVector(camera.getWorldDirection(tipOffset), -0.0005);
                    else {
                        target.x = MathUtils.lerp(camera.left, camera.right, at.x / width);
                        target.y = MathUtils.lerp(camera.top, camera.bottom, at.y / height);
                        camera.localToWorld(target);
                    }
                    targetRotation.multiply(handTilt);
                    parent.worldToLocal(target);
                    target.sub(tipOffset.copy(tip).multiply(pencil.scale).applyQuaternion(targetRotation));
                }
                else {
                    const pixel = (camera.right - camera.left) / width;
                    pencil.getWorldScale(scale);
                    const margin = 8 * pixel;
                    const penRadius = pencilBounds.max.x * scale.x;
                    const halfHeight = pencilBounds.max.y * scale.y;
                    target.x = Math.min(box.max.x + 14 * pixel + penRadius, camera.right - penRadius - margin);
                    target.y = MathUtils.clamp(
                        (box.min.y + box.max.y) / 2 + Math.sin(phase - 0.8) * 0.018,
                        camera.bottom + halfHeight + margin, camera.top - halfHeight - margin,
                    );
                    parent.worldToLocal(camera.localToWorld(target));
                }
            }

            const weight = smoothing(delta, animate && !gesture, 52);
            pencil.position.lerp(target, weight);
            pencil.quaternion.slerp(targetRotation, weight);
            if (mounted && pencil.position.distanceToSquared(rest) < 0.000001 ** 2
                && 1 - Math.abs(pencil.quaternion.dot(restRotation)) < 0.000001) {
                pencil.position.copy(rest);
                pencil.quaternion.copy(restRotation);
                settled = true;
            }
        },
    };
}

export function createHomeTools(meshes: Mesh[], bounds: Box3, canvas: HTMLCanvasElement, onToggle: SetToggle) {
    const drawing = createModelDrawing(meshes, canvas);
    const byName = new Map(meshes.map(mesh => [mesh.name, mesh]));
    const plug = byName.get("PowerPlug");
    const pencil = byName.get("Pencil");
    const tools = {
        PowerPlug: plug && createPowerPlug(plug, byName.get("PowerCable"), onToggle),
        Pencil: pencil && createPencil(pencil, byName.get("PencilLead"), byName.get("PencilMagnet"), bounds, drawing, onToggle),
    };
    let active: (typeof tools)[ToolName];

    function get(name?: string) {
        return name === "PowerPlug" || name === "Pencil" ? tools[name] : undefined;
    }

    return {
        get active() { return !!active; },
        action(name: string) { return get(name)?.action; },
        begin(name: string | undefined, point: ModelPoint, view: ModelView) {
            active = get(name);
            active?.begin(point, view);
            return !!active;
        },
        move(point: ModelPoint, view: ModelView) {
            active?.move(point, view);
        },
        end(point: ModelPoint | undefined, view: ModelView) {
            active?.end(point, view);
            active = undefined;
        },
        toggle(name: string) {
            get(name)?.toggle();
        },
        update(view: ModelView, delta: number, animate: boolean, phase: number) {
            tools.PowerPlug?.update(view, delta, animate);
            drawing.updateCableStrokes();
            tools.Pencil?.update(view, delta, animate, animate ? phase : 0.8);
        },
        resize: drawing.resize,
        setPowered: drawing.setPowered,
        dispose: drawing.dispose,
    };
}
