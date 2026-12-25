import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";

import { cn } from "@/lib/utils";

/** WebKit rounds the scroll size one pixel past the client size at fractional
 *  zoom, and Base UI has no tolerance, so it draws a full-length bar. Base UI
 *  rewrites the bar's inline style whenever the thumb size changes, which is
 *  when this has to be measured again. */
function hideSubpixelScrollbar(bar: HTMLDivElement | null) {
  const viewport = bar?.parentElement?.querySelector<HTMLElement>(
    ':scope > [data-slot="scroll-area-viewport"]',
  );
  if (!bar || !viewport) return;
  const measure = () => {
    const overflow =
      bar.dataset.orientation === "horizontal"
        ? viewport.scrollWidth - viewport.clientWidth
        : viewport.scrollHeight - viewport.clientHeight;
    bar.toggleAttribute("data-subpixel", overflow <= 1);
  };
  measure();
  const observer = new MutationObserver(measure);
  observer.observe(bar, { attributes: true, attributeFilter: ["style"] });
  return () => observer.disconnect();
}

function ScrollArea({
  className,
  children,
  ...props
}: ScrollAreaPrimitive.Root.Props) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative", className)}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className="size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      {/* Base UI's viewport is `overflow: scroll` with native bars suppressed, so
          without this one horizontal overflow scrolls with no visible affordance. */}
      <ScrollBar orientation="horizontal" />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      ref={hideSubpixelScrollbar}
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "flex touch-none p-px transition-colors select-none data-horizontal:h-2.5 data-horizontal:flex-col data-horizontal:border-t data-horizontal:border-t-transparent data-vertical:h-full data-vertical:w-2.5 data-vertical:border-l data-vertical:border-l-transparent data-subpixel:invisible",
        className,
      )}
      {...props}
    >
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="relative flex-1 rounded-none bg-border"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

export { ScrollArea, ScrollBar };
