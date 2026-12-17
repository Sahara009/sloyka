/*
 * Отправка писем по SMTP без сторонних библиотек (клуб: файлы моделей и ссылки для входа).
 * Настройки — в .env.local:
 *   SMTP_HOST=smtp.yandex.ru  SMTP_PORT=465  SMTP_USER=club@sloyka-home.ru  SMTP_PASS=<пароль приложения>
 *   SMTP_FROM="SLOYKA CLUB <club@sloyka-home.ru>"   (по умолчанию — SMTP_USER)
 *   SMTP_BCC=club@sloyka-home.ru   — копия каждого письма с файлами (доказательство передачи)
 * Порт 465 — сразу TLS; 587 — STARTTLS; SMTP_SECURE=0 — без шифрования (только для тестов на своём компьютере).
 */
import net from "node:net";
import tls from "node:tls";
import { randomBytes } from "node:crypto";

export type Attachment = { filename: string; content: Buffer; contentType?: string };
export type Mail = { to: string; subject: string; text: string; html?: string; attachments?: Attachment[]; bcc?: string[] };
export type SmtpConfig = { host: string; port: number; user?: string; pass?: string; from: string; secure: "tls" | "starttls" | "none"; heloName?: string };

export function smtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  if (!host || !user) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE === "0" ? "none" : port === 465 ? "tls" : "starttls";
  return { host, port, user, pass: process.env.SMTP_PASS, from: process.env.SMTP_FROM || user, secure, heloName: "sloyka-home.ru" };
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64");
/** Заголовок с кириллицей: =?UTF-8?B?…?= */
const encWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const wrap76 = (s: string) => s.replace(/.{1,76}/g, "$&\r\n");
const addrOf = (s: string) => (/<([^>]+)>/.exec(s)?.[1] ?? s).trim();
/** «Имя <адрес>» с кириллицей в имени */
const encAddr = (s: string) => {
  const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(s);
  return m && m[1] ? `${encWord(m[1])} <${m[2]}>` : s;
};
const noCrlf = (s: string) => s.replace(/[\r\n]+/g, " ");

