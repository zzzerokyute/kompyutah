import { Reveal } from "@/components/marketing/motion-primitives"

export function Sandbox() {
  return (
    <section id="sandbox" className="pt-6 pb-16 lg:pb-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Reveal y={24} scale={0.985}>
          <div className="os-window overflow-hidden">
            <video
              src="/demo.mp4"
              autoPlay
              loop
              muted
              playsInline
              disablePictureInPicture
              preload="auto"
              aria-label="Kompyutah cloud desktop demo"
              className="pointer-events-none block h-auto w-full select-none"
            />
          </div>
        </Reveal>
      </div>
    </section>
  )
}
