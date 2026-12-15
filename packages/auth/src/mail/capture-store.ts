import { randomUUID } from "node:crypto"

import { pool } from "@kompyutah/db"

import type { MailMessage } from "./types"

export type CapturedMail = MailMessage & { at: string }

export async function saveCapturedMail(message: MailMessage): Promise<void> {
  await pool.query(
    `INSERT INTO mail_capture (id, recipient, subject, body)
     VALUES ($1, $2, $3, $4)`,
    [
      randomUUID(),
      message.to.trim().toLowerCase(),
      message.subject,
      message.text,
    ]
  )
}

export async function listCapturedMail(
  recipient: string
): Promise<CapturedMail[]> {
  const result = await pool.query<{
    recipient: string
    subject: string
    body: string
    created_at: Date
  }>(
    `SELECT recipient, subject, body, created_at
     FROM mail_capture
     WHERE recipient = $1
     ORDER BY created_at ASC
     LIMIT 20`,
    [recipient.trim().toLowerCase()]
  )
  return result.rows.map((row) => ({
    to: row.recipient,
    subject: row.subject,
    text: row.body,
    at: row.created_at.toISOString(),
  }))
}
