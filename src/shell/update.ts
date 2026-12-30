/** Moves to a new version while nobody is looking, and never in the middle of filling something in. */
export function reloadWhenIdle(reload = () => location.reload()) {
  let done = false
  const look = () => {
    if (done || !document.hidden || document.querySelector('dialog[open], form')) return
    done = true
    document.removeEventListener('visibilitychange', look)
    reload()
  }
  document.addEventListener('visibilitychange', look)
  look()
}
