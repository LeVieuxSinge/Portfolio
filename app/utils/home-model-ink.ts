import { DepthTexture, MathUtils, Matrix4, NoBlending, ShaderMaterial, Vector2, WebGLRenderTarget } from "three";
import type { Camera, Color, Object3D, Scene, Texture, Vector3, WebGLRenderer } from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const spreadDuration = 650;
const feather = 0.004;

export function createPowerSpread() {
    let target = 0;
    let progress = 0;
    return {
        set(on: boolean) {
            target = Number(on);
        },
        update(delta: number, animate: boolean) {
            if (!animate) progress = target;
            else if (progress < target) progress = Math.min(target, progress + delta / spreadDuration);
            else if (progress > target) progress = Math.max(target, progress - delta / spreadDuration);
            return MathUtils.smoothstep(progress, 0, 1);
        },
    };
}

/** Composite the outline and authored materials with a depth-aware wave. */
export function createInkRenderer(renderer: WebGLRenderer, paperColor: Color, lineColor: Color, screenColor: Color) {
    // The canvas context's antialias setting does not multisample offscreen passes.
    const samples = Math.min(4, renderer.capabilities.maxSamples);
    const depth = new DepthTexture(1, 1);
    const buffer = new WebGLRenderTarget(1, 1, { samples, depthTexture: depth });
    const powered = new WebGLRenderTarget(1, 1, { samples, resolveDepthBuffer: false });
    const bufferSize = new Vector2();
    const outlineStep = new Vector2();
    const clipToDevice = new Matrix4();
    const output = new ShaderMaterial({
        blending: NoBlending,
        depthTest: false,
        depthWrite: false,
        uniforms: {
            modelMask: { value: buffer.texture },
            modelDepth: { value: depth },
            authored: { value: powered.texture },
            clipToDevice: { value: clipToDevice },
            spreadOrigin: { value: null as Vector3 | null },
            spreadRadius: { value: 0 },
            feather: { value: feather },
            power: { value: 0 },
            outlineStep: { value: outlineStep },
            paperColor: { value: paperColor },
            lineColor: { value: lineColor },
            screenColor: { value: screenColor },
        },
        vertexShader: /* glsl */ `
            varying vec2 screenUv;
            void main() {
                screenUv = uv;
                gl_Position = vec4(position, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform sampler2D modelMask;
            uniform sampler2D modelDepth;
            uniform sampler2D authored;
            uniform mat4 clipToDevice;
            uniform vec3 spreadOrigin;
            uniform float spreadRadius;
            uniform float feather;
            uniform float power;
            uniform vec2 outlineStep;
            uniform vec3 paperColor;
            uniform vec3 lineColor;
            uniform vec3 screenColor;
            varying vec2 screenUv;

            void includeNeighbor(vec2 offset, inout vec4 expanded, inout vec3 surface) {
                vec2 uv = screenUv + offset;
                vec4 sampleMask = texture2D(modelMask, uv);
                if (sampleMask.a > surface.z) surface = vec3(uv, sampleMask.a);
                expanded = max(expanded, sampleMask);
            }

            vec4 outlineColor() {
                vec4 model = texture2D(modelMask, screenUv);
                vec4 expanded = model;
                vec3 surface = vec3(screenUv, model.a);
                vec2 x = vec2(outlineStep.x, 0.0);
                vec2 y = vec2(0.0, outlineStep.y);
                vec2 diagonal = outlineStep * 0.70710678;
                includeNeighbor(x, expanded, surface);
                includeNeighbor(-x, expanded, surface);
                includeNeighbor(y, expanded, surface);
                includeNeighbor(-y, expanded, surface);
                includeNeighbor(diagonal, expanded, surface);
                includeNeighbor(-diagonal, expanded, surface);
                diagonal.y = -diagonal.y;
                includeNeighbor(diagonal, expanded, surface);
                includeNeighbor(-diagonal, expanded, surface);

                // Red marks controls, green carries white ink, and blue carries the display.
                float outline = max(expanded.a - model.a, expanded.r - model.r);
                float coverage = expanded.a;
                float white = min(coverage, model.g);
                float line = min(coverage - white, outline);
                float dots = min(coverage - white - line, model.b);
                vec3 color = paperColor * (coverage - white - line - dots) + lineColor * line + vec3(white) + screenColor * dots;
                vec4 ink = vec4(color, coverage);
                if (power == 0.0 || coverage == 0.0) return ink;

                // Outside the silhouette, use the adjacent surface that produced the outline.
                vec2 depthUv = screenUv;
                float z = texture2D(modelDepth, depthUv).r;
                if (z >= 1.0) {
                    depthUv = surface.xy;
                    z = texture2D(modelDepth, depthUv).r;
                }
                vec4 device = clipToDevice * vec4(depthUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
                float d = distance(device.xyz / device.w, spreadOrigin);
                float reveal = 1.0 - smoothstep(spreadRadius - feather / 2.0, spreadRadius + feather / 2.0, d);
                return mix(ink, texture2D(authored, screenUv), reveal);
            }

            void main() {
                vec4 result = power == 1.0 ? texture2D(authored, screenUv) : outlineColor();
                // Convert the straight color to sRGB, then restore the canvas's premultiplied alpha.
                gl_FragColor = vec4(result.rgb / max(result.a, 0.00001), result.a);
                #include <colorspace_fragment>
                gl_FragColor.rgb *= result.a;
            }
        `,
    });
    const quad = new FullScreenQuad(output);

    return {
        async preparePowered(
            scene: Scene,
            camera: Camera,
            textures: Iterable<Texture>,
            setPowered: (powered: boolean) => void,
            signal: AbortSignal,
        ) {
            setPowered(true);
            try {
                // Compile against the powered pass's color space and lighting while entry is covered.
                renderer.setRenderTarget(powered);
                await renderer.compileAsync(scene, camera);
                signal.throwIfAborted();
                for (const texture of textures) renderer.initTexture(texture);
                renderer.render(scene, camera);
            }
            finally {
                if (!signal.aborted) {
                    setPowered(false);
                    renderer.setRenderTarget(null);
                }
            }
        },
        resize(width: number, height: number) {
            renderer.getDrawingBufferSize(bufferSize);
            buffer.setSize(bufferSize.x, bufferSize.y);
            powered.setSize(bufferSize.x, bufferSize.y);
            renderer.initRenderTarget(powered);
            outlineStep.set(1.75 / width, 1.75 / height);
        },
        render(
            scene: Scene,
            camera: Camera,
            device: Object3D,
            progress: number,
            origin: Vector3,
            reach: number,
            setPowered: (powered: boolean) => void,
        ) {
            output.uniforms.power!.value = progress;
            output.uniforms.spreadOrigin!.value = origin;
            output.uniforms.spreadRadius!.value = MathUtils.lerp(-feather / 2, reach + feather / 2, progress);
            try {
                if (progress < 1) {
                    renderer.setRenderTarget(buffer);
                    renderer.render(scene, camera);
                }
                if (progress > 0) {
                    setPowered(true);
                    renderer.setRenderTarget(powered);
                    renderer.render(scene, camera);
                }
                if (progress > 0 && progress < 1) {
                    clipToDevice.copy(device.matrixWorld).invert().multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
                }
            }
            finally {
                if (progress > 0) setPowered(false);
                renderer.setRenderTarget(null);
            }
            quad.render(renderer);
        },
        dispose() {
            buffer.dispose();
            powered.dispose();
            output.dispose();
            quad.dispose();
        },
    };
}
