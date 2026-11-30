import { MathUtils, Quaternion, Raycaster, Vector2, Vector3 } from "three";
import type { Mesh, OrthographicCamera } from "three";

// glTF positions are in metres. Apply travel in the authored parent space before scene scaling.
const sliderTravel = 0.07;
const powerTravel = 0.008;
const tapSlop = 8;
const joystickAngle = MathUtils.degToRad(20);
const joystickKeyStep = 0.2;
const knobAxis = new Vector3(0, 1, 0);

export interface ScreenControlSettings {
    readonly hue: number;
    readonly amplitude: number;
    readonly speed: number;
}

interface ModelControlActions {
    onPowerChange: (on: boolean) => void;
    onPress: (name: string) => void;
    onHoldChange: (held: boolean) => void;
    onOrbit: (x: number, y: number) => void;
}

function pressDepth(name: string) {
    if (name === "PrimaryButton" || name === "SecondaryButton") return 0.002;
    return /^MetaButton0[1-4]$/.test(name) ? 0.001 : 0;
}

export function createModelControls(
    meshes: Mesh[],
    buttons: NodeListOf<HTMLButtonElement>,
    { onPowerChange, onPress, onHoldChange, onOrbit }: ModelControlActions,
) {
    const controls = new Map([...buttons].flatMap((element) => {
        const name = element.dataset.modelControl!;
        const mesh = meshes.find(part => part.name === name);
        if (!mesh) {
            element.hidden = true;
            return [];
        }

        mesh.geometry.computeBoundingBox();
        const bounds = mesh.geometry.boundingBox!.clone();
        if (name === "Pencil") {
            const lead = meshes.find(part => part.name === "PencilLead");
            if (lead) {
                lead.geometry.computeBoundingBox();
                lead.updateMatrix();
                bounds.union(lead.geometry.boundingBox!.clone().applyMatrix4(lead.matrix));
            }
        }
        const { min, max } = bounds;
        const corners = Array.from({ length: 8 }, (_, i) => new Vector3(
            i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z,
        ));

        const control = {
            mesh, element, corners, rest: mesh.position.clone(), rotation: mesh.quaternion.clone(),
            pressDepth: pressDepth(name), pressed: false, pressKey: undefined as string | undefined, depth: 0, value: 0,
        };
        return [[name, control] as const];
    }));
    type Control = NonNullable<ReturnType<typeof controls.get>>;
    const ray = new Raycaster();
    const ndc = new Vector2();
    const projected = new Vector3();
    const axis = new Vector3();
    const rotation = new Quaternion();
    const joystick = new Vector2();
    const tilt = new Vector2();
    let width = 1;
    let height = 1;
    let powerOn = false;
    let gesture: { name: string; control: Control; start: Vector2; value: number; right: Vector2; up: Vector2; moved: boolean } | undefined;

    const screenSettings: ScreenControlSettings = {
        get hue() { return (controls.get("SliderKnob")?.value ?? 0) / sliderTravel; },
        get amplitude() { return knobSetting("SoundKnob"); },
        get speed() { return knobSetting("SpeedKnob"); },
    };

    function knobSetting(name: string) {
        return ((controls.get(name)?.value ?? 0) / Math.PI + 1) / 2;
    }

    function setPressed(name: string, control: Control, pressed: boolean) {
        if (control.pressed === pressed) return;

        control.pressed = pressed;
        if (name === "SecondaryButton") onHoldChange(pressed);
    }

    function activate(name: string) {
        const control = controls.get(name);
        if (!control) return false;

        if (name === "PowerKnob") {
            powerOn = !powerOn;
            onPowerChange(powerOn);
        }
        else {
            if (!control.pressDepth) return false;
            if (name !== "SecondaryButton") onPress(name);
        }
        return true;
    }

    function layout(camera: OrthographicCamera, viewportWidth: number, viewportHeight: number) {
        width = viewportWidth;
        height = viewportHeight;
        for (const { mesh, element, corners } of controls.values()) {
            let left = Infinity;
            let right = -Infinity;
            let top = Infinity;
            let bottom = -Infinity;
            for (const corner of corners) {
                projected.copy(corner).applyMatrix4(mesh.matrixWorld).project(camera);
                const x = (projected.x + 1) * width / 2;
                const y = (1 - projected.y) * height / 2;
                left = Math.min(left, x);
                right = Math.max(right, x);
                top = Math.min(top, y);
                bottom = Math.max(bottom, y);
            }
            element.style.transform = `translate3d(${(left + right) / 2}px, ${(top + bottom) / 2}px, 0) translate(-50%, -50%)`;
            element.style.width = `${Math.max(26, right - left + 4)}px`;
            element.style.height = `${Math.max(26, bottom - top + 4)}px`;
        }
    }

    function projectParentPoint(control: Control, point: Vector3, camera: OrthographicCamera) {
        point.applyMatrix4(control.mesh.parent!.matrixWorld).project(camera);
        return new Vector2((point.x + 1) * width / 2, (1 - point.y) * height / 2);
    }

    function pick(x: number, y: number, camera: OrthographicCamera) {
        ndc.set((2 * x) / width - 1, 1 - (2 * y) / height);
        ray.setFromCamera(ndc, camera);
        const part = ray.intersectObjects(meshes, false)[0]?.object.name;
        const hit = part === "PencilLead" ? "Pencil" : part;
        return hit && controls.has(hit) ? hit : undefined;
    }

    function begin(name: string | undefined, x: number, y: number, camera: OrthographicCamera) {
        const control = name ? controls.get(name) : undefined;
        if (!control || !name) return false;

        const origin = projectParentPoint(control, control.rest.clone(), camera);
        const distance = name === "SliderKnob" ? sliderTravel : 0.026;
        const right = projectParentPoint(control, control.rest.clone().add(new Vector3(distance, 0, 0)), camera).sub(origin);
        const up = projectParentPoint(control, control.rest.clone().add(new Vector3(0, distance, 0)), camera).sub(origin);
        gesture = { name, control, start: new Vector2(x, y), value: control.value, right, up, moved: false };
        if (name === "Joystick") joystick.set(0, 0);
        setPressed(name, control, true);
        return true;
    }

    function move(x: number, y: number) {
        if (!gesture) return;

        const { name, control, start, value, right, up } = gesture;
        const dx = x - start.x;
        const dy = y - start.y;
        if (name === "PowerKnob" || control.pressDepth) {
            if (Math.hypot(dx, dy) > tapSlop) gesture.moved = true;
        }
        else if (name === "Joystick") {
            const previousX = joystick.x;
            const previousY = joystick.y;
            const area = right.x * up.y - right.y * up.x;
            if (Math.abs(area) >= 32) {
                joystick.set((dx * up.y - dy * up.x) / area, (right.x * dy - right.y * dx) / area);
            }
            else joystick.set(dx / 30, -dy / 30);
            joystick.clampLength(0, 1);
            onOrbit(joystick.x - previousX, joystick.y - previousY);
        }
        else if (name === "SliderKnob") {
            const length = right.length();
            const travel = length > 1 ? (dx * right.x + dy * right.y) / (length * Math.max(10, length)) : dx / 12;
            control.value = MathUtils.clamp(value + travel * sliderTravel, 0, sliderTravel);
        }
        else if (name === "SoundKnob" || name === "SpeedKnob") {
            const travel = name === "SpeedKnob" ? dx : dx - dy;
            control.value = MathUtils.clamp(value + travel * Math.PI / 150, -Math.PI, Math.PI);
        }
    }

    function end(releasePoint?: { x: number; y: number }) {
        if (gesture) {
            setPressed(gesture.name, gesture.control, Boolean(gesture.control.pressKey));
            if (releasePoint && !gesture.moved && Math.hypot(releasePoint.x - gesture.start.x, releasePoint.y - gesture.start.y) <= tapSlop) {
                activate(gesture.name);
            }
        }
        gesture = undefined;
        joystick.set(0, 0);
    }

    function key(name: string, key: string, down: boolean) {
        const control = controls.get(name);
        if (!control || name === "PowerKnob" || name === "PowerPlug" || name === "Pencil") return false;
        if (control.pressDepth && (key === "Enter" || key === " ")) {
            if (down) {
                control.pressKey ??= key;
                setPressed(name, control, true);
            }
            else if (key === control.pressKey) {
                control.pressKey = undefined;
                setPressed(name, control, gesture?.control === control);
                activate(name);
            }
            return true;
        }
        if (control.pressDepth) return false;

        const x = Number(key === "ArrowRight") - Number(key === "ArrowLeft");
        const y = Number(key === "ArrowUp") - Number(key === "ArrowDown");
        if (!x && !y) return false;

        if (name === "Joystick") {
            joystick.set(down ? x : 0, down ? y : 0);
            if (down) onOrbit(x * joystickKeyStep, y * joystickKeyStep);
        }
        else if (down && name === "SliderKnob") control.value = MathUtils.clamp(control.value + (x || y) * 0.001, 0, sliderTravel);
        else if (down) control.value = MathUtils.clamp(control.value + (x || y) * Math.PI / 12, -Math.PI, Math.PI);
        return true;
    }

    function release(name?: string) {
        if (!name) end();
        if (name === "Joystick") joystick.set(0, 0);
        for (const [id, control] of controls) {
            if (!name || id === name) {
                control.pressKey = undefined;
                setPressed(id, control, false);
            }
        }
    }

    function update(delta: number, animate: boolean) {
        const weight = animate ? 1 - Math.exp(-Math.min(delta, 64) / 26) : 1;
        tilt.lerp(joystick, weight);
        for (const [name, control] of controls) {
            const { mesh, rest } = control;
            if (control.pressDepth) {
                const depth = control.pressed ? control.pressDepth : 0;
                control.depth = MathUtils.lerp(control.depth, depth, weight);
                if (Math.abs(control.depth - depth) < 0.000001) control.depth = depth;
                mesh.position.z = rest.z - control.depth;
            }
            else if (name === "Joystick") {
                // Prepend the tilt in parent space so the authored pivot and resting rotation are preserved.
                axis.set(-tilt.y, tilt.x, 0).normalize();
                mesh.quaternion.copy(control.rotation);
                if (tilt.lengthSq() > 0) mesh.quaternion.premultiply(rotation.setFromAxisAngle(axis, tilt.length() * joystickAngle));
            }
            else if (name === "SliderKnob") mesh.position.x = rest.x + control.value;
            else if (name === "PowerKnob") {
                const target = powerOn ? powerTravel : 0;
                control.value = MathUtils.lerp(control.value, target, weight);
                if (Math.abs(control.value - target) < 0.000001) control.value = target;
                mesh.position.x = rest.x + control.value;
            }
            else if (name === "SoundKnob" || name === "SpeedKnob") {
                // The speed knob turns clockwise as its setting increases.
                const angle = name === "SpeedKnob" ? -control.value : control.value;
                mesh.quaternion.copy(control.rotation).multiply(rotation.setFromAxisAngle(knobAxis, angle));
            }
        }
    }

    return { begin, move, end, key, release, update, layout, pick, activate, screenSettings, has: (name: string) => controls.has(name) };
}
