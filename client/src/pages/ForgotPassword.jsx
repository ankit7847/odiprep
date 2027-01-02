import { useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import AuthShell from "../components/layout/AuthShell";
import TextField from "../components/ui/TextField";
import Button from "../components/ui/Button";
import { api, errorMessage } from "../lib/api";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent)
    return (
      <AuthShell title="Check your email" subtitle="We have sent you a link to reset your password.">
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3 rounded-xl bg-success-soft px-4 py-3 text-sm text-success">
            <MailCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
            <p>
              If <strong>{email.trim()}</strong> has an OdiPrep account, a reset link is on its way. It works for 30 minutes. Check your
              spam folder too.
            </p>
          </div>
          <Link to="/login" className="text-center text-sm font-bold text-brand hover:underline">
            Back to log in
          </Link>
        </div>
      </AuthShell>
    );

  return (
    <AuthShell title="Forgot password?" subtitle="Enter your email and we will send you a reset link.">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <Button type="submit" disabled={busy || !email} className="w-full">
          {busy ? "Sending…" : "Send reset link"}
        </Button>
        <p className="text-center text-sm text-muted">
          Remembered it?{" "}
          <Link to="/login" className="font-bold text-brand hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
