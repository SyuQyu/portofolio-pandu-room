// Everything that comes into the room after the intro (World.spawnActors): the cat,
// the owner, the birds, his browser, the laser dot and the interactions. One chunk,
// loaded once the intro has played, so none of it weighs on the first load.
export { default as Cat } from "./Cat.js";
export { default as Guy } from "./Guy.js";
export { default as Birds } from "./Birds.js";
export { default as PcScreen } from "./PcScreen.js";
export { default as Interact } from "./Interact.js";
export { default as Laser } from "./Laser.js";
export { default as Radio } from "./Radio.js";
export { default as Weather } from "./Weather.js";
