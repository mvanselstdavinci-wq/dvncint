"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/app/profielen/actions";
import { Button } from "@/components/ui/button";

/** Upload starts as soon as a file is chosen. */
export function PhotoForm({
  uploadAction,
  removeAction,
}: {
  uploadAction: (prev: ActionState, form: FormData) => Promise<ActionState>;
  removeAction?: () => Promise<void>;
}) {
  const [state, formAction, pending] = useActionState(uploadAction, null);
  const [removing, startRemove] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) toast.success("Foto opgeslagen");
    if (state && !state.ok) toast.error(state.errors?.photo?.[0] ?? state.message ?? "Uploaden mislukt");
  }, [state]);

  return (
    <div className="flex flex-col items-center gap-1">
      <form ref={formRef} action={formAction}>
        <label className="text-primary cursor-pointer text-xs hover:underline">
          {pending ? "Bezig…" : "Foto wijzigen"}
          <input
            type="file"
            name="photo"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={pending}
            onChange={() => formRef.current?.requestSubmit()}
          />
        </label>
      </form>
      {removeAction && (
        <Button
          variant="link"
          size="xs"
          className="text-muted-foreground h-auto p-0 text-xs"
          disabled={removing}
          onClick={() => startRemove(() => removeAction())}
        >
          Foto verwijderen
        </Button>
      )}
    </div>
  );
}
