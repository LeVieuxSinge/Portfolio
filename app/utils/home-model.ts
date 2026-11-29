import { Box3, Color, DirectionalLight, DoubleSide, Euler, Group, HemisphereLight, LoadingManager, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PMREMGenerator, Quaternion, Scene, ShaderChunk, Spherical, Texture, Vector2, Vector3, WebGLRenderer } from "three";
import type { Material, WebGLCubeRenderTarget } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import decoderWrapper from "three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url";
import decoderWasm from "three/addons/libs/draco/gltf/draco_decoder.wasm?url";
import { createModelControls } from "./home-model-controls";
import { createInkRenderer, createPowerSpread } from "./home-model-ink";
import { createModelScreen } from "./home-model-screen";
import { createHomeTools } from "./home-model-tools";
import type { ModelToggle } from "./home-model-tools";

const floatPeriod = 6000;
const maxPixelRatio = 1.5;
const pointerYaw = MathUtils.degToRad(12);
const pointerPitch = MathUtils.degToRad(8);
const orbitRadiansPerPixel = 0.0045;
const orbitDamping = 14;
const bakedAoBoost = 1.3;
const boostedAoFragment = ShaderChunk.aomap_fragment.replace(
    "reflectedLight.indirectDiffuse *= ambientOcclusion;",
    /* glsl */ `ambientOcclusion = clamp( 1.0 - ( 1.0 - ambientOcclusion ) * ${bakedAoBoost.toFixed(2)}, 0.0, 1.0 );
    reflectedLight.indirectDiffuse *= ambientOcclusion;`,
);

function materialTextures(materials: Iterable<Material>) {
    const textures = new Set<Texture>();
    for (const material of materials) {
        for (const value of Object.values(material)) {
            if (value instanceof Texture) textures.add(value);
        }
    }
    return textures;
}

function disposeMeshes(meshes: Mesh[], retained: Iterable<Material> = []) {
    for (const geometry of new Set(meshes.map(mesh => mesh.geometry))) geometry.dispose();
    const materials = new Set([...meshes.flatMap(mesh => mesh.material), ...retained]);
    const textures = materialTextures(materials);
    for (const material of materials) material.dispose();
    for (const texture of textures) texture.dispose();
}

/** Fetch independently of navigation and release the decoder as soon as parsing settles. */
async function loadModel(url: string, signal: AbortSignal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`Homepage model returned HTTP ${response.status}`);

    const data = await response.arrayBuffer();
    signal.throwIfAborted();

    const manager = new LoadingManager();
    const abortDecoderRequests = () => manager.abort();
    signal.addEventListener("abort", abortDecoderRequests, { once: true });

    const decoder = new DRACOLoader(manager).setDecoderPath({ js: decoderWrapper, wasm: decoderWasm }).setWorkerLimit(2);
    try {
        const gltf = await new GLTFLoader().setDRACOLoader(decoder).parseAsync(data, new URL(".", response.url).href);
        return gltf.scene;
    }
    finally {
        signal.removeEventListener("abort", abortDecoderRequests);
        decoder.dispose();
    }
}

