import { Elysia, t } from "elysia"

import type { EntitlementSummary } from "@kompyutah/plans"
import {
  resolveOrgEntitlement,
  resolveUserEntitlements,
} from "@kompyutah/desktop/server"
import { requireAuth } from "@/server/lib/require-auth"
import {
  DesktopModels,
  type OrgEntitlementDto,
} from "@/server/routes/desktop/model"

export type BillingSummaryResponse = {
  entitlement: EntitlementSummary
  organization: OrgEntitlementDto | null
}

export const billingRoutes = new Elysia({ prefix: "/billing" })
  .use(requireAuth)
  .get(
    "/summary",
    {
      auth: true,
      query: t.Object({
        organizationId: t.Optional(t.String()),
      }),
      response: {
        200: t.Object({
          entitlement: DesktopModels.Entitlement,
          organization: t.Union([DesktopModels.OrgEntitlement, t.Null()]),
        }),
        401: DesktopModels.ErrorResponse,
      },
    },
    async ({ user, session, query }): Promise<BillingSummaryResponse> => {
      const orgId = query.organizationId ?? session.activeOrganizationId ?? null
      const [entitlement, organization] = await Promise.all([
        resolveUserEntitlements(user.id, orgId),
        orgId ? resolveOrgEntitlement(orgId) : Promise.resolve(null),
      ])

      return {
        entitlement,
        organization,
      }
    }
  )
