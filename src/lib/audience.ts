/**
 * Program audience (PRD 7: "audience (one department or all employees)"). A trainee can join a
 * batch of a program when the program is for all employees, or for their department. Someone with
 * no department takes the batch's department when added (src/server/enrol.ts), so that one counts.
 */
export function canJoin(audience: readonly string[] | null, personDept: string | null, batchDept: string | null) {
  if (audience == null) return true;
  const dept = personDept ?? batchDept;
  return dept != null && audience.includes(dept);
}

/** "Sales", "Sales and Support", "Sales, Support and Ops" */
export function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
