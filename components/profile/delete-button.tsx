"use client";

import { Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/** Confirms, then runs a bound server action. */
export function DeleteButton({
  action,
  title,
  description,
  label,
}: {
  action: () => Promise<void>;
  title: string;
  description?: string;
  label?: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        {label ? (
          <Button variant="destructive" size="sm" disabled={pending}>
            <Trash2Icon /> {label}
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label="Verwijderen" disabled={pending}>
            <Trash2Icon />
          </Button>
        )}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuleren</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() =>
              startTransition(async () => {
                try {
                  await action();
                  toast.success("Verwijderd");
                } catch (err) {
                  // redirect() from a server action surfaces as a thrown navigation; let it through.
                  if (err && typeof err === "object" && "digest" in err) throw err;
                  toast.error("Verwijderen mislukt");
                }
              })
            }
          >
            Verwijderen
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
