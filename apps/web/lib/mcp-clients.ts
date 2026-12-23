import { mcpEndpoint } from "./mcp-path"

export type McpSnippet = {
  filename: string
  code: string
}

export type McpClientGuide = {
  id: string
  lab: string
  name: string
  summary: string
  docsUrl: string
  steps: string[]
  snippets: McpSnippet[]
}

function jsonSnippet(filename: string, value: unknown): McpSnippet {
  return {
    filename,
    code: JSON.stringify(value, null, 2),
  }
}

export function mcpClientGuides(endpoint: string): McpClientGuide[] {
  return [
    {
      id: "claude-code",
      lab: "Anthropic",
      name: "Claude Code",
      summary:
        "Claude Code connects from your machine. A JSON entry with a url and no type is treated as a local stdio server, so set type to http.",
      docsUrl: "https://code.claude.com/docs/en/mcp",
      steps: [
        "Add the server, then open Claude Code and run /mcp. Choose the server and sign in. Leave the Authorization header unset so the OAuth flow can run.",
      ],
      snippets: [
        {
          filename: "terminal",
          code: `claude mcp add --transport http kompyutah ${endpoint}`,
        },
        jsonSnippet(".mcp.json", {
          mcpServers: {
            kompyutah: {
              type: "http",
              url: endpoint,
            },
          },
        }),
      ],
    },
    {
      id: "claude-desktop",
      lab: "Anthropic",
      name: "Claude Desktop",
      summary:
        "Claude Desktop and claude.ai connect to custom connectors from Anthropic's servers, not from your laptop. The endpoint has to be a public HTTPS address.",
      docsUrl:
        "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
      steps: [
        "On a Pro or Max plan, open Customize, then Connectors. Choose Add, then Add custom connector.",
        "Name it kompyutah and paste the endpoint, including /mcp.",
        "When Claude shows the OAuth client choice, pick Use Claude's published identity. Do not add an API key or request header. You do not paste a pre-shared client id. The server can still register a client and issue a client id.",
        "On organization plans an owner adds the connector under Organization settings, Connectors, Add, Custom, Web. Members then connect it from Customize.",
      ],
      snippets: [
        {
          filename: "remote MCP server URL",
          code: endpoint,
        },
      ],
    },
    {
      id: "codex",
      lab: "OpenAI",
      name: "Codex CLI",
      summary:
        "Codex stores the server in config.toml and signs in with OAuth. The default auth mode is oauth, so you do not set a bearer token.",
      docsUrl: "https://learn.chatgpt.com/docs/extend/mcp",
      steps: [
        "Add the server, then run codex mcp login kompyutah and finish the browser sign-in.",
      ],
      snippets: [
        {
          filename: "terminal",
          code: `codex mcp add kompyutah --url ${endpoint}\ncodex mcp login kompyutah`,
        },
        {
          filename: "~/.codex/config.toml",
          code: `[mcp_servers.kompyutah]\nurl = "${endpoint}"\n`,
        },
      ],
    },
    {
      id: "chatgpt-desktop",
      lab: "OpenAI",
      name: "ChatGPT desktop",
      summary:
        "The ChatGPT desktop app, the Codex CLI, and the IDE extension share the same Codex config on one machine.",
      docsUrl: "https://learn.chatgpt.com/docs/extend/mcp",
      steps: [
        "Open Settings, then MCP servers. Choose Add server.",
        "Name it kompyutah, choose Streamable HTTP, and paste the endpoint.",
        "Save, choose Restart, then Authenticate when the server asks for OAuth.",
        "You can also add it with the Codex CLI. The desktop app reads the same file.",
      ],
      snippets: [
        {
          filename: "streamable HTTP URL",
          code: endpoint,
        },
      ],
    },
    {
      id: "chatgpt-web",
      lab: "OpenAI",
      name: "ChatGPT connectors",
      summary:
        "ChatGPT on the web does not read ~/.codex/config.toml. A custom connector is called from OpenAI's cloud, so the endpoint has to be public HTTPS.",
      docsUrl:
        "https://developers.openai.com/api/docs/guides/custom-mcp-server",
      steps: [
        "Open ChatGPT Plugins, choose the plus button, then Add custom MCP server.",
        "Enter a name and the endpoint. Choose OAuth. Leave the client id and secret empty so ChatGPT can identify itself.",
        "Create the plugin, then enable it in a conversation.",
      ],
      snippets: [
        {
          filename: "server URL",
          code: endpoint,
        },
      ],
    },
    {
      id: "gemini-cli",
      lab: "Google",
      name: "Gemini CLI",
      summary:
        "Gemini CLI discovers OAuth from the server. The default auth provider is dynamic_discovery. Do not set google_credentials for this endpoint.",
      docsUrl: "https://geminicli.com/docs/tools/mcp-server/",
      steps: [
        "Add the server with the CLI. On first use, the CLI opens a browser when the server returns 401.",
      ],
      snippets: [
        {
          filename: "terminal",
          code: `gemini mcp add --transport http kompyutah ${endpoint}`,
        },
        jsonSnippet("~/.gemini/settings.json", {
          mcpServers: {
            kompyutah: {
              httpUrl: endpoint,
            },
          },
        }),
      ],
    },
    {
      id: "cursor",
      lab: "Cursor",
      name: "Cursor editor and CLI",
      summary:
        "The editor and the agent CLI read the same mcp.json. A url entry is the streamable HTTP transport. Omit the auth object. That object is only for a client id the provider gives you, and Kompyutah does not.",
      docsUrl: "https://cursor.com/docs/mcp",
      steps: [
        "Save the file, then run agent mcp login kompyutah. In the editor, enable the server under Tools and MCP and complete the browser sign-in.",
      ],
      snippets: [
        jsonSnippet("~/.cursor/mcp.json", {
          mcpServers: {
            kompyutah: {
              url: endpoint,
            },
          },
        }),
        {
          filename: "terminal",
          code: "agent mcp login kompyutah",
        },
      ],
    },
    {
      id: "grok",
      lab: "xAI",
      name: "Grok",
      summary:
        "The grok CLI adds a remote HTTP server and opens a browser for OAuth on first use. Tokens stay in ~/.grok/mcp_credentials.json.",
      docsUrl: "https://docs.x.ai/build/features/mcp-servers",
      steps: ["Add the server. Do not pass an Authorization header."],
      snippets: [
        {
          filename: "terminal",
          code: `grok mcp add --transport http kompyutah ${endpoint}`,
        },
        {
          filename: "~/.grok/config.toml",
          code: `[mcp_servers.kompyutah]\nurl = "${endpoint}"\n`,
        },
      ],
    },
    {
      id: "hermes",
      lab: "Nous Research",
      name: "Hermes Agent",
      summary:
        "Hermes Agent stores a remote server in ~/.hermes/config.yaml. Set auth to oauth so it runs OAuth with PKCE and opens a browser. Do not put a bearer token in the file. When the server publishes a client identity document, Hermes uses that and does not ask for a client id.",
      docsUrl:
        "https://hermes-agent.nousresearch.com/docs/user-guide/features/mcp",
      steps: [
        "Add the server, then run hermes mcp login kompyutah and approve the browser prompt. Hermes Desktop reads the same config.",
      ],
      snippets: [
        {
          filename: "terminal",
          code: `hermes mcp add --url ${endpoint} --auth oauth kompyutah\nhermes mcp login kompyutah`,
        },
        {
          filename: "~/.hermes/config.yaml",
          code: `mcp_servers:\n  kompyutah:\n    url: "${endpoint}"\n    auth: oauth\n`,
        },
      ],
    },
    {
      id: "vscode",
      lab: "GitHub",
      name: "VS Code and Copilot",
      summary:
        "Copilot reads ~/.copilot/mcp-config.json, or $COPILOT_HOME/mcp-config.json when that variable is set. The older .vscode/mcp.json file belongs to the deprecated local extension.",
      docsUrl:
        "https://code.visualstudio.com/docs/agents/reference/mcp-configuration",
      steps: [
        "Save the file, start a Copilot session, and choose Authenticate when the server asks you to sign in. Do not put a bearer token in the file.",
      ],
      snippets: [
        jsonSnippet("~/.copilot/mcp-config.json", {
          mcpServers: {
            kompyutah: {
              type: "http",
              url: endpoint,
            },
          },
        }),
      ],
    },
    {
      id: "windsurf",
      lab: "Windsurf",
      name: "Windsurf",
      summary:
        "Cascade supports OAuth for a streamable HTTP server. The config file path depends on the build, so open it from the MCP menu instead of guessing the path.",
      docsUrl: "https://docs.devin.ai/windsurf/plugins/cascade/mcp",
      steps: [
        "In Cascade, open the MCP menu and choose Open MCP config file.",
        "Add the server with serverUrl. Do not set headers. Refresh the MCP list and sign in when asked.",
      ],
      snippets: [
        jsonSnippet("mcp_config.json", {
          mcpServers: {
            kompyutah: {
              serverUrl: endpoint,
            },
          },
        }),
      ],
    },
  ]
}

