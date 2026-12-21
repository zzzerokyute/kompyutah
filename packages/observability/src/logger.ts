import { accessSync, constants, mkdirSync } from "node:fs"

import winston from "winston"
import DailyRotateFile from "winston-daily-rotate-file"

import { resolveAppEnv, resolveLogLevel } from "./env"
import { redactRecord, redactString } from "./redact"

export type Logger = winston.Logger

export type CreateLoggerOptions = {
  service: string
  env?: string
  logDir?: string | null
  logLevel?: string
}

const FALLBACK_WARNED = new Set<string>()

function emitFallbackWarning(service: string, reason: string): void {
  const key = `${service}:${reason}`
  if (FALLBACK_WARNED.has(key)) return
  FALLBACK_WARNED.add(key)
  process.stdout.write(
    `${JSON.stringify({
      timestamp: new Date().toISOString(),
      level: "warn",
      service,
      env: resolveAppEnv(),
      message: "LOG_DIR unavailable; logging to stdout only",
      reason,
    })}\n`
  )
}

function prepareLogDir(logDir: string, service: string): string | null {
  try {
    mkdirSync(logDir, { recursive: true })
    accessSync(logDir, constants.W_OK)
    return logDir
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "UNWRITABLE"
    emitFallbackWarning(service, code)
    return null
  }
}

function jsonFormat(service: string, envName: string) {
  return winston.format.printf((info) => {
    const {
      timestamp,
      level,
      message,
      service: _service,
      env: _env,
      ...rest
    } = info
    const payload = redactRecord({
      timestamp:
        typeof timestamp === "string" ? timestamp : new Date().toISOString(),
      level,
      service,
      env: envName,
      message:
        typeof message === "string" ? redactString(message) : String(message),
      ...rest,
    })
    return JSON.stringify(payload)
  })
}

function rotateTransport(
  logDir: string,
  filename: string,
  level: string,
  format: winston.Logform.Format
): DailyRotateFile {
  const transport = new DailyRotateFile({
    dirname: logDir,
    filename,
    datePattern: "YYYY-MM-DD",
    zippedArchive: true,
    maxSize: "20m",
    maxFiles: process.env.LOG_RETENTION_DAYS || "14d",
    level,
    format,
  })
  transport.on("error", () => {
    // File rotation must never crash the process.
  })
  return transport
}

export function createLogger(options: CreateLoggerOptions): Logger {
  const service = options.service
  const envName = resolveAppEnv(options.env)
  const level = options.logLevel ?? resolveLogLevel()
  const format = winston.format.combine(
    winston.format.timestamp(),
    jsonFormat(service, envName)
  )

  const transports: winston.transport[] = [
    new winston.transports.Console({
      level,
      stderrLevels: [],
      consoleWarnLevels: [],
      format,
    }),
  ]

  const requestedDir =
    options.logDir === undefined ? process.env.LOG_DIR?.trim() : options.logDir
  if (!requestedDir) {
    emitFallbackWarning(service, "UNSET")
  } else {
    const logDir = prepareLogDir(requestedDir, service)
    if (logDir) {
      try {
        transports.push(
          rotateTransport(logDir, "app-%DATE%.log", level, format),
          rotateTransport(logDir, "error-%DATE%.log", "error", format)
        )
      } catch (error) {
        const code =
          error && typeof error === "object" && "code" in error
            ? String(error.code)
            : "ROTATE_FAILED"
        emitFallbackWarning(service, code)
      }
    }
  }

  const logger = winston.createLogger({
    level,
    defaultMeta: { service, env: envName },
    transports,
    exitOnError: false,
  })
  logger.on("error", () => {
    // Transport failures stay inside the logger.
  })
  return logger
}

export function resetLoggerFallbackWarnings(): void {
  FALLBACK_WARNED.clear()
}