/** Собрать письмо в MIME. Возвращает текст и Message-ID */
export function buildMime(from: string, mail: Mail, domain = "sloyka-home.ru", date = new Date()): { raw: string; messageId: string } {
  const messageId = `<${Date.now().toString(36)}.${randomBytes(8).toString("hex")}@${domain}>`;
  const mixed = `mix_${randomBytes(8).toString("hex")}`;
  const alt = `alt_${randomBytes(8).toString("hex")}`;
  const head = [
    `From: ${encAddr(noCrlf(from))}`,
    `To: ${noCrlf(mail.to)}`,
    `Subject: ${encWord(noCrlf(mail.subject))}`,
    `Date: ${date.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
  ];
  const textPart = (type: string, body: string) => [`Content-Type: ${type}; charset=UTF-8`, "Content-Transfer-Encoding: base64", "", wrap76(b64(body))].join("\r\n");
  const body = mail.html
    ? [`Content-Type: multipart/alternative; boundary="${alt}"`, "", `--${alt}`, textPart("text/plain", mail.text), `--${alt}`, textPart("text/html", mail.html), `--${alt}--`, ""].join("\r\n")
    : textPart("text/plain", mail.text);
  if (!mail.attachments?.length) return { raw: [...head, body].join("\r\n") + "\r\n", messageId };
  const parts = mail.attachments.map((a) => {
    const fn = noCrlf(a.filename);
    return [
      `--${mixed}`,
      `Content-Type: ${a.contentType ?? "application/octet-stream"}; name="${encWord(fn)}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${encWord(fn)}"; filename*=UTF-8''${encodeURIComponent(fn)}`,
      "",
      wrap76(a.content.toString("base64")),
    ].join("\r\n");
  });
  const raw = [...head, `Content-Type: multipart/mixed; boundary="${mixed}"`, "", `--${mixed}`, body, ...parts, `--${mixed}--`, ""].join("\r\n");
  return { raw, messageId };
}

/** Простой SMTP-клиент: читает ответы построчно, ждёт нужный код */
class Conn {
  private buf = "";
  private waiters: ((line: string) => void)[] = [];
  private lines: string[] = [];
  sock: net.Socket;
  constructor(sock: net.Socket) {
    this.sock = sock;
    this.attach(sock);
  }
  attach(sock: net.Socket) {
    this.sock = sock;
    sock.setEncoding("utf8");
    sock.on("data", (d: string) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i).replace(/\r$/, "");
        this.buf = this.buf.slice(i + 1);
        const w = this.waiters.shift();
        if (w) w(line);
        else this.lines.push(line);
      }
    });
  }
  private line(): Promise<string> {
    const l = this.lines.shift();
    if (l !== undefined) return Promise.resolve(l);
    return new Promise((res) => this.waiters.push(res));
  }
  /** Ответ сервера (многострочный «250-…» до «250 …») */
  async reply(): Promise<{ code: number; text: string }> {
    const all: string[] = [];
    for (;;) {
      const l = await this.line();
      all.push(l);
      if (/^\d{3} /.test(l) || /^\d{3}$/.test(l)) return { code: Number(l.slice(0, 3)), text: all.join("\n") };
    }
  }
  async cmd(c: string, expect: number[], hide = false): Promise<string> {
    this.sock.write(c + "\r\n");
    const r = await this.reply();
    if (!expect.includes(r.code)) throw new Error(`SMTP ${hide ? c.split(" ")[0] : c.slice(0, 40)} → ${r.text.slice(0, 200)}`);
    return r.text;
  }
}

function connect(cfg: SmtpConfig, timeoutMs: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const onErr = (e: Error) => reject(e);
    const sock =
      cfg.secure === "tls"
        ? tls.connect({ host: cfg.host, port: cfg.port, servername: cfg.host }, () => resolve(sock))
        : net.connect({ host: cfg.host, port: cfg.port }, () => resolve(sock));
    sock.setTimeout(timeoutMs, () => sock.destroy(new Error("SMTP: нет ответа")));
    sock.once("error", onErr);
  });
}

/** Отправить письмо. Возвращает Message-ID. Ошибки — исключением с текстом ответа сервера */
export async function sendMail(mail: Mail, cfg: SmtpConfig | null = smtpConfig(), timeoutMs = 60000): Promise<string> {
  if (!cfg) throw new Error("Почта не настроена: задайте SMTP_HOST, SMTP_USER, SMTP_PASS в .env.local");
  const { raw, messageId } = buildMime(cfg.from, mail);
  const sock = await connect(cfg, timeoutMs);
  const c = new Conn(sock);
  try {
    const hello = await c.reply();
    if (hello.code !== 220) throw new Error(`SMTP: ${hello.text}`);
    let ehlo = await c.cmd(`EHLO ${cfg.heloName ?? "localhost"}`, [250]);
    if (cfg.secure === "starttls") {
      await c.cmd("STARTTLS", [220]);
      const secured = await new Promise<tls.TLSSocket>((res, rej) => {
        const t = tls.connect({ socket: sock, servername: cfg.host }, () => res(t));
        t.once("error", rej);
      });
      c.attach(secured);
      ehlo = await c.cmd(`EHLO ${cfg.heloName ?? "localhost"}`, [250]);
    }
    if (cfg.user && cfg.pass) {
      if (/AUTH[^\n]*PLAIN/i.test(ehlo)) await c.cmd(`AUTH PLAIN ${b64(`\0${cfg.user}\0${cfg.pass}`)}`, [235], true);
      else {
        await c.cmd("AUTH LOGIN", [334]);
        await c.cmd(b64(cfg.user), [334], true);
        await c.cmd(b64(cfg.pass), [235], true);
      }
    }
    await c.cmd(`MAIL FROM:<${addrOf(cfg.from)}>`, [250]);
    for (const rcpt of [mail.to, ...(mail.bcc ?? [])]) await c.cmd(`RCPT TO:<${addrOf(rcpt)}>`, [250, 251]);
    await c.cmd("DATA", [354]);
    // строки, начинающиеся с точки, удваиваем (правило SMTP)
    await c.cmd(raw.replace(/\r\n\./g, "\r\n..") + "\r\n.", [250]);
    await c.cmd("QUIT", [221]).catch(() => undefined);
    return messageId;
  } finally {
    c.sock.destroy();
  }
}
