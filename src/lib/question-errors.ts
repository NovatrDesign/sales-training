/** Says which question or rubric line a validation message is about: "Question 3: fill in …". */
export function itemIssueText(issue: { path: PropertyKey[]; message: string }): string {
  const [list, index] = issue.path;
  if (typeof index !== "number") return issue.message;
  if (list === "questions") return `Question ${index + 1}: ${issue.message}`;
  if (list === "rubric") return `Rubric line ${index + 1}: ${issue.message}`;
  return issue.message;
}
