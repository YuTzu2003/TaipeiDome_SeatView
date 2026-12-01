// Angular spans follow the existing section bands. Angles are measured from
// home plate; the last two levels intentionally stop before the outfield.
export const tierArcs = {
  B1: [[-100, 100], [100, 260]],
  L2: [[-102, 102], [102, 258]],
  // VIP is split into the lower home-side bank (301–317) and the narrow
  // outfield crown (S19–S34).  There are intentionally no VIP side sections.
  L3: [[-92, 92], [102, 258]],
  L4: [[-100, 100]],
  L5: [[-98, 98]],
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
  if (tierId === 'B1') return -.7 * side + 2.2 * outfield;
  if (tierId === 'L2') return -1.8 * side - 2.2 * outfield;
  if (tierId === 'L3') return -1.2 * side;
  if (tierId === 'L4') return -3.2 * side * side;
  if (tierId === 'L5') return -4.2 * side * side;
  return 0;
}

// Pull the lower home-side seating toward the diamond at both foul corners.
// The inset fades into the outfield and the upper rim, leaving the roof oval.
export function bowlInset(radians, height) {
  const degrees = Math.abs(Math.atan2(Math.sin(radians), Math.cos(radians))) * 180 / Math.PI;
  if (degrees >= 112) return { x: 0, z: 0 };
  const phase = (degrees - 24) / 88;
  const fade = Math.max(0, Math.min(1, (45 - height) / 40));
  const bend = degrees <= 24 ? 0 : Math.sin(Math.PI * phase) ** 2 * fade;
  // Keep the backstop near home plate. The former 12 m outward bulge
  // made the overhead field an elongated oval with an empty rear apron.
  const homeRecess = degrees < 48 ? Math.cos(degrees * Math.PI / 96) ** 2 * 2 * fade : 0;
  return { x: -Math.sign(Math.sin(radians)) * 18 * bend, z: -8 * bend + homeRecess };
}
