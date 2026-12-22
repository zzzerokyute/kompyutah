import { requireMcpAuth } from "@better-auth/mcp"
import {
  type ServerContext,
  acceptedContent,
  createMcpHandler,
  createRequestStateCodec,
  inputRequired,
  inputResponse,
  McpServer,
} from "@modelcontextprotocol/server"
import { createHash } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { env as publicEnv } from "@/env"
import { SETTINGS_BILLING_ENABLED } from "@/lib/settings-billing"
import { auth, mcpResourceUrl } from "@/server/auth"
import { env } from "@/server/env"
import { db } from "@/server/db"
import { desktop, humanHelpRequest } from "@kompyutah/db/schema"
import {
  type BuiltAgentCommand,
  buildBrowserCommand,
  buildUiCommand,
  shellQuote,
  validateShellCommandForMise,
} from "@/server/lib/agent-tools"
import { characterAudit } from "@/server/lib/audit-summary"
import {
  boundReason,
  buildRequestHumanPayload,
  captureLocation,
  challengeHint,
  clientSupportsFormElicitation,
  decideStatus,
  decideSubmit,
  detectHumanChallenge,
  isHelpLockExempt,
  mutationGate,
  observationPause,
  planAfterType,
  scrubCode,
  withChallengeHint,
} from "@kompyutah/desktop/server"
import {
  countPendingHelp,
  ensureDesktopRow,
  listHelpRequests,
  loadHelpContext,
  saveHelpRequest,
  setHelpStatus,
} from "@kompyutah/desktop/server"
import {
  VAULT_NOT_CONFIGURED_MESSAGE,
  getVaultClient,
} from "@/server/lib/vault-client"
import { VaultClientError } from "@kompyutah/vault"
import { getDesktopRuntime } from "@/server/lib/desktop-runtime"
import {
  buildTypeCodeCommand,
  interpretTypeResult,
} from "@/server/lib/type-help-code"
import {
  listSnapshotsForDesktop,
  resolveUserEntitlements,
} from "@kompyutah/desktop/server"
import {
  createDesktopSnapshot,
  getDesktopForUser,
  recordAuditEvent,
  restoreDesktopSnapshot,
  startOrResumeDesktop,
} from "@/server/routes/desktop/service"

const HUMAN_HELP_RULE =
  " When a page is blocked by 2FA, a captcha, SSO, a push approval, or a passkey, do not guess, do not click resend, and do not sign in again. Call request_human and wait."

const desktopRuntime = getDesktopRuntime()

async function rejectIfOverDailyQuota(
  userId: string,
  tool: string,
  summary: string
): Promise<string | null> {
  const [existing] = await db
    .select({ id: desktop.id })
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  const entitlement = await resolveUserEntitlements(userId)
  if (
    entitlement.limits.dailyMcpCallsLimit !== null &&
    entitlement.usage.mcpCallsToday >= entitlement.limits.dailyMcpCallsLimit
  ) {
    if (existing) {
      await recordAuditEvent({
        desktopId: existing.id,
        userId,
        actor: "agent",
        tool,
        summary: `blocked (${summary}): daily free-tier limit (${entitlement.usage.mcpCallsToday}/${entitlement.limits.dailyMcpCallsLimit}) reached`,
        status: "blocked",
      })
    }
    const upgrade = SETTINGS_BILLING_ENABLED
      ? " Upgrade to Personal ($19/mo) or Team ($39/seat/mo) at /settings/billing."
      : ""
    return `Daily free-tier limit reached (${entitlement.usage.mcpCallsToday}/${entitlement.limits.dailyMcpCallsLimit} MCP tool calls today).${upgrade}`
  }
  return null
}

async function challengeKindForDesktop(sandboxId: string) {
  const location = await readOpenPage(sandboxId)
  let sample = ""
  try {
    const htmlCmd = buildBrowserCommand({ action: "get", kind: "html" })
    const html = await desktopRuntime.run(sandboxId, htmlCmd.command, {
      timeoutMs: 15_000,
    })
    if (html.exitCode === 0) sample = html.stdout.slice(0, 20_000)
  } catch {
    sample = ""
  }
  return detectHumanChallenge({ url: location.pageUrl, text: sample })
}

async function readOpenPage(sandboxId: string): Promise<{
  pageUrl: string
  tabKey: string
}> {
  try {
    const urlCmd = buildBrowserCommand({ action: "get", kind: "url" })
    const urlResult = await desktopRuntime.run(sandboxId, urlCmd.command, {
      timeoutMs: 15_000,
    })
    if (urlResult.exitCode !== 0) return { pageUrl: "", tabKey: "" }
    const tabsCmd = buildBrowserCommand({ action: "tabs" })
    const tabsResult = await desktopRuntime.run(sandboxId, tabsCmd.command, {
      timeoutMs: 15_000,
    })
    return captureLocation(
      urlResult.stdout,
      tabsResult.exitCode === 0 ? tabsResult.stdout : ""
    )
  } catch {
    return { pageUrl: "", tabKey: "" }
  }
}

async function resolveTargetDesktop(
  userId: string,
  tool: string,
  summary: string,
  requireWriteControl: boolean
): Promise<
  | { ok: true; desktopId: string; sandboxId: string }
  | { ok: false; message: string }
> {
  const [existing] = await db
    .select()
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)

  if (requireWriteControl && existing) {
    const pendingHelp =
      existing.takeoverActive || isHelpLockExempt(tool)
        ? 0
        : await countPendingHelp(existing.id)
    const gate = mutationGate({
      tool,
      writes: true,
      takeoverActive: existing.takeoverActive,
      pendingHelp,
    })
    if (!gate.allow) {
      await recordAuditEvent({
        desktopId: existing.id,
        userId,
        actor: "agent",
        tool,
        summary: existing.takeoverActive
          ? `blocked (${summary}): human takeover active`
          : `blocked (${summary}): human help pending`,
        status: "blocked",
      })
      return { ok: false, message: gate.message }
    }
  }

  const quotaMessage = await rejectIfOverDailyQuota(userId, tool, summary)
  if (quotaMessage) {
    return { ok: false, message: quotaMessage }
  }

  if (existing?.takeoverActive) {
    const pending = await listHelpRequests(existing.id, "pending")
    const pause = observationPause({
      tool,
      takeoverActive: true,
      pendingKinds: pending.map((row) => row.kind),
    })
    if (pause.pause) {
      return { ok: false, message: pause.message }
    }
  }

  if (existing && existing.status === "running" && existing.sandboxId) {
    return {
      ok: true,
      desktopId: existing.id,
      sandboxId: existing.sandboxId,
    }
  }

  const started = await startOrResumeDesktop(userId)
  if (!started.ok || !started.data.desktop?.sandboxId) {
    const message = started.ok
      ? "Desktop provisioned without a sandbox ID"
      : started.message
    if (existing) {
      await recordAuditEvent({
        desktopId: existing.id,
        userId,
        actor: "agent",
        tool,
        summary: `error (${summary}): ${message}`,
        status: "error",
      })
    }
    return { ok: false, message }
  }

  return {
    ok: true,
    desktopId: started.data.desktop.id,
    sandboxId: started.data.desktop.sandboxId,
  }
}

