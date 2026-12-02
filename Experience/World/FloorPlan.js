// The room's floor plan in room space (the room group's local space).
//
// The floor is a square turned ~35 deg in room space, so positions on it are given in
// floor coordinates: (s, t) from the front corner, s toward the left corner (the desk
// side), t toward the right corner (the wardrobe side), both 0..1. The furniture
// footprints used to place things were measured from the model's geometry in these
// coordinates: desk s .77-1 / t .06-.45 (top y 1.12), chair s .56-.77 / t .14-.32 (seat
// top y 1.01, backrest s .56-.61), low table s .16-.48 / t .27-.54, bed s .31-1 /
// t .66-1 (mattress top y .83, pillows s .81-.93), wardrobe s .02-.3 / t .88-1. Walls
// stand along s = 1 and t = 1; their tops are at y 3.46.
export const FLOOR_Y = 0.22; // top of the floor
export const WALL_TOP_Y = 3.46;
const FRONT = [0.18, 3.56];
const TO_LEFT = [-3.63, -2.57]; // +s across the whole floor
const TO_RIGHT = [3.13, -4.41]; // +t across the whole floor

export const onFloor = (s, t) => [
    FRONT[0] + TO_LEFT[0] * s + TO_RIGHT[0] * t,
    FRONT[1] + TO_LEFT[1] * s + TO_RIGHT[1] * t,
];

// Yaw (rotation.y) that turns an object's +Z (its front) toward +s or +t.
export const YAW_S = Math.atan2(TO_LEFT[0], TO_LEFT[1]);
export const YAW_T = Math.atan2(TO_RIGHT[0], TO_RIGHT[1]);

// Room space (x, z) back to floor coordinates [s, t].
const DET = TO_LEFT[0] * TO_RIGHT[1] - TO_LEFT[1] * TO_RIGHT[0];
export const toFloor = (x, z) => {
    const dx = x - FRONT[0];
    const dz = z - FRONT[1];
    return [(dx * TO_RIGHT[1] - dz * TO_RIGHT[0]) / DET, (TO_LEFT[0] * dz - TO_LEFT[1] * dx) / DET];
};

// Open floor the cat can run about on (laser play), with room for its body: the strip
// along the open front edge, the strip in front of the desk, the floor between the low
// table, the bed and the wardrobe, and the gap between the table and the bed.
export const FREE = [
    { s: [0.04, 0.12], t: [0.04, 0.84] },
    { s: [0.04, 0.5], t: [0.04, 0.21] },
    { s: [0.04, 0.27], t: [0.59, 0.83] },
    { s: [0.12, 0.44], t: [0.585, 0.625] },
];
export const inFree = (s, t) => FREE.some((r) => s >= r.s[0] && s <= r.s[1] && t >= r.t[0] && t <= r.t[1]);
// The nearest point of open floor to (s, t) and how far it is (in floor units).
export const nearestFree = (s, t) => {
    let best = null;
    FREE.forEach((r) => {
        const cs = Math.min(Math.max(s, r.s[0]), r.s[1]);
        const ct = Math.min(Math.max(t, r.t[0]), r.t[1]);
        const d = Math.hypot(cs - s, ct - t);
        if (!best || d < best.d) best = { s: cs, t: ct, d };
    });
    return best;
};

// Furniture a straight run across the open floor could cut through: the low table
// (with its cushions) and the bed.
const BLOCKS = [
    { s: [0.13, 0.5], t: [0.23, 0.57] },
    { s: [0.28, 1], t: [0.63, 1] },
];
const crosses = (a, b, r) => {
    // Sample the segment: the boxes are large next to the steps.
    for (let i = 1; i < 16; i++) {
        const k = i / 16;
        const s = a[0] + (b[0] - a[0]) * k;
        const t = a[1] + (b[1] - a[1]) * k;
        if (s > r.s[0] && s < r.s[1] && t > r.t[0] && t < r.t[1]) return true;
    }
    return false;
};
// Waypoints (floor coordinates) from a to b on open floor: straight if nothing is in
// the way, otherwise out to the front strip, along it, and in again.
export const floorRoute = (a, b) => {
    if (!BLOCKS.some((r) => crosses(a, b, r))) return [b];
    const lane = 0.08;
    return [[lane, a[1]], [lane, b[1]], b];
};
