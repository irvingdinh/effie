import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/renderer/lib/utils";

const pulseVariants = cva(
  "inline-block size-2 shrink-0 animate-pulse rounded-full",
  {
    variants: {
      color: {
        blue: "bg-blue-400",
        green: "bg-green-400",
        yellow: "bg-amber-400",
      },
    },
    defaultVariants: {
      color: "blue",
    },
  },
);

function Pulse({
  className,
  color,
  label,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof pulseVariants> & {
    label?: string;
  }) {
  if (label) {
    return (
      <span
        data-slot="pulse"
        className={cn(
          "text-muted-foreground flex animate-pulse items-center gap-1 text-xs",
          className,
        )}
        {...props}
      >
        <span className={pulseVariants({ color })} />
        {label}
      </span>
    );
  }

  return (
    <span
      data-slot="pulse"
      className={cn(pulseVariants({ color }), className)}
      {...props}
    />
  );
}

export { Pulse, pulseVariants };
