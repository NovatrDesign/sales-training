"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { deleteProgram } from "@/server/actions/program-delete";

/** Delete a draft program that no batch has used. `afterHref`: where to go once it's gone. */
export function DeleteProgramButton({ programId, name, afterHref, size }: { programId: string; name: string; afterHref?: string; size?: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const { toast } = useToast();
  return (
    <>
      <Button
        variant="secondary"
        size={size}
        icon={<Trash2 className="size-4" aria-hidden />}
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        Delete
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${name}?`}
        description="Its days, items, questions and rubrics are deleted for good. This can't be undone."
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} data-autofocus>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteProgram(programId);
                  if (!r.ok) return setError(r.error);
                  setOpen(false);
                  toast({ tone: "success", message: `${name} was deleted.` });
                  if (afterHref) router.push(afterHref);
                  else router.refresh();
                })
              }
            >
              Delete program
            </Button>
          </>
        }
      >
        {error && (
          <p role="alert" className="text-body font-medium text-error">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}
