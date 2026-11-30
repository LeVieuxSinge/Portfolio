import { MathUtils, Vector3 } from "three";

export type ScreenShape = "sphere" | "cylinder" | "cube" | "plane";

const faceGrid = 12;
const particleCount = 6 * faceGrid ** 2;
const shapeScale = 1.1;
const programmingScale = shapeScale * 1.2;

function layout() {
    const positions = new Float32Array(particleCount * 3);
    const directions = new Float32Array(positions.length);
    return { positions, directions };
}

export function createScreenLayouts() {
    const sphere = layout();
    const sphereRadius = 0.77 * shapeScale;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < particleCount; i++) {
        const y = 1 - 2 * (i + 0.5) / particleCount;
        const radius = Math.sqrt(1 - y * y);
        const x = radius * Math.cos(i * goldenAngle);
        const z = radius * Math.sin(i * goldenAngle);
        sphere.positions.set([sphereRadius * x, sphereRadius * y, sphereRadius * z], i * 3);
        sphere.directions.set([x, y, z], i * 3);
    }

    const cube = layout();
    const halfSide = 0.55 * shapeScale;
    const cubePoint = new Vector3();
    for (let face = 0; face < 6; face++) {
        const axis = Math.floor(face / 2);
        const side = face % 2 === 0 ? -1 : 1;
        for (let row = 0; row < faceGrid; row++) {
            for (let column = 0; column < faceGrid; column++) {
                const offset = (face * faceGrid ** 2 + row * faceGrid + column) * 3;
                cubePoint.setComponent(axis, side * halfSide);
                cubePoint.setComponent((axis + 1) % 3, MathUtils.lerp(-halfSide, halfSide, (column + 0.5) / faceGrid));
                cubePoint.setComponent((axis + 2) % 3, MathUtils.lerp(-halfSide, halfSide, (row + 0.5) / faceGrid));
                cubePoint.toArray(cube.positions, offset);
                cube.directions[offset + axis] = side;
            }
        }
    }

    const plane = layout();
    const halfWidth = 0.93 * programmingScale;
    const halfHeight = 0.62 * programmingScale;
    for (let row = 0; row < 24; row++) {
        for (let column = 0; column < 36; column++) {
            const offset = (row * 36 + column) * 3;
            plane.positions.set([MathUtils.lerp(-halfWidth, halfWidth, column / 35), MathUtils.lerp(-halfHeight, halfHeight, row / 23), 0], offset);
            plane.directions[offset + 2] = 1;
        }
    }

    const cylinder = layout();
    const cylinderRadius = 0.59 * shapeScale;
    const cylinderHalfHeight = 0.69 * shapeScale;
    const ringCount = 24;
    const ringSize = 24;
    const sideCount = ringCount * ringSize;
    for (let row = 0; row < ringCount; row++) {
        const y = MathUtils.lerp(-cylinderHalfHeight, cylinderHalfHeight, (row + 0.5) / ringCount);
        for (let column = 0; column < ringSize; column++) {
            const angle = (column + (row % 2) * 0.5) * Math.PI * 2 / ringSize;
            const x = Math.cos(angle);
            const z = Math.sin(angle);
            const offset = (row * ringSize + column) * 3;
            cylinder.positions.set([x * cylinderRadius, y, z * cylinderRadius], offset);
            cylinder.directions.set([x, 0, z], offset);
        }
    }
    const capCount = (particleCount - sideCount) / 2;
    for (let i = 0; i < capCount; i++) {
        const radius = cylinderRadius * Math.sqrt((i + 0.5) / capCount);
        const x = Math.cos(i * goldenAngle) * radius;
        const z = Math.sin(i * goldenAngle) * radius;
        const top = (sideCount + i) * 3;
        const bottom = (sideCount + capCount + i) * 3;
        cylinder.positions.set([x, cylinderHalfHeight, z], top);
        cylinder.positions.set([x, -cylinderHalfHeight, z], bottom);
        cylinder.directions[top + 1] = 1;
        cylinder.directions[bottom + 1] = -1;
    }

    return { sphere, cylinder, cube, plane };
}
