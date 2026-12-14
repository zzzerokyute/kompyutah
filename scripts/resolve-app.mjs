import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = fileURLToPath(new URL("../apps/web/", import.meta.url))

async function withTypeScript(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context)
  } catch (error) {
    const code = error && error.code
    if (code === "ERR_UNSUPPORTED_DIR_IMPORT") {
      const base = specifier.endsWith("/") ? specifier.slice(0, -1) : specifier
      return nextResolve(`${base}/index.ts`, context)
    }
    if (code === "ERR_MODULE_NOT_FOUND") {
      return nextResolve(`${specifier}.ts`, context)
    }
    throw error
  }
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const target = pathToFileURL(join(root, specifier.slice(2))).href
    return withTypeScript(target, context, nextResolve)
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return withTypeScript(specifier, context, nextResolve)
  }
  return nextResolve(specifier, context)
}