async function runAgentCliTool(options: {
  userId: string
  tool: "desktop_browser" | "desktop_ui"
  build: () => BuiltAgentCommand
  timeoutMs: number
  emptyOutputMessage: string
  hintUrl?: string
  annotateChallenge?: boolean
}) {
  if (!options.userId) {
    return {
      isError: true,
      content: [
        { type: "text" as const, text: "Missing authenticated user ID." },
      ],
    }
  }

  let built: BuiltAgentCommand
  try {
    built = options.build()
  } catch (error) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text:
            error instanceof Error ? error.message : "Invalid tool arguments",
        },
      ],
    }
  }

  const target = await resolveTargetDesktop(
    options.userId,
    options.tool,
    built.summary,
    built.requireWriteControl
  )
  if (!target.ok) {
    return {
      isError: true,
      content: [{ type: "text" as const, text: target.message }],
    }
  }

  try {
    const result = await desktopRuntime.run(target.sandboxId, built.command, {
      timeoutMs: options.timeoutMs,
    })
    const ok = result.exitCode === 0
    await recordAuditEvent({
      desktopId: target.desktopId,
      userId: options.userId,
      actor: "agent",
      tool: options.tool,
      summary: ok
        ? built.summary
        : `${built.summary} (exit ${result.exitCode})`,
      status: ok ? "ok" : "error",
    })
    const body = ok
      ? result.stdout || options.emptyOutputMessage
      : result.stderr ||
        result.stdout ||
        `${options.tool} exited with ${result.exitCode}`
    const text =
      ok && options.annotateChallenge
        ? withChallengeHint(
            body,
            detectHumanChallenge({ url: options.hintUrl, text: body })
          )
        : body
    return {
      isError: !ok,
      content: [
        {
          type: "text" as const,
          text,
        },
      ],
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : `${options.tool} failed`
    await recordAuditEvent({
      desktopId: target.desktopId,
      userId: options.userId,
      actor: "agent",
      tool: options.tool,
      summary: `${built.summary} failed`,
      status: "error",
    })
    return {
      isError: true,
      content: [{ type: "text" as const, text: message }],
    }
  }
}

