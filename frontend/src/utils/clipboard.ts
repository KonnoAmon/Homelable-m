/**
 * Copy text to the clipboard.
 *
 * Uses the async Clipboard API when available in a secure context (HTTPS).
 * Over plain HTTP, `navigator.clipboard` is undefined, so falls back to a
 * hidden textarea + `document.execCommand('copy')`.
 *
 * @param anchor Optional element that triggered the copy. The fallback mounts
 *   its temporary textarea inside the nearest `[role="dialog"]` (or `body`), so
 *   it stays selectable inside a modal whose surroundings are inert.
 * @returns true if the copy succeeded, false otherwise.
 */
export async function copyToClipboard(text: string, anchor?: Element | null): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }

  // Fallback for non-secure (HTTP) contexts where navigator.clipboard is unavailable.
  // A nested Base UI dialog makes everything outside it inert, so the textarea
  // must live inside the dialog that holds the trigger.
  const container = anchor?.closest('[role="dialog"]') ?? document.body
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const textArea = document.createElement('textarea')
  textArea.value = text
  // Invisible, but focusable without scrolling the page or the dialog.
  textArea.setAttribute('readonly', '')
  textArea.style.position = 'fixed'
  textArea.style.top = '0'
  textArea.style.left = '0'
  textArea.style.width = '1px'
  textArea.style.height = '1px'
  textArea.style.padding = '0'
  textArea.style.border = 'none'
  textArea.style.opacity = '0'
  textArea.style.pointerEvents = 'none'
  container.append(textArea)
  try {
    textArea.focus({ preventScroll: true })
    textArea.select()
    textArea.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textArea.remove()
    // The textarea stole focus; hand it back so the dialog keeps its place.
    // Safari does not focus a button on click, so fall back to the anchor
    // rather than leaving the dialog without a focused control.
    const restoreFocus =
      previousFocus && previousFocus !== document.body
        ? previousFocus
        : anchor instanceof HTMLElement
          ? anchor
          : previousFocus
    if (restoreFocus?.isConnected) {
      try {
        restoreFocus.focus({ preventScroll: true })
      } catch {
        // Focusing a detached or inert node is harmless to ignore.
      }
    }
  }
}
