"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import type { ActionState } from "@/app/profielen/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormErrorsContext } from "./fields";

type FormAction = (prev: ActionState, form: FormData) => Promise<ActionState>;

/** Dialog with a form bound to a server action. Closes and shows a toast on success. */
export function FormDialog({
  title,
  description,
  trigger,
  action,
  submitLabel = "Opslaan",
  wide,
  children,
}: {
  title: string;
  description?: string;
  trigger: React.ReactNode;
  action: FormAction;
  submitLabel?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Remount the form on every open so errors and inputs start fresh.
  const [formKey, setFormKey] = useState(0);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFormKey((k) => k + 1);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={wide ? "sm:max-w-2xl" : "sm:max-w-lg"}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogForm key={formKey} action={action} submitLabel={submitLabel} onDone={() => setOpen(false)}>
          {children}
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}

function DialogForm({
  action,
  submitLabel,
  onDone,
  children,
}: {
  action: FormAction;
  submitLabel: string;
  onDone: () => void;
  children: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, null);

  // Runs once per action result; onDone is intentionally not a dependency.
  useEffect(() => {
    if (state?.ok) {
      toast.success("Opgeslagen");
      onDone();
    }
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <form action={formAction} className="grid gap-4">
      <FormErrorsContext value={state?.errors ?? {}}>
        <div className="grid max-h-[65vh] gap-4 overflow-y-auto px-1 py-1">{children}</div>
      </FormErrorsContext>
      {state?.message && <p className="text-destructive text-sm">{state.message}</p>}
      {state?.errors && !state.message && (
        <p className="text-destructive text-sm">Niet opgeslagen: controleer de gemarkeerde velden.</p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Bezig…" : submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