const mcpHttpHandler = createMcpHandler((ctx) => {
  const userId =
    typeof ctx.authInfo?.extra?.userId === "string"
      ? ctx.authInfo.extra.userId
      : ""

  const codeState =
    userId && new TextEncoder().encode(env.BETTER_AUTH_SECRET).byteLength >= 32
      ? createRequestStateCodec<{ requestId: string }>({
          key: env.BETTER_AUTH_SECRET,
          ttlSeconds: 600,
          bind: () => userId,
        })
      : null

  const server = new McpServer(
    {
      name: "kompyutah",
      version: "1.0.0",
    },
    {
      instructions:
        "This persistent cloud desktop enforces mise for development environments and CLI tools. Default tools (node@24, pnpm, bun, glow, uv, ripgrep) are pre-installed via /home/agent/.config/mise/config.toml. Always install or switch runtimes and tools with mise (e.g. `mise use -g glow` or `mise install`) rather than apt, apt-get, dpkg, brew, nvm, fnm, or volta. " +
        "Preinstalled desktop apps and CLIs include alacritty, mousepad, libreoffice (Writer/Calc/Impress), evince, pdftotext, pandoc, gh, jq, rg, fdfind, sqlite3, ffmpeg, xclip, wmctrl, and Python libraries pypdf, openpyxl, python-docx, and pandas. " +
        "The desktop runs as the non-root user agent (HOME=/home/agent) with passwordless sudo for admin tasks such as fixing file ownership or reading system logs. " +
        "Use desktop_clipboard for clipboard get/set, desktop_window for listing/focusing/minimizing/maximizing/closing windows, desktop_find for searching workspace files and content, and desktop_open to open files or URLs in their default GUI application. " +
        "Before asking the user to paste an API key, password, or crypto private key in chat, call vault_list to check their Vault. Pass env secret names via desktop_shell({ command, vaultSecrets }) so values are injected into that command and redacted from output. Use vault_fill_login to sign into matching websites blindly over CDP stdin. Use vault_sign_message, vault_sign_typed_data, and vault_send_transaction to sign or send EVM transactions without ever reading a private key. When any Vault tool returns approval_required, call check_human_status with the returned requestId until it is resolved, then retry with approvalRequestId." +
        HUMAN_HELP_RULE,
      requestState: codeState ? { verify: codeState.verify } : undefined,
    }
  )

  server.registerTool(
    "desktop_status",
    {
      title: "Desktop Status",
      description:
        "Inspect the status, sandbox ID, VNC URL, plan quota, and human takeover lock of the user's persistent cloud desktop.",
      inputSchema: z.object({}),
    },
    async () => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const state = await getDesktopForUser(userId)
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                runtimeConfigured: state.runtimeConfigured,
                desktop: state.desktop,
                entitlement: state.entitlement,
              },
              null,
              2
            ),
          },
        ],
      }
    }
  )

  server.registerTool(
    "desktop_screenshot",
    {
      title: "Capture Screenshot",
      description:
        "Capture a PNG screenshot of DISPLAY=:99 on the user's persistent cloud desktop.",
      inputSchema: z.object({}),
    },
    async () => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      const target = await resolveTargetDesktop(
        userId,
        "desktop_screenshot",
        "capture DISPLAY=:99",
        false
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      try {
        const base64Png = await desktopRuntime.screenshot(target.sandboxId)
        const kind = await challengeKindForDesktop(target.sandboxId)
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_screenshot",
          summary: "captured DISPLAY=:99 PNG",
        })
        return {
          content: [
            {
              type: "image" as const,
              data: base64Png,
              mimeType: "image/png",
            },
            ...(kind
              ? [{ type: "text" as const, text: challengeHint(kind) }]
              : []),
          ],
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Screenshot failed"
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_screenshot",
          summary: "screenshot failed",
          status: "error",
        })
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        }
      }
    }
  )

  server.registerTool(
    "desktop_click",
    {
      title: "Click Mouse",
      description:
        "Move the mouse to (x, y) on DISPLAY=:99 and click. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        x: z.number().int().min(0),
        y: z.number().int().min(0),
        button: z.enum(["left", "right", "middle"]).optional(),
        doubleClick: z.boolean().optional(),
      }),
    },
    async ({ x, y, button = "left", doubleClick = false }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      const summary = `${button}${doubleClick ? " double" : ""} click (${x}, ${y})`
      const target = await resolveTargetDesktop(
        userId,
        "desktop_click",
        summary,
        true
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      const buttonCode = button === "middle" ? 2 : button === "right" ? 3 : 1
      const cmd = doubleClick
        ? `xdotool mousemove --sync ${x} ${y} click --repeat 2 --delay 80 ${buttonCode}`
        : `xdotool mousemove --sync ${x} ${y} click ${buttonCode}`

      try {
        const result = await desktopRuntime.run(target.sandboxId, cmd)
        const ok = result.exitCode === 0
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_click",
          summary: ok ? summary : `${summary} (exit ${result.exitCode})`,
          status: ok ? "ok" : "error",
        })
        return {
          isError: !ok,
          content: [
            {
              type: "text",
              text: ok
                ? `Clicked (${x}, ${y})`
                : result.stderr || `xdotool exited with ${result.exitCode}`,
            },
          ],
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Click failed"
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_click",
          summary: message,
          status: "error",
        })
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        }
      }
    }
  )

  server.registerTool(
    "desktop_type",
    {
      title: "Type Text",
      description:
        "Type text into the focused window on DISPLAY=:99, optionally pressing Return. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        text: z.string().min(1),
        pressEnter: z.boolean().optional(),
      }),
    },
    async ({ text, pressEnter = false }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      const summary = characterAudit(
        "type",
        text.length,
        pressEnter ? ["enter"] : []
      )
      const target = await resolveTargetDesktop(
        userId,
        "desktop_type",
        summary,
        true
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      const typeCmd = `xdotool type --clearmodifiers --delay 12 -- ${shellQuote(text)}`
      const cmd = pressEnter ? `${typeCmd} && xdotool key Return` : typeCmd

      try {
        const result = await desktopRuntime.run(target.sandboxId, cmd)
        const ok = result.exitCode === 0
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_type",
          summary: ok
            ? summary
            : characterAudit("type", text.length, [
                ...(pressEnter ? ["enter"] : []),
                `exit ${result.exitCode}`,
              ]),
          status: ok ? "ok" : "error",
        })
        return {
          isError: !ok,
          content: [
            {
              type: "text",
              text: ok
                ? `Typed ${text.length} characters`
                : result.stderr || `xdotool exited with ${result.exitCode}`,
            },
          ],
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Type failed"
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_type",
          summary: characterAudit("type", text.length, ["failed"]),
          status: "error",
        })
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        }
      }
    }
  )

  server.registerTool(
    "desktop_shell",
    {
      title: "Run Shell Command",
      description:
        "Execute a shell command inside the user's persistent cloud desktop with DISPLAY=:99. mise is active and enforced for installing dev runtimes/tools (node@24, pnpm, bun, glow, uv, ripgrep pre-installed in ~/.config/mise/config.toml; use `mise use -g <tool>`). Pass vaultSecrets (env variable names from vault_list) to blindly inject secrets into this command with stdout/stderr redaction. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        command: z.string().min(1),
        vaultSecrets: z.array(z.string().min(1)).max(16).optional(),
        approvalRequestId: z.string().min(1).max(80).optional(),
      }),
    },
    async ({ command, vaultSecrets, approvalRequestId }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      const summary = characterAudit("shell", command.length)
      const miseCheck = validateShellCommandForMise(command)
      if (!miseCheck.ok) {
        const [existing] = await db
          .select({ id: desktop.id })
          .from(desktop)
          .where(eq(desktop.userId, userId))
          .limit(1)
        if (existing) {
          await recordAuditEvent({
            desktopId: existing.id,
            userId,
            actor: "agent",
            tool: "desktop_shell",
            summary: characterAudit("shell", command.length, ["blocked"]),
            status: "blocked",
          })
        }
        return {
          isError: true,
          content: [{ type: "text", text: miseCheck.message }],
        }
      }

      const target = await resolveTargetDesktop(
        userId,
        "desktop_shell",
        summary,
        true
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      let vaultLeaseId: string | undefined
      if (vaultSecrets && vaultSecrets.length > 0) {
        const vault = getVaultClient()
        if (!vault) {
          return {
            isError: true,
            content: [{ type: "text", text: VAULT_NOT_CONFIGURED_MESSAGE }],
          }
        }
        const scopeKey = vaultApprovalScopeKey({
          op: "env",
          envNames: [...vaultSecrets].sort(),
        })
        const approved = await consumeVaultApproval(
          userId,
          approvalRequestId,
          scopeKey
        )
        let lease
        try {
          lease = await vault.issueEnvLease({
            userId,
            desktopId: target.desktopId,
            envNames: vaultSecrets,
            approved,
          })
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof VaultClientError
                    ? error.message
                    : "Vault lease request failed",
              },
            ],
          }
        }
        if (lease.approvalRequired) {
          const names = lease.items.map((i) => i.envName).join(", ")
          return requestVaultApproval({
            userId,
            reason: `Use Vault env secret(s): ${names}`,
            scopeKey,
          })
        }
        vaultLeaseId = lease.leaseId
      }

      try {
        const result = await desktopRuntime.run(
          target.sandboxId,
          command,
          vaultLeaseId
            ? { vaultLeaseId, desktopId: target.desktopId }
            : undefined
        )
        const auditSummary =
          vaultSecrets && vaultSecrets.length > 0
            ? `vault.env.exec keys=${vaultSecrets.join(",")} (exit ${result.exitCode})`
            : characterAudit("shell", command.length, [
                `exit ${result.exitCode}`,
              ])
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool:
            vaultSecrets && vaultSecrets.length > 0
              ? "vault.env.exec"
              : "desktop_shell",
          summary: auditSummary,
          status: result.exitCode === 0 ? "ok" : "error",
        })
        return {
          isError: result.exitCode !== 0,
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Shell execution failed"
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_shell",
          summary: characterAudit("shell", command.length, ["failed"]),
          status: "error",
        })
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        }
      }
    }
  )

  server.registerTool(
    "desktop_file",
    {
      title: "Read or Write File",
      description:
        "Read or write a file on the user's persistent cloud desktop. Writes are blocked while human takeover is active.",
      inputSchema: z.object({
        action: z.enum(["read", "write"]),
        path: z.string().min(1),
        content: z.string().optional(),
      }),
    },
    async ({ action, path, content }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      if (action === "write" && content === undefined) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "content is required when action is 'write'",
            },
          ],
        }
      }

      const summary = `${action} ${path}`
      const target = await resolveTargetDesktop(
        userId,
        "desktop_file",
        summary,
        action === "write"
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      try {
        if (action === "read") {
          const text = await desktopRuntime.readFile(target.sandboxId, path)
          await recordAuditEvent({
            desktopId: target.desktopId,
            userId,
            actor: "agent",
            tool: "desktop_file",
            summary,
          })
          return {
            content: [{ type: "text", text }],
          }
        }

        await desktopRuntime.writeFile(target.sandboxId, path, content ?? "")
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_file",
          summary,
        })
        return {
          content: [{ type: "text", text: `Wrote ${path}` }],
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "File operation failed"
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_file",
          summary: `${summary}: ${message}`,
          status: "error",
        })
        return {
          isError: true,
          content: [{ type: "text", text: message }],
        }
      }
    }
  )

  server.registerTool(
    "desktop_clipboard",
    {
      title: "Desktop Clipboard",
      description:
        "Get or set the X11 clipboard on DISPLAY=:99 using xclip. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        action: z.enum(["get", "set"]),
        text: z.string().optional(),
      }),
    },
    async ({ action, text }) => {
      if (action === "set" && text === undefined) {
        return {
          isError: true,
          content: [
            { type: "text", text: "text is required when action is 'set'" },
          ],
        }
      }

      const summary =
        action === "get" ? "get" : characterAudit("set", text?.length ?? 0)
      const cmd =
        action === "get"
          ? "DISPLAY=:99 xclip -o -selection clipboard 2>/dev/null || true"
          : `printf '%s' ${shellQuote(Buffer.from(text ?? "", "utf8").toString("base64"))} | base64 -d | DISPLAY=:99 xclip -i -selection clipboard`

      return runGuardedDesktopCommand({
        userId,
        tool: "desktop_clipboard",
        summary,
        command: cmd,
        formatOutput: (result) =>
          action === "get"
            ? result.stdout
            : `Copied ${(text ?? "").length} characters to clipboard`,
      })
    }
  )

  server.registerTool(
    "desktop_window",
    {
      title: "Manage Desktop Windows",
      description:
        "List, focus, minimize, maximize, or close windows on DISPLAY=:99 via wmctrl and xdotool. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        action: z.enum(["list", "focus", "minimize", "maximize", "close"]),
        windowId: z.string().optional(),
        title: z.string().optional(),
      }),
    },
    async ({ action, windowId, title }) => {
      if (action !== "list" && !windowId && !title) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "windowId or title is required when action is not 'list'",
            },
          ],
        }
      }

      const cmd = buildWindowCommand(action, windowId, title)
      const summary = windowId
        ? `${action} ${windowId}`
        : title
          ? `${action} ${title}`
          : action

      return runGuardedDesktopCommand({
        userId,
        tool: "desktop_window",
        summary,
        command: cmd,
        formatOutput: (result) =>
          result.stdout ||
          (action === "list" ? "(no open windows)" : `Window ${action} ok`),
      })
    }
  )

  server.registerTool(
    "desktop_find",
    {
      title: "Find Files or Content",
      description:
        "Search workspace files (fd/fdfind) or file contents (rg) on the persistent cloud desktop. Defaults path to $HOME/workspace and kind to 'content'. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        query: z.string().min(1),
        path: z.string().optional(),
        kind: z.enum(["content", "files"]).optional(),
        maxResults: z.number().int().min(1).max(200).optional(),
      }),
    },
    async ({ query, path, kind = "content", maxResults = 50 }) => {
      const targetExpr = resolveDesktopPathExpr(path, "$HOME/workspace")
      const cmd =
        kind === "files"
          ? `(command -v fd >/dev/null && fd || fdfind) --max-results ${maxResults} -- ${shellQuote(query)} ${targetExpr}`
          : `rg -n --max-count ${maxResults} -- ${shellQuote(query)} ${targetExpr}`

      return runGuardedDesktopCommand({
        userId,
        tool: "desktop_find",
        summary: `${kind} ${characterAudit("query", query.length)}`,
        command: cmd,
        isSuccess: (result) =>
          result.exitCode === 0 ||
          (kind === "content" && result.exitCode === 1 && !result.stderr),
        formatOutput: (result) => result.stdout || "No matches found.",
      })
    }
  )

  server.registerTool(
    "desktop_open",
    {
      title: "Open File or URL in GUI",
      description:
        "Open a file path or URL in its default GUI application on DISPLAY=:99 using xdg-open. Blocked while human takeover is active." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        target: z.string().min(1),
      }),
    },
    async ({ target: openTarget }) => {
      const targetExpr =
        openTarget === "~" || openTarget.startsWith("~/")
          ? resolveDesktopPathExpr(openTarget, "$HOME")
          : shellQuote(openTarget)
      const cmd = `DISPLAY=:99 setsid -f xdg-open ${targetExpr} >/dev/null 2>&1`

      return runGuardedDesktopCommand({
        userId,
        tool: "desktop_open",
        summary: `open ${openTarget}`,
        command: cmd,
        formatOutput: () => `Opened ${openTarget}`,
      })
    }
  )

  server.registerTool(
    "desktop_snapshot",
    {
      title: "Checkpoint or Restore Snapshot",
      description:
        "List, create, or restore persistent VM snapshots of the user's cloud desktop before or after risky runs. Create and restore are blocked while human takeover is active.",
      inputSchema: z.object({
        action: z.enum(["list", "create", "restore"]),
        name: z.string().min(1).max(80).optional(),
        description: z.string().max(240).optional(),
        snapshotId: z.string().min(1).optional(),
      }),
    },
    async ({ action, name, description, snapshotId }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      if (action === "list") {
        const state = await getDesktopForUser(userId)
        const snapshots = state.desktop
          ? await listSnapshotsForDesktop(state.desktop.id)
          : []
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  snapshots,
                  maxSnapshots: state.entitlement.limits.maxSnapshots,
                  remainingSlots: Math.max(
                    0,
                    state.entitlement.limits.maxSnapshots - snapshots.length
                  ),
                },
                null,
                2
              ),
            },
          ],
        }
      }

      if (action === "create") {
        const summary = `snapshot "${name ?? "agent-checkpoint"}"`
        const target = await resolveTargetDesktop(
          userId,
          "desktop_snapshot",
          summary,
          true
        )
        if (!target.ok) {
          return {
            isError: true,
            content: [{ type: "text", text: target.message }],
          }
        }

        const result = await createDesktopSnapshot(
          userId,
          {
            name: name ?? "agent-checkpoint",
            description,
          },
          "agent"
        )
        if (!result.ok) {
          return {
            isError: true,
            content: [{ type: "text", text: result.message }],
          }
        }

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result.snapshot, null, 2),
            },
          ],
        }
      }

      if (!snapshotId) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "snapshotId is required when action is 'restore'.",
            },
          ],
        }
      }

      const target = await resolveTargetDesktop(
        userId,
        "desktop_snapshot",
        `restore ${snapshotId}`,
        true
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      const result = await restoreDesktopSnapshot(userId, snapshotId, "agent")
      if (!result.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: result.message }],
        }
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                restored: true,
                desktop: result.data.desktop,
              },
              null,
              2
            ),
          },
        ],
      }
    }
  )

  server.registerTool(
    "desktop_browser",
    {
      title: "Control Persistent Browser",
      description:
        "Drive the persistent headed Chromium on DISPLAY=:99 over CDP using agent-browser accessibility snapshots and short element refs (@e1). The human watches live over noVNC and shares the same cookies and tabs. Mutating actions are blocked during human takeover, while read actions (snapshot, tabs, get) still work." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        action: z.enum([
          "snapshot",
          "tabs",
          "get",
          "open",
          "click",
          "fill",
          "type",
          "press",
          "scroll",
          "wait",
          "tab_new",
          "tab_switch",
          "tab_close",
          "back",
          "forward",
          "reload",
        ]),
        url: z.string().min(1).optional(),
        ref: z.string().min(1).optional(),
        text: z.string().optional(),
        key: z.string().min(1).optional(),
        kind: z
          .enum(["url", "title", "text", "html", "value", "box"])
          .optional(),
        direction: z.enum(["up", "down", "left", "right"]).optional(),
        pixels: z.number().int().positive().optional(),
        waitMs: z.number().int().positive().optional(),
        target: z.string().min(1).optional(),
        tabIndex: z.number().int().min(0).optional(),
        interactive: z.boolean().optional(),
        compact: z.boolean().optional(),
        json: z.boolean().optional(),
      }),
    },
    (input) =>
      runAgentCliTool({
        userId,
        tool: "desktop_browser",
        build: () => buildBrowserCommand(input),
        timeoutMs: 45_000,
        emptyOutputMessage: `Completed browser ${input.action}.`,
        hintUrl: input.action === "open" ? input.url : undefined,
        annotateChallenge:
          input.action === "snapshot" ||
          input.action === "get" ||
          input.action === "open" ||
          input.action === "reload" ||
          input.action === "back" ||
          input.action === "forward" ||
          input.action === "tabs",
      })
  )

  server.registerTool(
    "desktop_ui",
    {
      title: "Control Desktop UI (AT-SPI)",
      description:
        "Inspect and operate Linux GUI windows on DISPLAY=:99 via agent-desktop AT-SPI accessibility trees using snapshot-scoped refs (@s...:eN). Read actions (status, list_apps, list_windows, snapshot, find, get) work during human takeover; mutating actions are blocked during human takeover." +
        HUMAN_HELP_RULE,
      inputSchema: z.object({
        action: z.enum([
          "status",
          "list_apps",
          "list_windows",
          "snapshot",
          "find",
          "get",
          "click",
          "double_click",
          "right_click",
          "type",
          "set_value",
          "clear",
          "press",
          "focus",
          "focus_window",
          "launch",
          "close_app",
        ]),
        app: z.string().min(1).optional(),
        windowId: z.string().min(1).optional(),
        root: z.string().min(1).optional(),
        ref: z.string().min(1).optional(),
        role: z.string().min(1).optional(),
        name: z.string().min(1).optional(),
        text: z.string().optional(),
        property: z
          .enum(["text", "value", "title", "bounds", "role", "states"])
          .optional(),
        keys: z.string().min(1).optional(),
        interactive: z.boolean().optional(),
        compact: z.boolean().optional(),
        headed: z.boolean().optional(),
      }),
    },
    (input) =>
      runAgentCliTool({
        userId,
        tool: "desktop_ui",
        build: () => buildUiCommand(input),
        timeoutMs: 30_000,
        emptyOutputMessage: `Completed UI ${input.action}.`,
      })
  )

  server.registerTool(
    "request_human",
    {
      title: "Ask the human for help",
      description:
        "Ask the user to finish a 2FA, captcha, SSO, push, or passkey challenge on this desktop. Relay the returned message unchanged. Do not guess, do not click resend, and do not sign in again. reason is shown on /desktop after URLs are stripped, and stored for audit.",
      inputSchema: z.object({
        reason: z.string().max(2000),
        kind: z.enum(["2fa", "captcha", "sso", "push", "passkey"]),
      }),
    },
    async ({ reason, kind }, ctx: ServerContext) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      const quota = await rejectIfOverDailyQuota(
        userId,
        "request_human",
        "request human help"
      )
      if (quota) {
        return {
          isError: true,
          content: [{ type: "text", text: quota }],
        }
      }

      const echoed = ctx.mcpReq.requestState<{ requestId: string }>()
      const echoedId = echoed?.requestId ?? null
      let saved: {
        request: {
          id: string
          kind:
            | "2fa"
            | "captcha"
            | "sso"
            | "push"
            | "passkey"
            | "vault_approval"
          pageUrl: string
        }
        desktopId: string
        created: boolean
        auditSummary: string | null
      }
      if (echoedId) {
        const loaded = await loadHelpContext(userId, echoedId)
        if (!loaded.request || !loaded.desktop) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: "Unknown help request. Call request_human again.",
              },
            ],
          }
        }
        saved = {
          request: loaded.request,
          desktopId: loaded.desktop.id,
          created: false,
          auditSummary: null,
        }
      } else {
        const row = await ensureDesktopRow(userId)
        const location =
          row.status === "running" && row.sandboxId
            ? await readOpenPage(row.sandboxId)
            : { pageUrl: "", tabKey: "" }
        const created = await saveHelpRequest({
          userId,
          kind,
          reason: boundReason(reason),
          pageUrl: location.pageUrl,
          tabKey: location.tabKey,
        })
        saved = created
        if (created.created && created.auditSummary) {
          await recordAuditEvent({
            desktopId: created.desktopId,
            userId,
            actor: "agent",
            tool: "human.help.request",
            summary: created.auditSummary,
          })
        }
      }

      const payload = buildRequestHumanPayload({
        id: saved.request.id,
        kind: saved.request.kind,
        pageUrl: saved.request.pageUrl,
        desktopUrl: new URL(
          "/desktop",
          publicEnv.NEXT_PUBLIC_APP_URL
        ).toString(),
      })
      const template = {
        content: [
          { type: "text" as const, text: JSON.stringify(payload, null, 2) },
        ],
      }
      const codeSchema = z.object({
        code: z.string().min(4).max(32).describe("Sign-in code"),
      })
      const view = inputResponse(ctx.mcpReq.inputResponses, "code")
      const accepted = acceptedContent(
        ctx.mcpReq.inputResponses,
        "code",
        codeSchema
      )
      if (saved.request.kind === "2fa" && accepted?.code) {
        const loaded = await loadHelpContext(userId, saved.request.id)
        return submitHelpCode({
          userId,
          requestId: saved.request.id,
          code: accepted.code,
          loaded,
        })
      }
      if (view.kind === "elicit") return template
      if (
        saved.request.kind === "2fa" &&
        codeState &&
        clientSupportsFormElicitation(server.server.getClientCapabilities()) &&
        view.kind === "missing"
      ) {
        return inputRequired({
          inputRequests: {
            code: inputRequired.elicit({
              message: payload.message,
              requestedSchema: codeSchema,
            }),
          },
          requestState: await codeState.mint(
            { requestId: saved.request.id },
            ctx
          ),
        })
      }
      return template
    }
  )

  server.registerTool(
    "check_human_status",
    {
      title: "Check a human help request",
      description:
        "Return pending, resolved, declined, or expired for one help request. A declined request may include a note from the user. The call returns immediately. Poll again. Do not guess, resend, or sign in again while it is pending.",
      inputSchema: z.object({
        requestId: z.string().min(1).max(80),
      }),
    },
    async ({ requestId }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const quota = await rejectIfOverDailyQuota(
        userId,
        "check_human_status",
        "check human status"
      )
      if (quota) {
        return { isError: true, content: [{ type: "text", text: quota }] }
      }
      const loaded = await loadHelpContext(userId, requestId)
      const probed =
        loaded.desktop?.status === "running" && loaded.desktop.sandboxId
          ? await readOpenPage(loaded.desktop.sandboxId)
          : null
      const current = probed?.pageUrl ? probed : null
      const decision = decideStatus({
        request: loaded.request,
        current,
      })
      if (!decision.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: decision.message }],
        }
      }
      if (decision.nextStatus) {
        await setHelpStatus(decision.requestId, decision.nextStatus)
      }
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                requestId: decision.requestId,
                status: decision.status,
                ...(decision.status === "declined" &&
                loaded.request?.resolutionNote
                  ? { note: loaded.request.resolutionNote }
                  : {}),
              },
              null,
              2
            ),
          },
        ],
      }
    }
  )

  server.registerTool(
    "vault_list",
    {
      title: "List Vault Items",
      description:
        "List metadata for the user's Vault items (env_secret, login, wallet). Never returns secret values, passwords, or private keys.",
      inputSchema: z.object({
        kind: z.enum(["env_secret", "login", "wallet"]).optional(),
        query: z.string().max(120).optional(),
        domain: z.string().max(255).optional(),
      }),
    },
    async ({ kind, query, domain }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const vault = getVaultClient()
      if (!vault) {
        return {
          isError: true,
          content: [{ type: "text", text: VAULT_NOT_CONFIGURED_MESSAGE }],
        }
      }
      try {
        const list = await vault.listItems(userId, { kind, query, domain })
        return {
          content: [{ type: "text", text: JSON.stringify(list, null, 2) }],
        }
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof VaultClientError
                  ? error.message
                  : "Failed to list Vault items",
            },
          ],
        }
      }
    }
  )

  server.registerTool(
    "vault_fill_login",
    {
      title: "Fill Login from Vault",
      description:
        "Blindly fill username/email and password into the active Chromium tab on DISPLAY=:99 over CDP stdin. Refuses if the active tab hostname does not match the login's allowed websites or uses insecure HTTP (except localhost).",
      inputSchema: z.object({
        itemId: z.string().min(1),
        submit: z.boolean().optional(),
        approvalRequestId: z.string().min(1).max(80).optional(),
      }),
    },
    async ({ itemId, submit, approvalRequestId }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const vault = getVaultClient()
      if (!vault) {
        return {
          isError: true,
          content: [{ type: "text", text: VAULT_NOT_CONFIGURED_MESSAGE }],
        }
      }
      if (!desktopRuntime.vaultFillLogin) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Current desktop runtime does not support blind login fill.",
            },
          ],
        }
      }
      const target = await resolveTargetDesktop(
        userId,
        "vault_fill_login",
        `login fill ${itemId}`,
        true
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }
      const scopeKey = vaultApprovalScopeKey({ op: "login", itemId })
      const approved = await consumeVaultApproval(
        userId,
        approvalRequestId,
        scopeKey
      )
      let lease
      try {
        lease = await vault.issueLoginLease({
          userId,
          desktopId: target.desktopId,
          itemId,
          approved,
        })
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof VaultClientError
                  ? error.message
                  : "Failed to issue login lease",
            },
          ],
        }
      }
      if (lease.approvalRequired) {
        const host = lease.item.websites[0] ?? lease.item.label
        return requestVaultApproval({
          userId,
          reason: `Sign in to ${host}${lease.item.username ? ` as ${lease.item.username}` : ""}`,
          scopeKey,
        })
      }
      try {
        const res = await desktopRuntime.vaultFillLogin(target.sandboxId, {
          vaultLeaseId: lease.leaseId,
          submit,
          desktopId: target.desktopId,
        })
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "vault.login.fill",
          summary: res.ok
            ? `filled login host=${res.host ?? lease.item.websites[0] ?? "unknown"}`
            : `login fill failed: ${res.message}`,
          status: res.ok ? "ok" : "error",
        })
        const challenge = res.ok
          ? await challengeKindForDesktop(target.sandboxId)
          : null
        const body = res.ok
          ? `Filled login on ${res.host ?? lease.item.websites[0] ?? "page"}.`
          : res.message
        return {
          isError: !res.ok,
          content: [
            {
              type: "text",
              text: withChallengeHint(body, challenge),
            },
          ],
        }
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof Error ? error.message : "Login fill failed",
            },
          ],
        }
      }
    }
  )

  server.registerTool(
    "vault_sign_message",
    {
      title: "Sign Message with Vault Wallet",
      description:
        "Sign an EIP-191 personal message inside Kompyutah Vault without exposing the wallet private key.",
      inputSchema: z.object({
        itemId: z.string().min(1),
        message: z.string().min(1),
        reason: z.string().min(1).max(300),
        approvalRequestId: z.string().min(1).max(80).optional(),
      }),
    },
    async ({ itemId, message, reason, approvalRequestId }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const vault = getVaultClient()
      if (!vault) {
        return {
          isError: true,
          content: [{ type: "text", text: VAULT_NOT_CONFIGURED_MESSAGE }],
        }
      }
      const scopeKey = vaultApprovalScopeKey({
        op: "sign_message",
        itemId,
        message,
      })
      const approved = await consumeVaultApproval(
        userId,
        approvalRequestId,
        scopeKey
      )
      try {
        const res = await vault.signMessage({
          userId,
          itemId,
          message,
          approved,
        })
        if (res.approvalRequired) {
          return requestVaultApproval({
            userId,
            reason: `Sign message with ${res.label} (${res.address.slice(0, 6)}...${res.address.slice(-4)}): ${reason}`,
            scopeKey,
          })
        }
        const row = await ensureDesktopRow(userId)
        await recordAuditEvent({
          desktopId: row.id,
          userId,
          actor: "agent",
          tool: "vault.wallet.sign_message",
          summary: `signed message address=${res.address}`,
        })
        return {
          content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
        }
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof VaultClientError
                  ? error.message
                  : "Message signing failed",
            },
          ],
        }
      }
    }
  )

  server.registerTool(
    "vault_sign_typed_data",
    {
      title: "Sign EIP-712 Typed Data with Vault Wallet",
      description:
        "Sign EIP-712 typed data (x402 payments, EIP-3009 USDC authorization, ERC-20 Permit, orders) inside Kompyutah Vault without exposing the private key.",
      inputSchema: z.object({
        itemId: z.string().min(1),
        domain: z.record(z.string(), z.unknown()),
        types: z.record(z.string(), z.unknown()),
        primaryType: z.string().min(1),
        message: z.record(z.string(), z.unknown()),
        reason: z.string().min(1).max(300),
        approvalRequestId: z.string().min(1).max(80).optional(),
      }),
    },
    async ({
      itemId,
      domain,
      types,
      primaryType,
      message,
      reason,
      approvalRequestId,
    }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const vault = getVaultClient()
      if (!vault) {
        return {
          isError: true,
          content: [{ type: "text", text: VAULT_NOT_CONFIGURED_MESSAGE }],
        }
      }
      const scopeKey = vaultApprovalScopeKey({
        op: "sign_typed_data",
        itemId,
        domain,
        types,
        primaryType,
        message,
      })
      const approved = await consumeVaultApproval(
        userId,
        approvalRequestId,
        scopeKey
      )
      try {
        const res = await vault.signTypedData({
          userId,
          itemId,
          domain,
          types,
          primaryType,
          message,
          approved,
        })
        if (res.approvalRequired) {
          return requestVaultApproval({
            userId,
            reason: `Sign ${primaryType} with ${res.label} (${res.address.slice(0, 6)}...${res.address.slice(-4)}): ${reason}`,
            scopeKey,
          })
        }
        const row = await ensureDesktopRow(userId)
        await recordAuditEvent({
          desktopId: row.id,
          userId,
          actor: "agent",
          tool: "vault.wallet.sign_typed_data",
          summary: `signed ${primaryType} address=${res.address}`,
        })
        return {
          content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
        }
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof VaultClientError
                  ? error.message
                  : "Typed data signing failed",
            },
          ],
        }
      }
    }
  )

  server.registerTool(
    "vault_send_transaction",
    {
      title: "Sign or Send EVM Transaction with Vault Wallet",
      description:
        "Sign (and optionally broadcast) an EVM transaction inside Kompyutah Vault. Enforces allowedChains, maxTxValueWei, dailySpendLimitWei, and user approval policy.",
      inputSchema: z.object({
        itemId: z.string().min(1),
        chainId: z.number().int().positive(),
        to: z.string().min(1),
        valueWei: z.string().optional(),
        data: z.string().optional(),
        rpcUrl: z.string().optional(),
        broadcast: z.boolean().optional(),
        reason: z.string().min(1).max(300),
        approvalRequestId: z.string().min(1).max(80).optional(),
      }),
    },
    async ({
      itemId,
      chainId,
      to,
      valueWei,
      data,
      rpcUrl,
      broadcast,
      reason,
      approvalRequestId,
    }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const vault = getVaultClient()
      if (!vault) {
        return {
          isError: true,
          content: [{ type: "text", text: VAULT_NOT_CONFIGURED_MESSAGE }],
        }
      }
      const scopeKey = vaultApprovalScopeKey({
        op: "send_tx",
        itemId,
        chainId,
        to: to.toLowerCase(),
        valueWei: valueWei ?? "0",
        data: data ?? "",
      })
      const approved = await consumeVaultApproval(
        userId,
        approvalRequestId,
        scopeKey
      )
      try {
        const res = await vault.sendTransaction({
          userId,
          itemId,
          chainId,
          to,
          valueWei,
          data,
          rpcUrl,
          broadcast,
          approved,
        })
        if (res.approvalRequired) {
          return requestVaultApproval({
            userId,
            reason: `Send tx on chain ${chainId} to ${to} (${valueWei ?? "0"} wei) with ${res.label}: ${reason}`,
            scopeKey,
          })
        }
        const row = await ensureDesktopRow(userId)
        await recordAuditEvent({
          desktopId: row.id,
          userId,
          actor: "agent",
          tool: "vault.wallet.tx",
          summary: `chain=${chainId} to=${to} value=${valueWei ?? "0"} tx=${res.txHash ?? "signed-only"}`,
        })
        return {
          content: [{ type: "text", text: JSON.stringify(res, null, 2) }],
        }
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text:
                error instanceof VaultClientError
                  ? error.message
                  : "Transaction failed",
            },
          ],
        }
      }
    }
  )

  server.registerTool(
    "submit_code",
    {
      title: "Submit a verification code",
      description:
        "Type a 2FA code for one pending request_human id, and only when that same page and tab are still open. The code is not written to the audit log. Do not retry, resend, or sign in again.",
      inputSchema: z.object({
        requestId: z.string().min(1).max(80),
        code: z.string().min(1).max(64),
      }),
    },
    async ({ requestId, code }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }
      const loaded = await loadHelpContext(userId, requestId)
      return submitHelpCode({ userId, requestId, code, loaded })
    }
  )

  return server
})

