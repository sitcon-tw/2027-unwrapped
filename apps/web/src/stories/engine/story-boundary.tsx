import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  storyId: string
  /** Called once when the story throws; the player skips past it. */
  onError: (storyId: string, error: unknown) => void
  children: ReactNode
}

interface State {
  failed: boolean
}

/**
 * Isolates one story. A render error is logged and reported so the player
 * moves on; the rest of the player keeps running and the failed story
 * renders nothing (the universe stays behind it).
 */
export class StoryBoundary extends Component<Props, State> {
  override state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    console.error(`[story-player] story "${this.props.storyId}" failed; skipping it`, error, info)
    this.props.onError(this.props.storyId, error)
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children
  }
}