export function renderDocsMarkdown(endpoint: string): string {
  const guides = mcpClientGuides(endpoint)
  const sections = guides.map((guide) => {
    const steps = guide.steps.map((step) => `- ${step}`).join("\n")
    const snippets = guide.snippets
      .map(
        (snippet) =>
          `#### ${snippet.filename}\n\n\`\`\`\n${snippet.code}\n\`\`\``
      )
      .join("\n\n")
    return `## ${guide.name}\n\n${guide.summary}\n\nDocs: ${guide.docsUrl}\n\n${steps}\n\n${snippets}`
  })

  return `# Connect Kompyutah

The MCP endpoint for this deployment is \`${endpoint}\`.

Sign in with OAuth when the client asks. Do not paste an API key or Authorization header. The browser sign-in page accepts X or an email code or email link. After that login, approve the consent screen. Kompyutah publishes OAuth metadata at \`/.well-known/oauth-protected-resource\` and \`/.well-known/oauth-authorization-server\`.

Clients that connect from their own servers, such as Claude Desktop connectors and ChatGPT on the web, need this URL on public HTTPS. A CLI on your machine can use the URL of the deployment you are signed in to.

${sections.join("\n\n")}
`
}

export const MCP_TOOL_LINES = [
  "desktop_status: status, sandbox id, live view URL, plan quota, and the takeover lock. This call does not start the desktop.",
  "desktop_screenshot: take a PNG screenshot of the desktop.",
  "desktop_click: move the pointer and click. Blocked during human takeover.",
  "desktop_type: type into the focused window, and optionally press Return. Blocked during human takeover.",
  "desktop_shell: run a shell command. mise is the way to install runtimes and tools. Preinstalled apps and CLIs include alacritty, mousepad, libreoffice (Writer/Calc/Impress), evince, pdftotext, pandoc, gh, jq, rg, fdfind, sqlite3, ffmpeg, xclip, wmctrl, and Python libs pypdf, openpyxl, python-docx, and pandas. Blocked during human takeover.",
  "desktop_file: read or write a file. Writes are blocked during human takeover.",
  "desktop_clipboard: get or set the X11 clipboard on DISPLAY=:99 via xclip. Blocked during human takeover.",
  "desktop_window: list, focus, minimize, maximize, or close windows on DISPLAY=:99 via wmctrl and xdotool. Blocked during human takeover.",
  "desktop_find: search workspace files (fd/fdfind) or file contents (rg). Blocked during human takeover.",
  "desktop_open: open a file path or URL in its default GUI application via xdg-open. Blocked during human takeover.",
  "vault_list: list metadata for the user's Vault items (env_secret, login, wallet). Never returns plaintext secrets or private keys.",
  "vault_fill_login: blindly fill a matching website login into the active Chromium tab over CDP stdin. Refuses mismatched hosts or insecure HTTP (except localhost).",
  "vault_sign_message: sign an EIP-191 personal message inside Kompyutah Vault using a stored EVM wallet without exposing its private key.",
  "vault_sign_typed_data: sign EIP-712 typed data (x402, EIP-3009, Permit, orders) inside Kompyutah Vault without exposing its private key.",
  "vault_send_transaction: sign or broadcast an EVM transaction inside Kompyutah Vault, enforcing chain allowlists, per-tx/daily caps, and user approvals.",
  "desktop_snapshot: list, create, or restore a desktop snapshot. Create and restore are blocked during human takeover.",
  "desktop_browser: drive the desktop's browser. Reads still work during human takeover.",
  "desktop_ui: inspect and operate Linux windows through the accessibility tree. Reads still work during human takeover.",
  "request_human: ask the person to finish 2FA, a captcha, SSO, a push approval, or a passkey. Do not guess or resend.",
  "check_human_status: pending, resolved, declined, or expired for one help request. Poll again.",
  "submit_code: type a 2FA code for one pending request_human id on the same page and tab. The code is not written to the audit log.",
] as const

