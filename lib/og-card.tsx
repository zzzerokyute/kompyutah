export const ogSize = {
  width: 1200,
  height: 630,
}

export const ogContentType = "image/png"

export function OgCard({ endpoint }: { endpoint: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundColor: "#FAF9F5",
        color: "#161B22",
        padding: "64px 72px",
        borderLeft: "14px solid #2B6CE6",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        <svg
          width="56"
          height="56"
          viewBox="0 0 32 32"
          fill="none"
          stroke="#161B22"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 10 L7 5 L12 9 H20 L25 5 L27 10 V22 C27 24.2 25.2 26 23 26 H9 C6.8 26 5 24.2 5 22 Z" />
          <path d="M11 16.5 V17.5" />
          <path d="M21 16.5 V17.5" />
          <path d="M14.5 20 Q16 21.5 17.5 20" />
        </svg>
        <div
          style={{
            display: "flex",
            fontSize: "28px",
            letterSpacing: "0.08em",
            color: "#5C6776",
          }}
        >
          kompyutah
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
        <div
          style={{
            display: "flex",
            fontSize: "64px",
            lineHeight: 1.05,
            fontWeight: 600,
            maxWidth: "980px",
          }}
        >
          a persistent cloud desktop for your ai agent
        </div>
        <div style={{ display: "flex", fontSize: "28px", color: "#5C6776" }}>
          one MCP endpoint, watched live in the browser
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          alignSelf: "flex-start",
          backgroundColor: "#FFFFFF",
          border: "1px solid rgba(22, 27, 34, 0.12)",
          borderRadius: "12px",
          padding: "16px 22px",
          fontSize: "26px",
          color: "#2442D8",
        }}
      >
        {endpoint}
      </div>
    </div>
  )
}

export function MarkIcon({ size }: { size: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#FAF9F5",
      }}
    >
      <svg width={size * 0.78} height={size * 0.78} viewBox="0 0 32 32">
        <path
          fill="#161B22"
          fillRule="evenodd"
          d="M6.2 12.2 L8.4 4.6 L13.2 9.4 H18.8 L23.6 4.6 L25.8 12.2 V21.6 C25.8 24.2 23.7 26.2 21.1 26.2 H10.9 C8.3 26.2 6.2 24.2 6.2 21.6 Z M11.2 16.2 a1.55 1.55 0 1 0 0.01 0 Z M20.8 16.2 a1.55 1.55 0 1 0 0.01 0 Z"
        />
        <path
          d="M13.6 20.4 Q16 22.3 18.4 20.4"
          fill="none"
          stroke="#FAF9F5"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
}
