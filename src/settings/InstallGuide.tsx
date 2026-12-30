/** An iPhone gives reminders only to an app on the Home Screen. */
export function InstallGuide() {
  const steps = [
    'Tap the Share button in Safari.',
    'Choose Add to Home Screen, then Add.',
    'Open Memo from your Home Screen, sign in, and come back to this page.',
  ]
  return (
    <>
      <p className="hint">To get reminders on this device, add Memo to your Home Screen first.</p>
      <ol className="steps">
        {steps.map((text, i) => <li key={text} aria-label={`Step ${i + 1}`}>{text}</li>)}
      </ol>
    </>
  )
}