function resolveDesktopPathExpr(
  path: string | undefined,
  fallback: string
): string {
  if (!path) return fallback
  if (path === "~") return "$HOME"
  if (path.startsWith("~/")) return `$HOME/${shellQuote(path.slice(2))}`
  if (path.startsWith("/")) return shellQuote(path)
  return `$HOME/workspace/${shellQuote(path)}`
}

function buildWindowCommand(
  action: "list" | "focus" | "minimize" | "maximize" | "close",
  windowId?: string,
  title?: string
): string {
  if (action === "list") return "DISPLAY=:99 wmctrl -l -p"
  if (windowId) {
    const id = shellQuote(windowId)
    switch (action) {
      case "focus":
        return `DISPLAY=:99 wmctrl -i -a ${id}`
      case "minimize":
        return `DISPLAY=:99 xdotool windowminimize ${id}`
      case "maximize":
        return `DISPLAY=:99 wmctrl -i -r ${id} -b toggle,maximized_vert,maximized_horz`
      case "close":
        return `DISPLAY=:99 wmctrl -i -c ${id}`
    }
  }
  const name = shellQuote(title ?? "")
  switch (action) {
    case "focus":
      return `DISPLAY=:99 wmctrl -a ${name}`
    case "minimize":
      return `DISPLAY=:99 xdotool search --name ${name} windowminimize`
    case "maximize":
      return `DISPLAY=:99 wmctrl -r ${name} -b toggle,maximized_vert,maximized_horz`
    case "close":
      return `DISPLAY=:99 wmctrl -c ${name}`
  }
}

