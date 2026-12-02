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
