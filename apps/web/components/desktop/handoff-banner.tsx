"use client"

import {
  type HandoffNotice,
  type HandoffState,
  canCompleteHandoff,
} from "@/lib/handoff"

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"

type Approval = NonNullable<HandoffNotice["approval"]>

function ApprovalFields({ fields }: { fields: Approval["fields"] }) {
  return (
    <dl className="space-y-1.5">
      {fields.map((field, index) => {
        const lines = field.text.split("\n").length
        return (
          <div key={index} className="sm:flex sm:gap-3">
            <dt className="shrink-0 font-mono text-[11px] break-words text-[var(--fg-muted)] sm:w-48">
              <bdo dir="ltr">{field.label}</bdo>
              {lines > 1 ? ` · ${lines} lines` : null}
            </dt>
            <dd className="min-w-0 flex-1 font-mono text-xs">
              <bdo
                dir="ltr"
                tabIndex={lines > 1 || field.text.length > 400 ? 0 : undefined}
                className={`block max-h-48 overflow-auto [overflow-wrap:anywhere] whitespace-pre-wrap ${focusRing}`}
              >
                {field.text}
              </bdo>
              {field.hiddenBytes > 0 ? (
                <p className="font-semibold text-[var(--accent-crimson)]">
                  {field.hiddenBytes} more bytes not shown
                </p>
              ) : null}
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

function ApprovalPayload({ approval }: { approval: Approval }) {
  return (
    <div className="mt-2 max-h-[50svh] space-y-2 overflow-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
      <ApprovalFields fields={approval.fields} />
      {approval.details.length > 0 ? (
        <details>
          <summary
            className={`cursor-pointer font-mono text-[11px] text-[var(--fg-muted)] ${focusRing}`}
          >
            Show full data
          </summary>
          <div className="mt-1.5">
            <ApprovalFields fields={approval.details} />
          </div>
        </details>
      ) : null}
      {approval.hiddenFields > 0 ? (
        <p className="font-mono text-xs font-semibold text-[var(--accent-crimson)]">
          {approval.hiddenFields} more fields not shown
        </p>
      ) : null}
      {approval.claim ? (
        <p className="border-t border-[var(--border-subtle)] pt-2 text-xs [overflow-wrap:anywhere] text-[var(--fg-muted)]">
          The agent says (not verified): <bdo dir="ltr">{approval.claim}</bdo>
        </p>
      ) : null}
    </div>
  )
}

export function HandoffBanner({
  handoff,
  controlling,
  busy,
  canTakeControl,
  canSettle,
  canApprove,
  declineNote,
  onDeclineNote,
  onTakeControl,
  onDone,
  onDecline,
  alerts,
  onEnableAlerts,
}: {
  handoff: Extract<HandoffState, { phase: "open" }>
  controlling: boolean
  busy: boolean
  canTakeControl: boolean
  canSettle: boolean
  canApprove: boolean
  declineNote: string
  onDeclineNote: (value: string) => void
  onTakeControl: () => void
  onDone: () => void
  onDecline: () => void
  alerts: NotificationPermission | "unsupported"
  onEnableAlerts: () => void
}) {
  const isVaultApproval = handoff.notice.kind === "vault_approval"
  const detail = [
    handoff.activity ? `doing ${handoff.activity}` : null,
    handoff.deadlineLabel,
  ]
    .filter(Boolean)
    .join(" · ")

  return (
    <div className="border-b border-[var(--accent-pen)] bg-[var(--bg-paper)] px-3.5 py-2 text-[var(--fg-ink)]">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="shrink-0 font-mono text-[11px] text-[var(--accent-pen)]">
          {isVaultApproval ? "vault approval" : "handoff"}
        </p>
        <p
          className="min-w-0 flex-1 truncate text-sm font-medium"
          title={[handoff.headline, detail].filter(Boolean).join(" · ")}
        >
          {handoff.headline}
          {detail ? (
            <span className="ml-2 font-mono text-[11px] font-normal text-[var(--fg-muted)]">
              {detail}
            </span>
          ) : null}
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isVaultApproval && canTakeControl && !controlling ? (
            <button
              type="button"
              disabled={busy}
              onClick={onTakeControl}
              className={`btn-aqua inline-flex min-h-8 items-center px-3 font-mono text-[11px] font-medium disabled:opacity-50 ${focusRing}`}
            >
              Take control
            </button>
          ) : null}
          {canCompleteHandoff({
            notice: handoff.notice,
            canSettle,
            isOwnDesktop: canApprove,
          }) ? (
            <button
              type="button"
              disabled={busy}
              onClick={onDone}
              className={`${isVaultApproval ? "btn-aqua" : "btn-paper"} inline-flex min-h-8 items-center px-3 font-mono text-[11px] font-medium disabled:opacity-50 ${focusRing}`}
            >
              {isVaultApproval ? "Approve" : "Done, hand back"}
            </button>
          ) : null}
          {isVaultApproval && canSettle ? (
            <button
              type="button"
              disabled={busy}
              onClick={onDecline}
              className={`btn-paper inline-flex min-h-8 items-center px-3 font-mono text-[11px] font-medium text-[var(--accent-crimson)] disabled:opacity-50 ${focusRing}`}
            >
              Deny
            </button>
          ) : null}
          {alerts === "default" ? (
            <button
              type="button"
              onClick={onEnableAlerts}
              className={`font-mono text-[11px] text-[var(--fg-muted)] underline-offset-4 hover:underline ${focusRing}`}
            >
              alert me
            </button>
          ) : null}
        </div>
      </div>
      {handoff.notice.approval ? (
        <ApprovalPayload approval={handoff.notice.approval} />
      ) : isVaultApproval ? (
        <p className="mt-2 text-xs text-[var(--fg-muted)]">
          This request has no details to show, so it cannot be approved. Deny it
          and let the agent ask again.
        </p>
      ) : null}
      {canSettle && !isVaultApproval ? (
        <form
          className="mt-2 flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            onDecline()
          }}
        >
          {handoff.secretNote ? (
            <p
              className="min-w-0 flex-1 truncate font-mono text-[11px] text-[var(--fg-muted)]"
              title={handoff.secretNote}
            >
              The agent can still see this page until you take control.
            </p>
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <label className="sr-only" htmlFor={`decline-${handoff.notice.id}`}>
            Why you cannot do this
          </label>
          <input
            id={`decline-${handoff.notice.id}`}
            value={declineNote}
            onChange={(event) => onDeclineNote(event.target.value)}
            placeholder="optional reason"
            className={`h-8 w-40 shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] text-[var(--fg-ink)] sm:w-56 ${focusRing}`}
          />
          <button
            type="submit"
            disabled={busy}
            className={`inline-flex h-8 shrink-0 items-center font-mono text-[11px] text-[var(--accent-crimson)] disabled:opacity-50 ${focusRing}`}
          >
            Can&apos;t do this
          </button>
        </form>
      ) : null}
    </div>
  )
}