async function runGuardedDesktopCommand(input: {
  userId: string | null | undefined
  tool: string
  summary: string
  command: string
  isSuccess?: (result: {
    exitCode: number
    stdout: string
    stderr: string
  }) => boolean
  formatOutput: (result: {
    exitCode: number
    stdout: string
    stderr: string
  }) => string
}) {
  const { userId, tool, summary, command, isSuccess, formatOutput } = input
  if (!userId) {
    return {
      isError: true,
      content: [
        { type: "text" as const, text: "Missing authenticated user ID." },
      ],
    }
  }

  const target = await resolveTargetDesktop(userId, tool, summary, true)
  if (!target.ok) {
    return {
      isError: true,
      content: [{ type: "text" as const, text: target.message }],
    }
  }

  try {
    const result = await desktopRuntime.run(target.sandboxId, command)
    const ok = isSuccess ? isSuccess(result) : result.exitCode === 0
    await recordAuditEvent({
      desktopId: target.desktopId,
      userId,
      actor: "agent",
      tool,
      summary: ok ? summary : `${summary} (exit ${result.exitCode})`,
      status: ok ? "ok" : "error",
    })
    return {
      isError: !ok,
      content: [
        {
          type: "text" as const,
          text: ok
            ? formatOutput(result)
            : result.stderr ||
              result.stdout ||
              `Command exited with ${result.exitCode}`,
        },
      ],
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Command failed"
    await recordAuditEvent({
      desktopId: target.desktopId,
      userId,
      actor: "agent",
      tool,
      summary: `${summary}: failed`,
      status: "error",
    })
    return {
      isError: true,
      content: [{ type: "text" as const, text: message }],
    }
  }
}

async function submitHelpCode(input: {
  userId: string
  requestId: string
  code: string
  loaded: Awaited<ReturnType<typeof loadHelpContext>>
}) {
  const { userId, requestId, code, loaded } = input
  if (!loaded.request) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: "Unknown help request. Call request_human again.",
        },
      ],
    }
  }
  const target = await resolveTargetDesktop(
    userId,
    "submit_code",
    "submit code",
    true
  )
  if (!target.ok) {
    return {
      isError: true,
      content: [
        { type: "text" as const, text: scrubbed(target.message, code) },
      ],
    }
  }
  const current = await readOpenPage(target.sandboxId)
  if (!current.pageUrl) {
    return {
      isError: true,
      content: [
        {
          type: "text" as const,
          text: "The page could not be read. Do not retry or resend. Call check_human_status.",
        },
      ],
    }
  }
  let plan = decideSubmit({
    request: loaded.request,
    pending: loaded.pending,
    current,
    code,
  })
  if (plan.typeCode) {
    let typed: "typed" | "page-mismatch" | "no-field" | "failed" = "failed"
    try {
      const result = await desktopRuntime.run(
        target.sandboxId,
        buildTypeCodeCommand(),
        {
          stdin: plan.typeCode,
          timeoutMs: 20_000,
          envs: { KOMPYUTAH_PAGE_URL: loaded.request.pageUrl },
        }
      )
      typed = interpretTypeResult(result.exitCode, result.stderr)
    } catch {
      typed = "failed"
    }
    plan = planAfterType(typed)
  }
  if (plan.nextStatus) {
    await setHelpStatus(requestId, plan.nextStatus)
  }
  const summary = plan.auditSummary ? scrubCode(plan.auditSummary, code) : null
  if (summary) {
    await recordAuditEvent({
      desktopId: target.desktopId,
      userId,
      actor: "agent",
      tool: "human.help.code",
      summary,
      status: plan.isError ? "error" : "ok",
    })
  } else if (plan.auditSummary) {
    await recordAuditEvent({
      desktopId: target.desktopId,
      userId,
      actor: "agent",
      tool: "human.help.code",
      summary: "code submit failed",
      status: "error",
    })
  }
  return {
    isError: plan.isError,
    content: [{ type: "text" as const, text: scrubbed(plan.message, code) }],
  }
}

