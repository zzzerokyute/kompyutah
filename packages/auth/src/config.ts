import { cimd } from "@better-auth/cimd"
import { fetchClientMetadataResource } from "@better-auth/cimd/node"
import { mcp } from "@better-auth/mcp"
import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError, createAuthMiddleware } from "better-auth/api"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { emailOTP, jwt, magicLink, organization } from "better-auth/plugins"

import { liveGrants } from "@kompyutah/billing"

import { cancelCardForDeletion } from "./cancel-card-for-deletion"
import { PLAN_CATALOG, TEAM_MAX_MEMBERS } from "@kompyutah/plans"
import * as schema from "@kompyutah/db/schema"

import { authBasePath, mcpEndpoint } from "./paths"
import { magicLinkConfirmUrl } from "./mail/confirm-url"
import { deliverMail, logMailFailure } from "./mail/deliver"
import {
  consumeEmailSendLimit,
  emailRateLimitEnabled,
  type EmailSendKind,
} from "./mail/email-limit"
import { rejectXOnlyUnverifiedProof } from "./mail/x-only-guard"

const OTP_SECONDS = 300
const OTP_ATTEMPTS = 3

async function sendAuthMail(message: {
  to: string
  subject: string
  text: string
}): Promise<void> {
  const result = await deliverMail(message)
  if (result.ok) return
  logMailFailure(result)
  throw new APIError("INTERNAL_SERVER_ERROR", { message: result.code })
}

export type CreateAuthOptions = {
  mcpResourceUrl?: string
  appOrigin?: string
}

export function createAuth(
  database: NodePgDatabase<typeof schema>,
  trustedOrigins: string[],
  options: CreateAuthOptions | string = {}
) {
  const opts: CreateAuthOptions =
    typeof options === "string" ? { mcpResourceUrl: options } : options
  const mcpResourceUrl =
    opts.mcpResourceUrl ?? mcpEndpoint("http://localhost:3000")
  const appOrigin = (
    opts.appOrigin ??
    trustedOrigins[0] ??
    "http://localhost:3000"
  ).replace(/\/$/, "")

  return betterAuth({
    basePath: authBasePath,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      requireEmailVerification: false,
    },
    user: {
      deleteUser: {
        enabled: true,
        async beforeDelete(user) {
          try {
            await cancelCardForDeletion(user.id)
          } catch (error) {
            throw new APIError("BAD_REQUEST", {
              message:
                error instanceof Error
                  ? error.message
                  : "Account deletion is waiting because the card subscription could not be cancelled.",
            })
          }
        },
      },
    },
    account: {
      accountLinking: {
        enabled: true,
        disableImplicitLinking: true,
        requireLocalEmailVerified: true,
        trustedProviders: [],
      },
    },
    socialProviders: {
      twitter: {
        clientId: process.env.TWITTER_CLIENT_ID ?? "",
        clientSecret: process.env.TWITTER_CLIENT_SECRET ?? "",
      },
    },
    rateLimit: {
      enabled: emailRateLimitEnabled(),
      storage: "database",
      window: 60,
      max: 100,
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        await rejectXOnlyUnverifiedProof(
          ctx.path,
          ctx.body,
          ctx.query,
          ctx.context.internalAdapter
        )
        if (!emailRateLimitEnabled()) return
        const kind: EmailSendKind | null =
          ctx.path === "/email-otp/send-verification-otp"
            ? "otp"
            : ctx.path === "/sign-in/magic-link"
              ? "magic"
              : null
        if (!kind) return
        const email = ctx.body?.email
        if (typeof email !== "string" || email.trim() === "") return
        await consumeEmailSendLimit(ctx.context.adapter, kind, email)
      }),
    },
    plugins: [
      jwt(),
      organization({
        allowUserToCreateOrganization: true,
        organizationLimit: 5,
        teams: {
          enabled: true,
        },
        invitationExpiresIn: 60 * 60 * 24 * 7,
        cancelPendingInvitationsOnReInvite: true,
        async membershipLimit(_user, org) {
          const grants = await liveGrants([org.id])
          return grants.some((grant) => grant.plan === "team")
            ? TEAM_MAX_MEMBERS
            : PLAN_CATALOG.free.maxOrgSeatsDefault
        },
        async sendInvitationEmail(data) {
          const inviteUrl = `${appOrigin}/auth/accept-invitation?invitationId=${encodeURIComponent(data.id)}`
          console.info(
            `[kompyutah:invite] ${data.inviter.user.email} invited ${data.email} (${data.role}) to "${data.organization.name}": ${inviteUrl}`
          )
        },
      }),
      mcp({
        loginPage: "/auth/sign-in",
        consentPage: "/auth/oauth-consent",
        resource: mcpResourceUrl,
        allowPublicClientPrelogin: true,
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        scopes: [
          "openid",
          "profile",
          "email",
          "offline_access",
          "desktop:read",
          "desktop:write",
        ],
      }),
      cimd({
        fetchClientMetadataResource,
        metadataProfile: "mcp-2026-07-28",
      }),
      emailOTP({
        disableSignUp: false,
        expiresIn: OTP_SECONDS,
        allowedAttempts: OTP_ATTEMPTS,
        storeOTP: "hashed",
        changeEmail: { enabled: true, verifyCurrentEmail: false },
        rateLimit: { window: 60, max: 3 },
        async sendVerificationOTP({ email, otp, type }) {
          await sendAuthMail({
            to: email,
            subject: `Kompyutah ${type} code`,
            text: `code ${otp}`,
          })
        },
      }),
      magicLink({
        disableSignUp: false,
        expiresIn: OTP_SECONDS,
        storeToken: "hashed",
        rateLimit: { window: 60, max: 5 },
        async sendMagicLink({ email, url }) {
          await sendAuthMail({
            to: email,
            subject: "Kompyutah sign-in link",
            text: magicLinkConfirmUrl(url),
          })
        },
      }),
    ],
    database: drizzleAdapter(database, {
      provider: "pg",
      schema,
    }),
  })
}
