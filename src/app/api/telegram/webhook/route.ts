import { NextResponse } from "next/server";
import { checklistKeyboard, checklistText, parseChecklist, tgCall } from "@/lib/integrations/telegram-checklist";

/**
 * Нажатия кнопок чек-листа заказа в Telegram. Telegram присылает секрет в заголовке —
 * чужие запросы не принимаем; нажимать могут только получатели уведомлений (TELEGRAM_CHAT_ID).
 */
type Callback = {
  id: string;
  from: { id: number };
  data?: string;
  message?: { message_id: number; chat: { id: number }; text?: string; reply_markup?: { inline_keyboard: { url?: string }[][] } };
};

export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) return NextResponse.json({ ok: false }, { status: 401 });
  const update = (await req.json().catch(() => null)) as { callback_query?: Callback } | null;
  const cb = update?.callback_query;
  if (!cb?.data?.startsWith("cl:") || !cb.message?.text) return NextResponse.json({ ok: true });

  const allowed = (process.env.TELEGRAM_CHAT_ID ?? "").split(",").map((s) => s.trim());
  if (!allowed.includes(String(cb.from.id)) && !allowed.includes(String(cb.message.chat.id))) {
    await tgCall("answerCallbackQuery", { callback_query_id: cb.id, text: "Нет доступа" });
    return NextResponse.json({ ok: true });
  }

  const { number, lines, done, meta } = parseChecklist(cb.message.text);
  const i = Number(cb.data.slice(3));
  if (!lines.length || !(i >= 0 && i < lines.length)) {
    await tgCall("answerCallbackQuery", { callback_query_id: cb.id });
    return NextResponse.json({ ok: true });
  }
  done[i] = !done[i];
  // ссылку «Открыть в админке» сохраняем как была
  const url = cb.message.reply_markup?.inline_keyboard.flat().find((b) => b.url)?.url;
  const orderId = url?.split("/admin/orders/")[1];
  await tgCall("editMessageText", {
    chat_id: cb.message.chat.id,
    message_id: cb.message.message_id,
    text: checklistText(number, lines, done, meta),
    reply_markup: checklistKeyboard(done, orderId),
  });
  await tgCall("answerCallbackQuery", { callback_query_id: cb.id, text: done[i] ? `Готово: ${i + 1}` : `Снято: ${i + 1}` });
  return NextResponse.json({ ok: true });
}
