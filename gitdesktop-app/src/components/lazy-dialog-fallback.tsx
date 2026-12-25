import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A dialog-shaped loading frame for lazily loaded dialogs. It keeps the click
 * from landing on an empty screen and announces the wait through a status
 * region while the chunk arrives.
 */
export function LazyDialogFallback({
  name,
  title,
}: {
  /** Names the surface for assistive tech — "Loading repository folders…". */
  name: string;
  title: string;
}) {
  return (
    <Dialog open>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <Skeleton className="h-3 w-2/3" />
        </DialogHeader>
        <div aria-busy className="space-y-2">
          <span role="status" className="sr-only">
            Loading {name}…
          </span>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </DialogContent>
    </Dialog>
  );
}
