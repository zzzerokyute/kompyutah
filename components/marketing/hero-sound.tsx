"use client"

import { Music, Volume2 } from "lucide-react"
import { createContext, useContext, useState } from "react"

type HeroSound = {
  muted: boolean
  toggle: () => void
  setMuted: (muted: boolean) => void
}

const HeroSoundContext = createContext<HeroSound>({
  muted: true,
  toggle: () => {},
  setMuted: () => {},
})

export function HeroSoundProvider({ children }: { children: React.ReactNode }) {
  const [muted, setMuted] = useState(true)

  return (
    <HeroSoundContext.Provider
      value={{
        muted,
        setMuted,
        toggle: () => setMuted((value) => !value),
      }}
    >
      {children}
    </HeroSoundContext.Provider>
  )
}

export function useHeroSound() {
  return useContext(HeroSoundContext)
}

export function HeroSoundButton() {
  const { muted, toggle } = useHeroSound()
  const label = muted ? "Unmute video" : "Mute video"

  return (
    <button
      type="button"
      className="flex size-6 items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
      aria-pressed={!muted}
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      {muted ? (
        <Music className="size-3.5" aria-hidden />
      ) : (
        <Volume2 className="size-3.5" aria-hidden />
      )}
    </button>
  )
}
