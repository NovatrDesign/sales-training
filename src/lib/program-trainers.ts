/** Which trainers to add and take off so a program ends up with the ones picked. The owner is never listed or removed. */
export function trainerChanges(listed: string[], picked: string[], ownerId: string | null) {
  const want = new Set(picked.filter((id) => id !== ownerId));
  const have = new Set(listed);
  return { add: [...want].filter((id) => !have.has(id)), remove: [...have].filter((id) => id !== ownerId && !want.has(id)) };
}
