import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { FLASH_COOKIE, adminTelegramChats, currentDevice, getSecurity, sessionIdFromCookie } from "@/lib/server/auth";
import { otpauthUrl } from "@/lib/server/totp";
import { qrSvg } from "@/lib/server/qr";
import { db, hasDb } from "@/lib/server/db";
import {
  backupRegenerate,
  deviceRevoke,
  deviceUntrust,
  logoutOthers,
  telegramToggle,
  totpConfirm,
  totpDisable,
  totpStart,
} from "../../security-actions";
import { dateFmt } from "../../labels";

type Props = { searchParams: Promise<{ msg?: string }> };

export default async function SecurityPage({ searchParams }: Props) {
  if (!hasDb) notFound();
  const { msg } = await searchParams;
  const sec = await getSecurity();
  const me = await currentDevice();
  const sid = await sessionIdFromCookie();
  const codes = (await cookies()).get(FLASH_COOKIE)?.value?.split(" ").filter(Boolean) ?? [];
  const devices = await db().adminDevice.findMany({
    where: { revoked: false },
    orderBy: { lastSeenAt: "desc" },
    include: { sessions: { where: { revoked: false, expiresAt: { gt: new Date() } }, select: { id: true } } },
  });
  const tgReady = Boolean(process.env.TELEGRAM_BOT_TOKEN && adminTelegramChats().length);
  const anyFactor = Boolean(sec?.totpEnabled || (sec?.telegramEnabled && tgReady));
  const setupSecret = sec?.totpSecret && !sec.totpEnabled ? sec.totpSecret : null;
  const off = process.env.ADMIN_2FA_OFF === "1";

  return (
    <>
      <h1>Безопасность</h1>
      {msg && <p className={msg.startsWith("Ошибка") ? "error" : "admin-ok"}>{msg}</p>}
      {off && <p className="admin-note">Сейчас в настройках сервера стоит ADMIN_2FA_OFF=1 — код при входе не спрашивается. Уберите эту строку из .env.local и перезапустите сайт.</p>}
      {!anyFactor && !off && (
        <p className="admin-note">Сейчас в админку можно войти только по паролю. Включите хотя бы один способ подтверждения ниже.</p>
      )}

      {codes.length > 0 && (
        <section className="admin-box admin-codes">
          <h2>Запасные коды — сохраните их сейчас</h2>
          <p className="muted small">
            Если телефон потеряется, войти можно одним из этих кодов (каждый — один раз). Сохраните их в заметках или распечатайте:
            после обновления страницы они больше не покажутся.
          </p>
          <ul>
            {codes.map((c) => (
              <li key={c}>
                <code>{c}</code>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="admin-grid">
        <section className="admin-box">
          <h2>Google Authenticator / Яндекс Ключ</h2>
          {sec?.totpEnabled ? (
            <>
              <p>
                <span className="pill pill--paid">включён</span> При входе после пароля нужен 6-значный код из приложения.
              </p>
              <details className="admin-refund">
                <summary>Отключить</summary>
                <form action={totpDisable} className="admin-form">
                  <label className="check">
                    <input type="checkbox" name="confirm" required />
                    <span>Отключить вход по коду из приложения</span>
                  </label>
                  <button className="btn btn--sm">Отключить</button>
                </form>
              </details>
            </>
          ) : setupSecret ? (
            <>
              <p className="small">
                1. Установите на телефон Google Authenticator или Яндекс Ключ.
                <br />
                2. В приложении нажмите «+» → «Сканировать QR-код» и наведите камеру на код ниже. Если вы на телефоне — нажмите
                «Открыть в приложении» или введите ключ вручную.
                <br />
                3. Введите 6 цифр, которые покажет приложение.
              </p>
              <div className="admin-qr" dangerouslySetInnerHTML={{ __html: qrSvg(otpauthUrl(setupSecret)) }} />
              <p className="small">
                Ключ для ручного ввода: <code>{setupSecret.replace(/(.{4})/g, "$1 ").trim()}</code>
                <br />
                <a href={otpauthUrl(setupSecret)}>Открыть в приложении</a>
              </p>
              <form action={totpConfirm} className="admin-inline">
                <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" required style={{ width: 120 }} />
                <button className="btn btn--sm">Подтвердить</button>
              </form>
            </>
          ) : (
            <>
              <p className="muted small">Код в приложении на телефоне меняется каждые 30 секунд. Работает без интернета и без SMS, бесплатно.</p>
              <form action={totpStart}>
                <button className="btn btn--sm">Подключить</button>
              </form>
            </>
          )}

          <h2>Код в Telegram</h2>
          {!tgReady ? (
            <p className="muted small">
              Telegram-бот ещё не подключён. Когда появятся TELEGRAM_BOT_TOKEN и id чата в настройках сервера — здесь можно будет
              включить код для входа в Telegram.
            </p>
          ) : sec?.telegramEnabled ? (
            <form action={telegramToggle}>
              <p>
                <span className="pill pill--paid">включён</span> На странице входа можно нажать «Прислать код» — он придёт боту.
              </p>
              <input type="hidden" name="on" value="0" />
              <button className="btn btn--sm btn--ghost">Выключить</button>
            </form>
          ) : (
            <form action={telegramToggle}>
              <p className="muted small">После пароля сайт пришлёт 6 цифр в Telegram (тот же бот, что присылает заказы).</p>
              <input type="hidden" name="on" value="1" />
              <button className="btn btn--sm">Включить</button>
            </form>
          )}

          <h2>Запасные коды</h2>
          <p className="muted small">
            Осталось: {sec?.backupCodes.length ?? 0}. Нужны, если нет телефона под рукой. Новые коды заменяют старые.
          </p>
          <form action={backupRegenerate}>
            <button className="btn btn--sm btn--ghost">Создать новые коды</button>
          </form>
        </section>

        <section className="admin-box">
          <h2>Устройства</h2>
          <p className="muted small">Откуда входили в админку. Чужое или потерянное устройство отключите — оно сразу выйдет.</p>
          <ul className="admin-devices">
            {devices.map((d) => {
              const trusted = d.trustedUntil && d.trustedUntil > new Date();
              return (
                <li key={d.id}>
                  <div>
                    <b>{d.name}</b>
                    {me?.id === d.id && <span className="pill">это устройство</span>}
                    <div className="muted small">
                      Последний вход: {dateFmt.format(d.lastSeenAt)}
                      {d.lastIp ? ` · IP ${d.lastIp}` : ""}
                      <br />
                      {trusted ? `Доверенное до ${dateFmt.format(d.trustedUntil!)} — код не спрашивается` : "Код спрашивается при входе"}
                      {d.sessions.length === 0 ? " · сейчас не в админке" : ""}
                    </div>
                  </div>
                  <div className="admin-inline">
                    {trusted && (
                      <form action={deviceUntrust}>
                        <input type="hidden" name="id" value={d.id} />
                        <button className="btn btn--sm btn--ghost">Не доверять</button>
                      </form>
                    )}
                    <form action={deviceRevoke}>
                      <input type="hidden" name="id" value={d.id} />
                      <button className="btn btn--sm">Отключить</button>
                    </form>
                  </div>
                </li>
              );
            })}
            {devices.length === 0 && <li className="muted">Пока никого — устройства появятся после следующего входа.</li>}
          </ul>
          {sid && (
            <form action={logoutOthers}>
              <button className="btn btn--sm btn--ghost">Выйти на всех других устройствах</button>
            </form>
          )}
          <p className="muted small">
            Если телефон и запасные коды потеряны: на сервере добавьте в /var/www/sloyka/.env.local строку ADMIN_2FA_OFF=1 и
            выполните systemctl restart sloyka — вход станет только по паролю. Потом подключите заново и удалите строку.
          </p>
        </section>
      </div>
    </>
  );
}
