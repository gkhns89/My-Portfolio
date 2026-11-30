import React, { useState } from "react";
import { api } from "./api";

export default function LoginForm({ onLogin }) {
  const [password, setPassword] = useState("");
  const [state, setState] = useState({ submitting: false, error: "" });

  const submit = async (event) => {
    event.preventDefault();
    setState({ submitting: true, error: "" });
    try {
      const session = await api.login(password);
      setPassword("");
      onLogin(session);
    } catch (error) {
      setState({ submitting: false, error: error.message });
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mx-auto max-w-sm space-y-4 rounded-xl border border-brand-slate/30 bg-white p-6 shadow-sm dark:bg-brand-abyss"
    >
      <h1 className="text-xl font-semibold">Giriş yap</h1>
      <div>
        <label htmlFor="admin-password" className="mb-1 block text-sm font-semibold">
          Şifre
        </label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded-md border border-brand-slate/60 bg-white px-3 py-2 text-[#1F2937] focus:outline-2 focus:outline-brand dark:bg-brand-panel dark:text-white"
        />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={state.submitting || !password}
        className="w-full rounded-md bg-brand-deep px-4 py-2 font-semibold text-white hover:bg-brand-ink disabled:opacity-40"
      >
        {state.submitting ? "Giriş yapılıyor…" : "Giriş yap"}
      </button>
    </form>
  );
}
