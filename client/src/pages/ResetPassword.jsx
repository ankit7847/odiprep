import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell from "../components/layout/AuthShell";
import TextField from "../components/ui/TextField";
import Button from "../components/ui/Button";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const { saveSession } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const mismatch = form.confirm && form.password !== form.confirm;

  const onSubmit = async (e) => {
    e.preventDefault();
    if (mismatch) return;
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/auth/reset-password", { token, password: form.password });
      saveSession(res.data.data);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!token)
    return (
      <AuthShell title="Link not valid" subtitle="This reset link is missing or broken.">
        <Link to="/forgot-password" className="text-center text-sm font-bold text-brand hover:underline">
          Get a new reset link
        </Link>
      </AuthShell>
    );

  return (
    <AuthShell title="Set a new password" subtitle="Choose a password you have not used here before.">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-sm font-medium text-danger">
            {error}{" "}
            {/expired|invalid/i.test(error) && (
              <Link to="/forgot-password" className="font-bold underline">
                Get a new link
              </Link>
            )}
          </p>
        )}
        <TextField label="New password" name="password" type="password" autoComplete="new-password" required value={form.password} onChange={onChange} hint="At least 8 characters" />
        <TextField
          label="Confirm password"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          value={form.confirm}
          onChange={onChange}
          error={mismatch ? "Passwords do not match" : undefined}
        />
        <Button type="submit" disabled={busy || form.password.length < 8 || !form.confirm || mismatch} className="w-full">
          {busy ? "Saving…" : "Save and log in"}
        </Button>
      </form>
    </AuthShell>
  );
}
