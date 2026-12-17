/*
 * Что сделать по уведомлению Lava — чистая функция (её проверяют тесты), применяет её api/club/lava.
 *  • payment.success (первая оплата): подписка — включить «Личную» на 31 день; доп. модель — +1 слот в текущем месяце.
 *  • subscription.recurring.payment.success: продлить на 31 день (договор — parentContractId).
 *  • payment.failed: пометить платёж неудачным. Отмена подписки: ничего — доступ до конца оплаченного месяца.
 *  • Повтор того же уведомления ничего не меняет.
 */
import { PERIOD_DAYS, periodKey } from "./rules";

type Payment = { id: string; kind: string; status: string; memberId: string };
type MemberLike = { id: string; tier: string | null; paidUntil: Date | null; extraSlots: number; extraPeriod: string | null; contractId: string | null };

export type Plan =
  | { action: "ignore"; why: string }
  | {
      action: "apply";
      payment?: { id: string; status: "paid" | "failed" };
      newPayment?: { memberId: string; kind: string; providerId: string; amount?: number; currency: string };
      member?: { id: string; data: Partial<Pick<MemberLike, "tier" | "paidUntil" | "extraSlots" | "extraPeriod" | "contractId">> };
    };

const extend = (m: MemberLike, now: Date) => {
  const from = m.paidUntil && m.paidUntil > now ? m.paidUntil : now;
  return new Date(from.getTime() + PERIOD_DAYS * 864e5);
};

export function planLavaEvent(
  ev: { eventType?: string; contractId?: string; parentContractId?: string | null; amount?: number; currency?: string },
  found: { payment: Payment | null; member: MemberLike | null; recurringSeen: boolean },
  now = new Date(),
): Plan {
  const type = ev.eventType ?? "";
  if (type === "payment.success") {
    const { payment, member } = found;
    if (!payment || !member) return { action: "ignore", why: "платёж не найден" };
    if (payment.status === "paid") return { action: "ignore", why: "уже учтён" };
    if (payment.kind === "subscription") {
      return {
        action: "apply",
        payment: { id: payment.id, status: "paid" },
        member: { id: member.id, data: { tier: "personal", paidUntil: extend(member, now), contractId: ev.contractId ?? member.contractId } },
      };
    }
    if (payment.kind === "extra") {
      const period = periodKey(member, now);
      if (!period) return { action: "apply", payment: { id: payment.id, status: "paid" } }; // подписки нет — слот некуда, разберёмся вручную
      const slots = member.extraPeriod === period ? member.extraSlots + 1 : 1;
      return { action: "apply", payment: { id: payment.id, status: "paid" }, member: { id: member.id, data: { extraSlots: slots, extraPeriod: period } } };
    }
    return { action: "ignore", why: "неизвестный вид платежа" };
  }
  if (type === "subscription.recurring.payment.success") {
    const { member } = found;
    if (!member) return { action: "ignore", why: "подписка не найдена" };
    if (found.recurringSeen) return { action: "ignore", why: "уже учтён" };
    return {
      action: "apply",
      newPayment: { memberId: member.id, kind: "subscription", providerId: ev.contractId ?? `renew-${now.getTime()}`, amount: ev.amount, currency: ev.currency ?? "RUB" },
      member: { id: member.id, data: { tier: member.tier ?? "personal", paidUntil: extend(member, now) } },
    };
  }
  if (type === "payment.failed") {
    if (!found.payment || found.payment.status === "paid") return { action: "ignore", why: "нечего менять" };
    return { action: "apply", payment: { id: found.payment.id, status: "failed" } };
  }
  return { action: "ignore", why: `событие ${type || "?"} — без изменений` };
}
