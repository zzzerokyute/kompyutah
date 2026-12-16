const tails = new Map<string, Promise<void>>()

export async function withSandboxLock<T>(
  name: string,
  run: () => Promise<T>
): Promise<T> {
  const previous = tails.get(name) ?? Promise.resolve()
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const tail = previous.then(() => gate)
  tails.set(name, tail)
  await previous.catch(() => undefined)
  try {
    return await run()
  } finally {
    release()
    if (tails.get(name) === tail) tails.delete(name)
  }
}