export function renderLlmsTxt(origin: string): string {
  const base = origin.endsWith("/") ? origin : `${origin}/`
  const endpoint = mcpEndpoint(origin)
  const tools = MCP_TOOL_LINES.map((line) => `- ${line}`).join("\n")

  return `# Kompyutah

> A persistent cloud desktop for one person. An agent drives it through one OAuth-protected MCP endpoint, and the same desktop is visible in the browser over VNC.

Each account has one Linux desktop. Files and browser logins on its disk survive a pause. Open tabs and running programs do not.

Free plan: 1000 MCP tool calls per day, 1 snapshot, and a 7-day audit log. The desktop pauses after 20 minutes idle.

MCP endpoint: ${endpoint}

OAuth discovery: ${base}.well-known/oauth-protected-resource and ${base}.well-known/oauth-authorization-server

## Connect

Add that endpoint as a remote HTTP MCP server. Leave the Authorization header unset. Do not paste an API key.

When the client opens OAuth, the browser sign-in page accepts X, an email code, or an email link. An email code and an email link both create an account on first use. Password sign-up stays closed. After that login, approve the consent screen.

A tool that needs the machine starts or resumes the desktop when it is not already running.

## Tools

${tools}

## Docs

- [Connect an MCP client](${base}docs): Claude Code, Claude Desktop, Codex, ChatGPT, Gemini CLI, Cursor, Grok, Hermes Agent, VS Code, and Windsurf.
- [The same guide as markdown](${base}docs.md)
- [Privacy](${base}legal/privacy): account data, isolated desktops, and audit logs.
- [Terms](${base}legal/terms): accounts, MCP access, and billing.
- [Disclaimer](${base}legal/disclaimer): agent actions, third-party sites, and snapshots.
`
}

export function llmsTxtResponse(origin: string): Response {
  return new Response(renderLlmsTxt(origin), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  })
}
