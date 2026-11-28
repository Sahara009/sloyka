"use client";

import { useState, type FormEvent } from "react";

type Method = "totp" | "telegram" | "backup";
const methodLabels: Record<Method, string> = { totp: "Authenticator", telegram: "Telegram", backup: "Запасной код" };
const methodHints: Record<Method, string> = {
  totp: "6 цифр из Google Authenticator или Яндекс Ключа",
  telegram: "Нажмите «Прислать код» — 6 цифр придут в Telegram",
  backup: "Один из запасных кодов вида abcd-1234 (каждый — один раз)",
};

export default function AdminLogin() {
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [methods, setMethods] = useState<Method[] | null>(null);
  const [method, setMethod] = useState<Method>("totp");

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  };

  const onPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { ok, data } = await post("/api/admin/login", { password: new FormData(e.currentTarget).get("password") });
    setBusy(false);
    if (ok && data.step === "code") {
      setMethods(data.methods);
      setMethod(data.methods[0]);
    } else if (ok) window.location.href = "/admin";
    else setError(data.error ?? "Не получилось войти");
  };

  const sendTelegram = async () => {
    setError("");
    setInfo("");
    const { ok, data } = await post("/api/admin/login/verify", { action: "send-telegram" });
    if (ok) setInfo("Код отправлен в Telegram");
    else {
      setError(data.error ?? "Не получилось отправить");
      if (data.restart) setMethods(null);
    }
  };

  const onCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const { ok, data } = await post("/api/admin/login/verify", { method, code: f.get("code"), trust: f.get("trust") === "on" });
    if (ok) window.location.href = "/admin";
    else {
      setBusy(false);
      setError(data.error ?? "Код не подошёл");
      if (data.restart) setMethods(null);
    }
  };

  return (
    <div className="admin-login bg-gingham">
      {!methods ? (
        <form className="admin-login__card" onSubmit={onPassword}>
          <img src="/logo.svg" alt="Sloyka" width={160} height={60} />
          <h1>Админ-панель</h1>
          <label className="field">
            <span>Пароль</span>
            <input name="password" type="password" required autoFocus autoComplete="current-password" />
          </label>
          {error && <p className="admin-error">{error}</p>}
          <button className="btn btn--block" disabled={busy}>
            {busy ? "Входим…" : "Войти"}
          </button>
        </form>
      ) : (
        <form className="admin-login__card" onSubmit={onCode} key={method}>
          <img src="/logo.svg" alt="Sloyka" width={160} height={60} />
          <h1>Код подтверждения</h1>
          {methods.length > 1 && (
            <div className="admin-login__methods" role="tablist">
              {methods.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={m === method}
                  className={`chip${m === method ? " is-active" : ""}`}
                  onClick={() => {
                    setMethod(m);
                    setError("");
                    setInfo("");
                  }}
                >
                  {methodLabels[m]}
                </button>
              ))}
            </div>
          )}
          <p className="muted small">{methodHints[method]}</p>
          {method === "telegram" && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={sendTelegram}>
              Прислать код
            </button>
          )}
          <label className="field">
            <span>Код</span>
            <input
              name="code"
              required
              autoFocus={method !== "telegram"}
              autoComplete="one-time-code"
              inputMode={method === "backup" ? "text" : "numeric"}
              maxLength={method === "backup" ? 12 : 6}
            />
          </label>
          <label className="check">
            <input type="checkbox" name="trust" />
            <span>Доверять этому устройству 30 дней (не спрашивать код)</span>
          </label>
          {info && <p className="admin-ok">{info}</p>}
          {error && <p className="admin-error">{error}</p>}
          <button className="btn btn--block" disabled={busy}>
            {busy ? "Проверяем…" : "Подтвердить"}
          </button>
          <button type="button" className="link-btn" onClick={() => setMethods(null)}>
            ← Назад к паролю
          </button>
        </form>
      )}
    </div>
  );
}
