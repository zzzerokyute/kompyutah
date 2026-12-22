import { Wallet } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { formatDiscount } from "@/lib/billing/price"

const KOMP_ROUTING =
  "Paid to the Kompyutah treasury, a 2-of-3 Safe multisig, through a non-upgradeable contract. Price and burn-share changes wait 48 hours."

export function KompCardHeader({ discountBps }: { discountBps: number | null }) {
  return (
    <CardHeader>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-4 text-muted-foreground" />
            Pay with $KOMP
          </CardTitle>
          <CardDescription>
            Personal, paid ahead from your wallet on Robinhood Chain.
          </CardDescription>
          <p className="text-xs text-muted-foreground">{KOMP_ROUTING}</p>
        </div>
        {discountBps !== null && discountBps > 0 && (
          <Badge className="shrink-0">{formatDiscount(discountBps)}</Badge>
        )}
      </div>
    </CardHeader>
  )
}
