import { requireMcpAuth } from "@better-auth/mcp"
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server"
import { eq } from "drizzle-orm"
import { z } from "zod"

import { auth, mcpResourceUrl } from "@/server/auth"
import { db } from "@/server/db"
import { desktop } from "@/server/db/schema"
import {
  captureSandboxScreenshot,
  readSandboxFile,
  runSandboxCommand,
  writeSandboxFile,
} from "@/server/lib/e2b"
import {
  getDesktopForUser,
  recordAuditEvent,
  startOrResumeDesktop,
} from "@/server/routes/desktop/service"

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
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

  if (requireWriteControl && existing?.takeoverActive) {
    await recordAuditEvent({
      desktopId: existing.id,
      userId,
      actor: "agent",
      tool,
      summary: `blocked (${summary}): human takeover active`,
      status: "blocked",
    })
    return {
      ok: false,
      message:
        "Human takeover is active on this desktop. Wait until the user releases control in /desktop.",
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

const mcpHttpHandler = createMcpHandler((ctx) => {
  const userId =
    typeof ctx.authInfo?.extra?.userId === "string"
      ? ctx.authInfo.extra.userId
      : ""

  const server = new McpServer({
    name: "kompyutah",
    version: "1.0.0",
  })

  server.registerTool(
    "desktop_status",
    {
      title: "Desktop Status",
      description:
        "Inspect the status, sandbox ID, VNC URL, and human takeover lock of the user's persistent cloud desktop.",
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
        const base64Png = await captureSandboxScreenshot(target.sandboxId)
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
              type: "image",
              data: base64Png,
              mimeType: "image/png",
            },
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
    "desktop_click",
    {
      title: "Click Mouse",
      description:
        "Move the mouse to (x, y) on DISPLAY=:99 and click. Blocked while human takeover is active.",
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
        const result = await runSandboxCommand(target.sandboxId, cmd)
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
        "Type text into the focused window on DISPLAY=:99, optionally pressing Return. Blocked while human takeover is active.",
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

      const preview = text.length > 40 ? `${text.slice(0, 40)}…` : text
      const summary = `type "${preview}"${pressEnter ? " + Enter" : ""}`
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
        const result = await runSandboxCommand(target.sandboxId, cmd)
        const ok = result.exitCode === 0
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_type",
          summary: ok ? summary : `${summary} (exit ${result.exitCode})`,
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
    "desktop_shell",
    {
      title: "Run Shell Command",
      description:
        "Execute a shell command inside the user's persistent cloud desktop with DISPLAY=:99. Blocked while human takeover is active.",
      inputSchema: z.object({
        command: z.string().min(1),
      }),
    },
    async ({ command }) => {
      if (!userId) {
        return {
          isError: true,
          content: [{ type: "text", text: "Missing authenticated user ID." }],
        }
      }

      const preview = command.length > 64 ? `${command.slice(0, 64)}…` : command
      const target = await resolveTargetDesktop(
        userId,
        "desktop_shell",
        preview,
        true
      )
      if (!target.ok) {
        return {
          isError: true,
          content: [{ type: "text", text: target.message }],
        }
      }

      try {
        const result = await runSandboxCommand(target.sandboxId, command)
        await recordAuditEvent({
          desktopId: target.desktopId,
          userId,
          actor: "agent",
          tool: "desktop_shell",
          summary: `${preview} (exit ${result.exitCode})`,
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
          const text = await readSandboxFile(target.sandboxId, path)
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

        await writeSandboxFile(target.sandboxId, path, content ?? "")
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

  return server
})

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
