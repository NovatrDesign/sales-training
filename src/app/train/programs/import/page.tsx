import type { Metadata } from "next";
import { ProgramImport } from "@/components/staff/program-import";
import { departmentsFor } from "@/server/programs";
import { requireStaff } from "@/server/session";

export const metadata: Metadata = { title: "Import a program" };

export default async function ImportProgram() {
  const user = await requireStaff();
  return <ProgramImport departments={await departmentsFor(user)} />;
}
