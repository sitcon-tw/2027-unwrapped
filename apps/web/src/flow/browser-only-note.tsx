import { flowCopy } from '@unwrapped/content/copy/flow'

/** Where the code is, for anyone who wants to check the promise below. */
export const SOURCE_URL = 'https://github.com/sitcon-tw/2027-unwrapped'

/**
 * The promise under every step that handles AI data (the coding-agent string, a web chat
 * export, a web AI's memory): what is given here is read in this browser and goes nowhere
 * else. It holds for those steps: the string is decoded, the export parsed and the memory read
 * all in the page, and nothing from them is sent anywhere unless the person opts in later
 * (cards, the question wall), each with its own notice. It is not shown on the GitHub step,
 * where the sign-in and the public lookup do go through the SITCON backend.
 */
export function BrowserOnlyNote() {
  return (
    <p data-browser-only className="text-xs text-pretty text-cream-muted">
      {flowCopy.browserOnly.text}{' '}
      <a
        href={SOURCE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-6 items-center text-cream underline underline-offset-4 focus-ring hover:text-celestial"
      >
        {flowCopy.browserOnlySource.text}
      </a>
    </p>
  )
}