function scrubbed(text: string, code: string): string {
  return (
    scrubCode(text, code) ??
    "The code was not typed. Do not retry or resend. Call request_human if the page changed."
  )
}

function vaultApprovalScopeKey(scope: Record<string, unknown>): string {
  const hash = createHash("sha256")
    .update(JSON.stringify(scope))
    .digest("hex")
    .slice(0, 32)
  return `vault:${hash}`
}

async function consumeVaultApproval(
  userId: string,
  approvalRequestId: string | undefined,
  scopeKey: string
): Promise<boolean> {
  if (!approvalRequestId) return false
  const [consumed] = await db
    .update(humanHelpRequest)
    .set({ status: "expired" })
    .where(
      and(
        eq(humanHelpRequest.id, approvalRequestId),
        eq(humanHelpRequest.userId, userId),
        eq(humanHelpRequest.kind, "vault_approval"),
        eq(humanHelpRequest.status, "resolved"),
        eq(humanHelpRequest.tabKey, scopeKey)
      )
    )
    .returning({ id: humanHelpRequest.id })
  return Boolean(consumed)
}

async function requestVaultApproval(input: {
  userId: string
  reason: string
  scopeKey: string
}) {
  const created = await saveHelpRequest({
    userId: input.userId,
    kind: "vault_approval",
    reason: boundReason(input.reason),
    pageUrl: "",
    tabKey: input.scopeKey,
  })
  if (created.created && created.auditSummary) {
    await recordAuditEvent({
      desktopId: created.desktopId,
      userId: input.userId,
      actor: "agent",
      tool: "human.help.request",
      summary: created.auditSummary,
    })
  }
  const desktopUrl = new URL(
    "/desktop",
    publicEnv.NEXT_PUBLIC_APP_URL
  ).toString()
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(
          {
            status: "approval_required",
            requestId: created.request.id,
            message: `Waiting for user approval on ${desktopUrl}. Call check_human_status with requestId "${created.request.id}" until status is "resolved", then retry with approvalRequestId "${created.request.id}".`,
          },
          null,
          2
        ),
      },
    ],
  }
}

export const handleMcpRequest = requireMcpAuth(
  auth,
  async (request, claims) => {
    const userId = claims.sub
    if (!userId) {
      return Response.json(
        {
          error: "invalid_token",
          error_description: "Access token missing subject claim",
        },
        { status: 401 }
      )
    }

    const scopes =
      typeof claims.scope === "string"
        ? claims.scope.split(" ").filter(Boolean)
        : []

    return mcpHttpHandler.fetch(request, {
      authInfo: {
        token: "",
        clientId: String(claims.client_id ?? claims.azp ?? "mcp-client"),
        scopes,
        extra: { userId },
      },
    })
  },
  {
    resource: mcpResourceUrl,
  }
)
