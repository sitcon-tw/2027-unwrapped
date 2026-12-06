import {
  type AgentMark as Mark,
  claudeCodeMark,
  clineMark,
  copilotMark,
  cursorMark,
  geminiMark,
  opencodeMark,
  windsurfMark,
} from '@/assets/agents/marks'

/** agents.json id -> vendored mark; agents without one get a monogram. */
const MARKS: Readonly<Record<number, Mark>> = {
  1: claudeCodeMark,
  3: geminiMark,
  4: cursorMark,
  5: copilotMark,
  7: opencodeMark,
  16: clineMark,
  23: windsurfMark,
}

/** An agent's mark (Simple Icons path) or its initial in a ring; decorative. */
export function AgentMark({
  id,
  name,
  className,
}: {
  id: number
  name: string
  className?: string
}) {
  const mark = MARKS[id]
  if (mark) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
        data-mark={mark.slug}
        className={className}
      >
        <path d={mark.path} />
      </svg>
    )
  }
  return (
    <span
      aria-hidden="true"
      data-mark="monogram"
      className={`inline-flex items-center justify-center rounded-full border-2 border-current font-black ${className ?? ''}`}
    >
      {name.slice(0, 1)}
    </span>
  )
}
