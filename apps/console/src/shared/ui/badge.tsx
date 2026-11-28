import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/shared/lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        mint: "border-transparent bg-action-mint text-[#24252a] hover:bg-action-mint/80",
        periwinkle: "border-transparent bg-action-periwinkle text-[#24252a] hover:bg-action-periwinkle/80",
        sky: "border-transparent bg-action-sky text-[#24252a] hover:bg-action-sky/80",
        sunflower: "border-transparent bg-action-sunflower text-[#24252a] hover:bg-action-sunflower/80",
        default:
          "border-transparent bg-action-periwinkle text-[#24252a] hover:bg-action-periwinkle/80",
        secondary:
          "border-transparent bg-action-mint text-[#24252a] hover:bg-action-mint/80",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow hover:bg-destructive/80",
        success:
          "border-transparent bg-action-mint text-[#24252a] hover:bg-action-mint/80",
        warning:
          "border-transparent bg-action-sunflower text-[#24252a] hover:bg-action-sunflower/80",
        info:
          "border-transparent bg-action-sky text-[#24252a] hover:bg-action-sky/80",
        outline: "text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
