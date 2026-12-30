import { useState, type FormEvent } from 'react'
import { WrongPasswordError } from './services.ts'
import { useAccount } from './session.ts'
import './auth.css'

function explain(error: unknown): string {
  if (error instanceof WrongPasswordError) return "That email and password don't match."
  if (error instanceof TypeError) return "Can't reach Memo. Check your connection and try again."
  return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.'
}

export function SignIn({ onDone }: { onDone?: () => void }) {
  const account = useAccount()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function attempt(run: () => Promise<void>) {
    setProblem('')
    setNote('')
    setBusy(true)
    try {
      await run()
    } catch (error) {
      setProblem(explain(error))
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void attempt(async () => {
      await account.signIn(email, password)
      onDone?.()
    })
  }
  const forgot = () => {
    if (!email.trim()) return setProblem('Enter your email first.')
    void attempt(async () => {
      await account.requestReset(email)
      setNote('Check your email for a link to choose a new password.')
    })
  }

  return (
    <form className="sign-in" onSubmit={submit}>
      <label className="field">
        <span>Email</span>
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {problem && <p role="alert" className="problem">{problem}</p>}
      {note && <p role="status">{note}</p>}
      <button className="primary" disabled={busy}>Sign in</button>
      <button type="button" className="quiet" onClick={forgot}>Forgot your password?</button>
    </form>
  )
}

export function NewPassword() {
  const account = useAccount()
  const [password, setPassword] = useState('')
  const [problem, setProblem] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    account.setPassword(password).catch((error) => setProblem(explain(error)))
  }
  return (
    <form className="sign-in" onSubmit={submit}>
      <label className="field">
        <span>New password</span>
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {problem && <p role="alert" className="problem">{problem}</p>}
      <button className="primary">Save password</button>
    </form>
  )
}

export function Welcome() {
  const { choosingPassword } = useAccount()
  return (
    <main className="welcome">
      <h1>Memo</h1>
      {choosingPassword ? <NewPassword /> : <SignIn />}
    </main>
  )
}
