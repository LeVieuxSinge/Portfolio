import { spring } from "animejs/easings/spring";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, MathUtils, OrthographicCamera, Points, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget } from "three";
import type { Mesh, WebGLRenderer } from "three";
import type { ScreenControlSettings } from "./home-model-controls";
import { createScreenLayouts } from "./home-model-screen-shapes";
import type { ScreenShape } from "./home-model-screen-shapes";

const wakeDuration = 400;
const morphDuration = 700;
const shapeSpring = spring({ stiffness: 250, damping: 22 });
const pulseDuration = 900;
const pulseSpringParameters = { stiffness: 340, damping: 14 };
const pulseSpring = spring(pulseSpringParameters);
const kickSpring = spring({ ...pulseSpringParameters, velocity: 24 });
const staticPulseDuration = 150;
const idleAmplitude = 0.009;
const fullTurn = Math.PI * 2;
const maxPitch = MathUtils.degToRad(65);
const shapesByButton: Partial<Record<string, ScreenShape>> = {
    MetaButton01: "sphere",
    MetaButton02: "cylinder",
    MetaButton03: "cube",
    MetaButton04: "plane",
};

/** Drive an unlit screen surface with a particle texture shared by both model passes. */
export function createModelScreen(
    renderer: WebGLRenderer,
    mesh: Mesh | undefined,
    paperColor: Color,
    lineColor: Color,
    screenColor: Color,
    redraw: () => void,
) {
    if (!mesh) return;

    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (!bounds) return;

    const { x: width, y: height, z: thickness } = bounds.getSize(new Vector3());
    if (!(width > 0 && height > 0) || thickness > Math.min(width, height) * 0.01) return;

    const targetWidth = 512;
    const target = new WebGLRenderTarget(targetWidth, Math.max(1, Math.round(targetWidth * height / width)), { depthBuffer: false });
    const layouts = createScreenLayouts();
    const geometry = new BufferGeometry();
    const fromPosition = new BufferAttribute(layouts.sphere.positions.slice(), 3).setUsage(DynamicDrawUsage);
    const toPosition = new BufferAttribute(layouts.sphere.positions.slice(), 3).setUsage(DynamicDrawUsage);
    const fromDirection = new BufferAttribute(layouts.sphere.directions.slice(), 3).setUsage(DynamicDrawUsage);
    const toDirection = new BufferAttribute(layouts.sphere.directions.slice(), 3).setUsage(DynamicDrawUsage);
    geometry.setAttribute("position", fromPosition);
    geometry.setAttribute("targetPosition", toPosition);
    geometry.setAttribute("waveDirection", fromDirection);
    geometry.setAttribute("targetDirection", toDirection);

    const wave = {
        phase: { value: 0 },
        amplitude: { value: idleAmplitude },
        spatialFrequency: { value: 3.2 },
        activity: { value: 0 },
        morph: { value: 1 },
        pulseOffset: { value: 0 },
    };
    const particlesMaterial = new ShaderMaterial({
        uniforms: wave,
        blending: AdditiveBlending,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        vertexShader: /* glsl */ `
            attribute vec3 targetPosition;
            attribute vec3 waveDirection;
            attribute vec3 targetDirection;
            uniform float phase;
            uniform float amplitude;
            uniform float spatialFrequency;
            uniform float activity;
            uniform float morph;
            uniform float pulseOffset;
            varying float brightness;

            void main() {
                vec3 base = mix(position, targetPosition, morph);
                vec3 direction = mix(waveDirection, targetDirection, morph);
                direction *= inversesqrt(max(dot(direction, direction), 0.00001));
                vec3 inView = (modelViewMatrix * vec4(base, 1.0)).xyz;
                float sine = sin(dot(base, vec3(0.45, 0.86, 0.24)) * spatialFrequency - phase);
                vec3 displaced = base + direction * (amplitude * sine);

                if (pulseOffset != 0.0) {
                    vec3 seed = vec3(float(gl_VertexID)) + vec3(2.7, 18.6, 63.9);
                    vec3 scatter = fract(sin(seed) * 43758.5453) * 2.0 - 1.0;
                    vec3 outward = base + 0.38 * scatter + vec3(0.00001);
                    float travel = mix(0.30, 1.12, scatter.x * 0.5 + 0.5);
                    displaced += normalize(outward) * travel * pulseOffset;
                }

                gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
                float front = smoothstep(-0.85, 0.85, inView.z + 3.0);
                gl_PointSize = mix(4.2, 6.4, front);
                brightness = mix(1.0, mix(0.68, 1.0, front), activity);
            }
        `,
        fragmentShader: /* glsl */ `
            varying float brightness;
            void main() {
                float distanceFromCenter = length(gl_PointCoord - vec2(0.5));
                float core = 1.0 - smoothstep(0.27, 0.39, distanceFromCenter);
                float glow = 0.28 * (1.0 - smoothstep(0.29, 0.5, distanceFromCenter));
                gl_FragColor = vec4(vec3(brightness), max(core, glow));
            }
        `,
    });
    const particles = new Points(geometry, particlesMaterial);
    particles.frustumCulled = false;
    const scene = new Scene();
    scene.background = new Color(0x000000);
    scene.add(particles);
    const halfHeight = 1.28;
    const halfWidth = halfHeight * width / height;
    const camera = new OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, 0.1, 10);
    camera.position.z = 3;

    const displayUniforms = {
        particleMask: { value: target.texture },
        paperColor: { value: paperColor },
        screenColor: { value: screenColor },
        panelOrigin: { value: new Vector2(bounds.min.x, bounds.min.y) },
        panelSize: { value: new Vector2(width, height) },
        outlinePass: { value: true },
    };
    const material = new ShaderMaterial({
        name: "Screen",
        uniforms: displayUniforms,
        toneMapped: false,
        vertexShader: /* glsl */ `
            uniform vec2 panelOrigin;
            uniform vec2 panelSize;
            varying vec2 panelUv;
            void main() {
                panelUv = (position.xy - panelOrigin) / panelSize;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D particleMask;
            uniform vec3 paperColor;
            uniform vec3 screenColor;
            uniform bool outlinePass;
            varying vec2 panelUv;
            void main() {
                float light = texture2D(particleMask, panelUv).r;
                vec3 color = outlinePass ? vec3(0.0, 0.0, light) : mix(paperColor, screenColor, light);
                gl_FragColor = vec4(color, 1.0);
            }
        `,
    });

    const hueColor = screenColor.clone();
    const startColor = hueColor.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
    const white = new Color(0xffffff);
    let hue = 0;
    let awake = false;
    let wake = 0;
    let held = false;
    let shape: ScreenShape = "sphere";
    let morphElapsed = morphDuration;
    let pulseElapsed = pulseDuration;
    let pulseOrigin = 0;
    let pulseTimeout: ReturnType<typeof setTimeout> | undefined;
    let yaw = 0;
    let pitch = 0;
    let activeAmplitude = 0.5;
    let activeSpeed = 0.5;

    function retarget(from: BufferAttribute, to: BufferAttribute, next: Float32Array) {
        for (let i = 0; i < from.array.length; i++) {
            from.array[i] = MathUtils.lerp(from.array[i]!, to.array[i]!, wave.morph.value);
        }
        to.copyArray(next);
        from.needsUpdate = true;
        to.needsUpdate = true;
    }

    function clearPulse() {
        clearTimeout(pulseTimeout);
        pulseTimeout = undefined;
        pulseElapsed = pulseDuration;
    }

    return {
        material,
        setOutlinePass(outline: boolean) {
            displayUniforms.outlinePass.value = outline;
        },
        setAwake(on: boolean) {
            awake = on;
            if (!on) {
                clearPulse();
                held = false;
            }
        },
        setHeld(on: boolean) {
            held = awake && on;
        },
        orbitBy(x: number, y: number) {
            if (!awake) return;

            yaw += x * MathUtils.degToRad(55);
            pitch = MathUtils.clamp(pitch - y * MathUtils.degToRad(40), -maxPitch, maxPitch);
        },
        press(name: string, animate: boolean) {
            if (!awake) return;

            if (name === "PrimaryButton") {
                pulseOrigin = wave.pulseOffset.value;
                clearPulse();
                if (animate) pulseElapsed = 0;
                else {
                    pulseTimeout = setTimeout(() => {
                        clearPulse();
                        redraw();
                    }, staticPulseDuration);
                }
            }
            else {
                const next = shapesByButton[name];
                if (!next || next === shape) return;

                shape = next;
                retarget(fromPosition, toPosition, layouts[next].positions);
                retarget(fromDirection, toDirection, layouts[next].directions);
                morphElapsed = 0;
                wave.morph.value = 0;
            }
        },
        render(delta: number, animate: boolean, settings: ScreenControlSettings) {
            const dt = MathUtils.clamp(delta, 0, 64);
            if (awake) {
                activeAmplitude = settings.amplitude;
                activeSpeed = settings.speed;
                if (hue !== settings.hue) {
                    hue = settings.hue;
                    hueColor.setHSL(startColor.h + hue, startColor.s, startColor.l, SRGBColorSpace);
                }
            }

            wake = animate ? MathUtils.clamp(wake + (awake ? dt : -dt) / wakeDuration, 0, 1) : Number(awake);
            const energy = MathUtils.smoothstep(wake, 0, 1);
            const speed = activeSpeed ** 3;
            const rate = MathUtils.lerp(0.09, MathUtils.lerp(0.25, 2.2, speed), energy);
            if (animate && !held) wave.phase.value = (wave.phase.value + fullTurn * rate * dt / 1000) % fullTurn;
            wave.amplitude.value = MathUtils.lerp(idleAmplitude, 0.16 * activeAmplitude ** 2, energy);
            wave.spatialFrequency.value = MathUtils.lerp(3.2, MathUtils.lerp(3, 7, speed), energy);
            wave.activity.value = energy;
            morphElapsed = animate ? Math.min(morphDuration, morphElapsed + dt) : morphDuration;
            wave.morph.value = morphElapsed < morphDuration ? shapeSpring.solve(morphElapsed / 1000) : 1;
            pulseElapsed = animate ? Math.min(pulseDuration, pulseElapsed + dt) : pulseDuration;
            if (pulseElapsed < pulseDuration) {
                const time = pulseElapsed / 1000;
                const approach = pulseSpring.solve(time);
                // The difference of the two responses isolates the kick with no target displacement.
                const kick = kickSpring.solve(time) - approach;
                const kickStrength = 1 - 0.5 * MathUtils.clamp(pulseOrigin, 0, 1);
                wave.pulseOffset.value = pulseOrigin * (1 - approach) + kick * kickStrength;
            }
            else wave.pulseOffset.value = pulseTimeout === undefined ? 0 : 0.06;
            screenColor.copy(lineColor).lerp(hueColor, energy).lerp(white, energy * 0.28);
            particles.rotation.set(pitch, yaw, 0, "YXZ");

            const previousTarget = renderer.getRenderTarget();
            renderer.setRenderTarget(target);
            try {
                renderer.render(scene, camera);
            }
            finally {
                renderer.setRenderTarget(previousTarget);
            }
        },
        dispose() {
            clearPulse();
            geometry.dispose();
            particlesMaterial.dispose();
            target.dispose();
        },
    };
}
