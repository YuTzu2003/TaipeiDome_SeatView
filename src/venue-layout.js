// Angular spans follow the existing section bands. Angles are measured from
// home plate; the last two levels intentionally stop before the outfield.
export const tierArcs = {
  B1: [[-92, 92], [100, 260]],
  L2: [[-94, 94], [102, 258]],
  VIP: [[-78, -43], [43, 78]],
  L4: [[-88, 88]],
  L5: [[-85, 85]],
};

export function tierContainsAngle(tierId, radians) {
  const degrees = ((radians * 180 / Math.PI % 360) + 360) % 360;
  return tierArcs[tierId].some(([from, to]) => {
    const start = (from + 360) % 360;
    const end = (to + 360) % 360;
    return start <= end ? degrees >= start && degrees <= end : degrees >= start || degrees <= end;
  });
}

export function tierHeightOffset(tierId, radians) {
  const degrees = Math.abs(Math.atan2(Math.sin(radians), Math.cos(radians))) * 180 / Math.PI;
  const side = Math.min(degrees / 90, 1);
  const outfield = Math.max(0, (degrees - 100) / 80);
  if (tierId === 'B1') return -.7 * side - .5 * outfield;
  if (tierId === 'L2') return -1.8 * side - 2.2 * outfield;
  if (tierId === 'VIP') return -1.2 * side;
  if (tierId === 'L4') return -3.2 * side * side;
  if (tierId === 'L5') return -4.2 * side * side;
  return 0;
}
