"use client"

import { useAuth } from "@better-auth-ui/react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  currentOAuthQuery,
  magicLinkCallbackURL,
} from "@/lib/auth/oauth-continuation"
import { useSignInContinuation } from "@/lib/auth/use-sign-in-continuation"

type MailClient = {
  emailOtp: {
    sendVerificationOtp: (input: {
      email: string
      type: "sign-in"
    }) => Promise<{ error: { message?: string } | null }>
  }
  signIn: {
    emailOtp: (input: {
      email: string
      otp: string
      name?: string
      oauth_query?: string
    }) => Promise<{ data: unknown; error: { message?: string } | null }>
    magicLink: (input: {
      email: string
      name?: string
      callbackURL: string
    }) => Promise<{ error: { message?: string } | null }>
  }
}

export function EmailCodePanel() {
  const { authClient, baseURL, redirectTo } = useAuth()
  const client = authClient as unknown as MailClient
  const continueSignIn = useSignInContinuation()
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [codeSent, setCodeSent] = useState(false)
  const [linkSent, setLinkSent] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  const address = email.trim().toLowerCase()

  async function sendCode() {
    setPending(true)
    setError("")
    const result = await client.emailOtp.sendVerificationOtp({
      email: address,
      type: "sign-in",
    })
    setPending(false)
    if (result.error) {
      setError(result.error.message || "Could not send the code")
      return
    }
    setCodeSent(true)
    setLinkSent(false)
  }

  async function verifyCode() {
    setPending(true)
    setError("")
    const oauthQuery = currentOAuthQuery()
    const result = await client.signIn.emailOtp({
      email: address,
      otp: otp.trim(),
      name: address.split("@")[0] || "user",
      ...(oauthQuery ? { oauth_query: oauthQuery } : {}),
    })
    setPending(false)
    if (result.error) {
      setError(result.error.message || "That code was not accepted")
      return
    }
    continueSignIn(result.data)
  }

  async function sendLink() {
    setPending(true)
    setError("")
    const result = await client.signIn.magicLink({
      email: address,
      name: address.split("@")[0] || "user",
      callbackURL: magicLinkCallbackURL(baseURL || window.location.origin, redirectTo),
    })
    setPending(false)
    if (result.error) {
      setError(result.error.message || "Could not send the link")
      return
    }
    setLinkSent(true)
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="text-sm font-medium" htmlFor="email-code">
        Email
      </label>
      <Input
        id="email-code"
        type="email"
        autoComplete="email"
        value={email}
        disabled={pending}
        placeholder="you@example.com"
        onChange={(event) => {
          setEmail(event.target.value)
        }}
      />
      {codeSent ? (
        <Input
          id="email-otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="Email code"
          value={otp}
          disabled={pending}
          onChange={(event) => {
            setOtp(event.target.value)
          }}
        />
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {linkSent ? (
        <p className="text-sm text-muted-foreground">
          Check your email for a sign-in link.
        </p>
      ) : null}
      <Button
        type="button"
        className="btn-aqua"
        disabled={pending || address === "" || (codeSent && otp.trim() === "")}
        onClick={() => {
          void (codeSent ? verifyCode() : sendCode())
        }}
      >
        {codeSent ? "Sign in with code" : "Email me a code"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="btn-paper"
        disabled={pending || address === ""}
        onClick={() => {
          void sendLink()
        }}
      >
        Email me a link
      </Button>
    </div>
  )
}
