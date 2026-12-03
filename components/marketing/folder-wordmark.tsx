type LetterSpec = {
  width: number
  rows: readonly string[]
}

const LETTERS: readonly LetterSpec[] = [
  {
    width: 4,
    rows: [
      "1000",
      "1000",
      "1001",
      "1010",
      "1100",
      "1010",
      "1001",
      "0000",
      "0000",
    ],
  },
  {
    width: 4,
    rows: [
      "0000",
      "0000",
      "0110",
      "1001",
      "1001",
      "1001",
      "0110",
      "0000",
      "0000",
    ],
  },
  {
    width: 5,
    rows: [
      "00000",
      "00000",
      "11010",
      "10101",
      "10101",
      "10101",
      "10101",
      "00000",
      "00000",
    ],
  },
  {
    width: 4,
    rows: [
      "0000",
      "0000",
      "1110",
      "1001",
      "1001",
      "1001",
      "1110",
      "1000",
      "1000",
    ],
  },
  {
    width: 4,
    rows: [
      "0000",
      "0000",
      "1001",
      "1001",
      "1001",
      "1001",
      "0111",
      "0001",
      "1110",
    ],
  },
  {
    width: 4,
    rows: [
      "0000",
      "0000",
      "1001",
      "1001",
      "1001",
      "1001",
      "0111",
      "0000",
      "0000",
    ],
  },
  {
    width: 3,
    rows: ["010", "010", "111", "010", "010", "010", "011", "000", "000"],
  },
  {
    width: 4,
    rows: [
      "0000",
      "0000",
      "0110",
      "0001",
      "0111",
      "1001",
      "0111",
      "0000",
      "0000",
    ],
  },
  {
    width: 4,
    rows: [
      "1000",
      "1000",
      "1110",
      "1001",
      "1001",
      "1001",
      "1001",
      "0000",
      "0000",
    ],
  },
]

const CELL_W = 19
const CELL_H = 15
const LETTER_GAP = 12

const FOLDER_COORDS: readonly { x: number; y: number }[] = (() => {
  const coords: { x: number; y: number }[] = []
  let offsetX = 0
  for (const letter of LETTERS) {
    for (let r = 0; r < letter.rows.length; r++) {
      const row = letter.rows[r]
      for (let c = 0; c < letter.width; c++) {
        if (row[c] === "1") {
          coords.push({ x: offsetX + c * CELL_W, y: r * CELL_H })
        }
      }
    }
    offsetX += letter.width * CELL_W + LETTER_GAP
  }
  return coords
})()

const TOTAL_W =
  LETTERS.reduce((sum, l) => sum + l.width * CELL_W, 0) +
  (LETTERS.length - 1) * LETTER_GAP
const TOTAL_H = 9 * CELL_H + 8

export function FolderWordmark() {
  return (
    <div className="relative mx-auto flex max-w-5xl items-center justify-center gap-4 px-2 sm:gap-8">
      <span className="sr-only">kompyutah</span>

      {/* Classic macOS trash can icon on the left */}
      <svg
        aria-hidden="true"
        viewBox="0 0 48 56"
        className="hidden h-11 w-9 shrink-0 opacity-85 sm:block"
      >
        <defs>
          <linearGradient id="trashBody" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#d4d8df" />
            <stop offset="50%" stopColor="#f3f5f8" />
            <stop offset="100%" stopColor="#b9c0ca" />
          </linearGradient>
        </defs>
        <path
          d="M10 14 H38 L35 50 C34.8 52 33 53 31 53 H17 C15 53 13.2 52 13 50 Z"
          fill="url(#trashBody)"
          stroke="#8e96a3"
          strokeWidth="1.4"
        />
        <ellipse
          cx="24"
          cy="14"
          rx="14"
          ry="4"
          fill="#e2e6ec"
          stroke="#8e96a3"
          strokeWidth="1.4"
        />
        <path
          d="M15 13 L19 7 L26 9 L31 6 L33 13 Z"
          fill="#fef08a"
          opacity="0.9"
        />
        <path d="M18 14 L22 9 L29 11 L27 14 Z" fill="#93c5fd" opacity="0.9" />
        <line
          x1="18"
          y1="22"
          x2="19"
          y2="46"
          stroke="#9aa3b0"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <line
          x1="24"
          y1="22"
          x2="24"
          y2="46"
          stroke="#9aa3b0"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <line
          x1="30"
          y1="22"
          x2="29"
          y2="46"
          stroke="#9aa3b0"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Folder-pixel wordmark */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${TOTAL_W} ${TOTAL_H}`}
        className="h-auto w-full max-w-[780px] overflow-visible"
      >
        <defs>
          <linearGradient id="macFolderTab" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7cc4fa" />
            <stop offset="100%" stopColor="#5aa7ed" />
          </linearGradient>
          <linearGradient id="macFolderFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8ed0fc" />
            <stop offset="100%" stopColor="#58a6eb" />
          </linearGradient>
          <g id="mac-folder-tile">
            <path
              d="M1 3.5 C1 2.1 2.1 1 3.5 1 H8.5 L10.2 2.8 H18.5 C19.9 2.8 21 3.9 21 5.3 V14.5 C21 15.9 19.9 17 18.5 17 H3.5 C2.1 17 1 15.9 1 14.5 Z"
              fill="url(#macFolderTab)"
            />
            <rect
              x="1"
              y="4.6"
              width="20"
              height="12.4"
              rx="2.3"
              fill="url(#macFolderFront)"
              stroke="#448fd8"
              strokeWidth="0.65"
            />
            <line
              x1="2.5"
              y1="5.6"
              x2="19.5"
              y2="5.6"
              stroke="rgba(255,255,255,0.65)"
              strokeWidth="0.7"
            />
          </g>
        </defs>

        {FOLDER_COORDS.map((pos, index) => (
          <use key={index} href="#mac-folder-tile" x={pos.x} y={pos.y} />
        ))}
      </svg>

      {/* Single floating folder icon on the right */}
      <svg
        aria-hidden="true"
        viewBox="0 0 24 20"
        className="hidden h-9 w-11 shrink-0 drop-shadow-xs sm:block"
      >
        <path
          d="M1 4 C1 2.4 2.4 1 4 1 H9.5 L11.5 3 H20 C21.6 3 23 4.4 23 6 V16 C23 17.6 21.6 19 20 19 H4 C2.4 19 1 17.6 1 16 Z"
          fill="#6ab4f5"
        />
        <rect
          x="1"
          y="5"
          width="22"
          height="14"
          rx="2.6"
          fill="#8ad0fc"
          stroke="#4692db"
          strokeWidth="0.8"
        />
        <line
          x1="2.5"
          y1="6.2"
          x2="21.5"
          y2="6.2"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="0.8"
        />
      </svg>
    </div>
  )
}