/** Own the transparent renderer and the model's framing, pose, and GPU resources. */
export async function createHomeScene(
    canvas: HTMLCanvasElement,
    drawingCanvas: HTMLCanvasElement,
    assetBase: string,
    signal: AbortSignal,
    buttons: NodeListOf<HTMLButtonElement>,
    onToggle: (name: ModelToggle, on: boolean) => void,
) {
    const context = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!context) return;

    const renderer = new WebGLRenderer({ canvas, context, alpha: true });
    renderer.setClearColor(0x000000, 0);
    const colors = getComputedStyle(canvas);
    const paperColor = new Color(colors.getPropertyValue("--color-paper").trim());
    const lineColor = new Color(colors.getPropertyValue("--color-line").trim());
    const screenColor = new Color(colors.getPropertyValue("--color-frontend").trim());
    const inkRenderer = createInkRenderer(renderer, paperColor, lineColor, screenColor);
    const meshes: Mesh[] = [];
    const retained = new Set<Material>();
    let environment: WebGLCubeRenderTarget | undefined;
    let disposeTools: (() => void) | undefined;
    let disposeScreen: (() => void) | undefined;
    let disposed = false;
    function dispose() {
        if (disposed) return;

        disposed = true;
        renderer.setAnimationLoop(null);
        disposeTools?.();
        disposeScreen?.();
        disposeMeshes(meshes, retained);
        retained.clear();
        inkRenderer.dispose();
        environment?.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
    }

    signal.addEventListener("abort", dispose, { once: true });
    try {
        const model = await loadModel(`${assetBase}models/model.glb`, signal);
        model.traverse((child) => {
            if (child instanceof Mesh) meshes.push(child);
        });
        if (signal.aborted) {
            disposeMeshes(meshes);
            return;
        }

        const bounds = new Box3().setFromObject(model);
        const size = bounds.getSize(new Vector3());
        const scale = 1 / size.y;
        // Frame the height through the camera while leaving the authored orbit origin intact.
        const frameCenterY = (bounds.min.y + bounds.max.y) * scale / 2;

        const pivot = new Group();
        pivot.scale.setScalar(scale);
        pivot.add(model);
        const spread = createPowerSpread();
        const screenMesh = meshes.find(mesh => mesh.name === "Screen");
        const screen = createModelScreen(renderer, screenMesh, paperColor, lineColor, screenColor, redrawStillFrame);
        const screenGlass = screen && meshes.find(mesh => mesh.name === "ScreenGlass");
        disposeScreen = screen?.dispose;
        if (screen) retained.add(screen.material);
        const controls = createModelControls(meshes, buttons, {
            onPowerChange(on) {
                spread.set(on);
                screen?.setAwake(on);
                onToggle("PowerKnob", on);
            },
            onPress: name => screen?.press(name, motion === "floating"),
            onHoldChange: held => screen?.setHeld(held),
            onOrbit: (x, y) => screen?.orbitBy(x, y),
        });
        const tools = createHomeTools(meshes, bounds, drawingCanvas, onToggle);
        disposeTools = tools.dispose;

        // Red identifies the controls and green identifies the solid white power switch.
        const body = new MeshBasicMaterial({ color: 0x000000, side: DoubleSide, toneMapped: false });
        const control = new MeshBasicMaterial({ color: 0xff0000, side: DoubleSide, toneMapped: false });
        const power = new MeshBasicMaterial({ color: 0xffff00, side: DoubleSide, toneMapped: false });
        // Hide the glass surface in the outline pass while keeping its attached pencil marks.
        const glassInk = screenGlass && new MeshBasicMaterial({ side: DoubleSide, visible: false });
        for (const material of [body, control, power]) retained.add(material);
        if (glassInk) retained.add(glassInk);
        const appearances = meshes.map((mesh) => {
            const authored = mesh.material;
            for (const material of [authored].flat()) retained.add(material);
            if (screen && mesh === screenMesh) {
                mesh.material = screen.material;
                return { mesh, ink: screen.material, authored: screen.material };
            }
            const isControl = controls.has(mesh.name === "PencilLead" ? "Pencil" : mesh.name);
            let ink = body;
            if (isControl) ink = mesh.name === "PowerKnob" ? power : control;
            if (glassInk && mesh === screenGlass) ink = glassInk;
            mesh.material = ink;
            return { mesh, ink, authored };
        });
        for (const material of retained) {
            if (!(material instanceof MeshStandardMaterial) || !material.aoMap) continue;

            material.onBeforeCompile = (shader) => {
                shader.fragmentShader = shader.fragmentShader.replace("#include <aomap_fragment>", boostedAoFragment);
            };
        }
        const scene = new Scene();
        scene.add(pivot);
        const ambient = new HemisphereLight(0xffffff, 0x777777, 0.665);
        const key = new DirectionalLight(0xffffff, 1.15);
        key.position.set(3, 5, 7);
        const rearFill = new DirectionalLight(0xffffff, 0.62);
        rearFill.position.set(-3, 3, -6);
        scene.add(ambient, key, rearFill);

        // Give the metallic gears a broad studio reflection behind the device.
        if (renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float")) {
            const room = new RoomEnvironment();
            const pmrem = new PMREMGenerator(renderer);
            try {
                environment = pmrem.fromScene(room);
            }
            finally {
                room.dispose();
                pmrem.dispose();
            }
        }
        scene.environmentIntensity = 0.266;
        scene.environmentRotation.y = Math.PI;

        function setPowered(powered: boolean) {
            for (const { mesh, ink, authored } of appearances) mesh.material = powered ? authored : ink;
            screen?.setOutlinePass(!powered);
            ambient.visible = key.visible = rearFill.visible = powered;
            scene.environment = powered ? environment?.texture ?? null : null;
            tools.setPowered(powered);
        }
        setPowered(false);

        const knob = meshes.find(mesh => mesh.name === "PowerKnob");
        const origin = knob ? model.worldToLocal(knob.getWorldPosition(new Vector3())) : new Vector3();
        const restingReach = bounds.max.clone().sub(origin).max(origin.clone().sub(bounds.min)).length();
        const looseParts = meshes.filter(mesh => mesh.name === "PowerPlug" || mesh.name === "Pencil");
        for (const mesh of looseParts) mesh.geometry.computeBoundingSphere();
        const partCenter = new Vector3();

        const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
        const view = { camera, width: 0, height: 0 };
        const orbit = new Spherical(7, Math.PI / 2, 0);
        const orbitTarget = orbit.clone();
        const cameraRight = new Vector3();
        const cameraUp = new Vector3();
        const lookAngles = new Euler();
        const look = new Quaternion();
        const cameraInverse = new Quaternion();
        const modelWidth = Math.hypot(size.x, size.z) * scale;

        let elapsed = 0;
        let previousFrame: number | undefined;
        let motion: "paused" | "still" | "floating" = "paused";
        let mobileView: boolean | undefined;
        const pointerTarget = new Vector2();
        const pointerOffset = new Vector2();
        const pointerTravel = new Vector2();

        function updateCamera() {
            camera.position.setFromSpherical(orbit);
            camera.lookAt(0, 0, 0);
            camera.updateMatrixWorld();
            cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
            cameraUp.setFromMatrixColumn(camera.matrixWorld, 1);
            cameraInverse.copy(camera.quaternion).invert();
        }

        function draw(delta = 0) {
            const phase = (elapsed / floatPeriod) * Math.PI * 2;
            const bob = Math.sin(phase);
            pivot.position.copy(cameraRight).multiplyScalar(pointerOffset.x * pointerTravel.x);
            pivot.position.addScaledVector(cameraUp, pointerOffset.y * pointerTravel.y);
            pivot.position.y += bob * 0.025;
            pivot.rotation.set(bob * 0.035, bob * 0.065, 0);
            look.setFromEuler(lookAngles.set(-pointerOffset.y * pointerPitch, pointerOffset.x * pointerYaw, 0));
            pivot.quaternion.premultiply(look.premultiply(camera.quaternion).multiply(cameraInverse));
            const animate = motion === "floating";
            controls.update(delta, animate);
            tools.update(view, delta, animate, phase);
            screen?.render(delta, animate, controls.screenSettings);
            const powered = spread.update(delta, animate);
            let reach = restingReach;
            if (powered > 0 && powered < 1) {
                for (const mesh of looseParts) {
                    const sphere = mesh.geometry.boundingSphere!;
                    model.worldToLocal(mesh.localToWorld(partCenter.copy(sphere.center)));
                    reach = Math.max(reach, partCenter.distanceTo(origin) + sphere.radius);
                }
            }
            inkRenderer.render(scene, camera, model, powered, origin, reach, setPowered);
            if (view.width && view.height) controls.layout(camera, view.width, view.height);
        }

        function frame(time: number) {
            const delta = time - (previousFrame ?? time);
            if (!tools.active) {
                elapsed = (elapsed + delta) % floatPeriod;
                pointerOffset.lerp(pointerTarget, 1 - Math.exp(-Math.min(delta, 64) / 120));
            }
            if (orbit.theta !== orbitTarget.theta || orbit.phi !== orbitTarget.phi) {
                const seconds = Math.min(delta, 64) / 1000;
                orbit.theta = MathUtils.damp(orbit.theta, orbitTarget.theta, orbitDamping, seconds);
                orbit.phi = MathUtils.damp(orbit.phi, orbitTarget.phi, orbitDamping, seconds);
                if (Math.abs(orbit.theta - orbitTarget.theta) + Math.abs(orbit.phi - orbitTarget.phi) < 0.0001) orbit.copy(orbitTarget);
                updateCamera();
            }
            previousFrame = time;
            draw(delta);
        }

        function redrawStillFrame() {
            if (motion === "still") draw();
        }

        updateCamera();
        screen?.render(0, false, controls.screenSettings);
        await inkRenderer.preparePowered(scene, camera, materialTextures(retained), setPowered, signal);

        return {
            resize(width: number, height: number, heightRatio: number, mobile: boolean) {
                if (!width || !height) return;

                if (mobile !== mobileView) {
                    mobileView = mobile;
                    if (mobile) orbit.setFromVector3(new Vector3(2.8, 1.45, 7)).radius = 7;
                    else orbit.set(7, Math.PI / 2, 0);
                    orbitTarget.copy(orbit);
                    updateCamera();
                }
                view.width = width;
                view.height = height;
                const aspect = width / height;
                const halfHeight = Math.max(1 / heightRatio, modelWidth / (0.81 * aspect)) / 2;
                const unitsPerPixel = (2 * halfHeight) / height;
                const lift = 2 * halfHeight * (mobile ? 0.07 : 0.05);
                pointerTravel.set(Math.min(24, width * 0.03), Math.min(16, height * 0.04)).multiplyScalar(unitsPerPixel);
                camera.left = -halfHeight * aspect;
                camera.right = halfHeight * aspect;
                camera.top = frameCenterY - lift + halfHeight;
                camera.bottom = frameCenterY - lift - halfHeight;
                camera.updateProjectionMatrix();
                const pixelRatio = Math.min(window.devicePixelRatio, maxPixelRatio);
                renderer.setDrawingBufferSize(width, height, pixelRatio);
                inkRenderer.resize(width, height);
                tools.resize(view, pixelRatio);
                draw();
            },
            setPointer(x: number, y: number) {
                pointerTarget.set(MathUtils.clamp(x, -1, 1), MathUtils.clamp(y, -1, 1));
            },
            orbitBy(dx: number, dy: number) {
                if (mobileView) return;
                orbitTarget.theta -= dx * orbitRadiansPerPixel;
                orbitTarget.phi = MathUtils.clamp(orbitTarget.phi - dy * orbitRadiansPerPixel, 0.3, Math.PI - 0.3);
                if (motion === "still") {
                    orbit.copy(orbitTarget);
                    updateCamera();
                    draw();
                }
            },
            pickControl(x: number, y: number) {
                return controls.pick(x, y, camera);
            },
            toolAction: tools.action,
            beginControl(x: number, y: number, touchTarget?: string) {
                const name = controls.pick(x, y, camera) ?? touchTarget;
                const began = tools.begin(name, { x, y }, view) || controls.begin(name, x, y, camera);
                if (began) {
                    orbitTarget.copy(orbit);
                    redrawStillFrame();
                }
                return began;
            },
            moveControl(x: number, y: number) {
                if (tools.active) tools.move({ x, y }, view);
                else controls.move(x, y);
                redrawStillFrame();
            },
            endControl(releasePoint?: { x: number; y: number }) {
                if (tools.active) tools.end(releasePoint, view);
                else controls.end(releasePoint);
                redrawStillFrame();
            },
            activateControl(name: string) {
                if (!controls.activate(name)) tools.toggle(name);
                redrawStillFrame();
            },
            keyControl(name: string, key: string, down: boolean) {
                const handled = controls.key(name, key, down);
                if (handled) redrawStillFrame();
                return handled;
            },
            releaseControls(name?: string) {
                controls.release(name);
                redrawStillFrame();
            },
            setMotion(mode: "paused" | "still" | "floating") {
                motion = mode;
                renderer.setAnimationLoop(null);
                previousFrame = undefined;
                if (mode === "paused") return;

                if (mode === "still" && !tools.active) {
                    elapsed = 0;
                    pointerOffset.set(0, 0);
                    orbit.copy(orbitTarget);
                    updateCamera();
                }
                draw();
                if (mode === "floating") renderer.setAnimationLoop(frame);
            },
            dispose,
        };
    }
    catch (error) {
        if (!signal.aborted) dispose();
        throw error;
    }
    finally {
        signal.removeEventListener("abort", dispose);
    }
}
