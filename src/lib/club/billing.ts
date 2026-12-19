/*
 * Что сделать по уведомлению Lava — чистая функция (её проверяют тесты), применяет её api/club/lava.
 *  • payment.success (первая оплата): подписка — включить «Личную» на календарный месяц (оферта п. 3.3); доп. модель — +1 слот в текущем месяце.
 *  • subscription.recurring.payment.success: продлить на календарный месяц от исходного числа (договор — parentContractId).
 *  • payment.failed: пометить платёж неудачным. Отмена подписки: ничего — доступ до конца оплаченного месяца.
 *  • Возврат (событие со словом refund): пометить платёж возвращённым — он не попадёт в отчёт о продажах.
 *    Доступ при возврате не забираем автоматически: решает заказчик в админке («Выключить»).
 *  • Повтор того же уведомления ничего не меняет.
 */
import { addMonth, mskDay, periodKey } from "./rules";

type Payment = { id: string; kind: string; status: string; memberId: string };
type MemberLike = {
  id: string;
  tier: string | null;
  paidUntil: Date | null;
  extraSlots: number;
  extraPeriod: string | null;
  contractId: string | null;
  anchorDay?: number | null;
  subscribedSince?: Date | null;
};
type MemberData = Partial<Pick<MemberLike, "tier" | "paidUntil" | "extraSlots" | "extraPeriod" | "contractId" | "anchorDay" | "subscribedSince">>;

export type Plan =
  | { action: "ignore"; why: string }
  | {
      action: "apply";
      payment?: { id: string; status: "paid" | "failed" | "refunded" };
      newPayment?: { memberId: string; kind: string; providerId: string; amount?: number; currency: string };
      member?: { id: string; data: MemberData };
    };

/**
 * Продлить на календарный месяц (оферта п. 3.3, 3.4): подписка идёт — от её конца, с исходным числом;
 * был перерыв — новый срок от оплаты, новое число и новое начало непрерывной подписки (п. 8.1).
 */
const extend = (m: MemberLike, now: Date): MemberData => {
  if (m.paidUntil && m.paidUntil > now) return { paidUntil: addMonth(m.paidUntil, m.anchorDay ?? mskDay(m.paidUntil)) };
  const day = mskDay(now);
  return { paidUntil: addMonth(now, day), anchorDay: day, subscribedSince: now };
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
        member: { id: member.id, data: { tier: "personal", ...extend(member, now), contractId: ev.contractId ?? member.contractId } },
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
      member: { id: member.id, data: { tier: member.tier ?? "personal", ...extend(member, now) } },
    };
  }
  if (type === "payment.failed") {
    if (!found.payment || found.payment.status === "paid") return { action: "ignore", why: "нечего менять" };
    return { action: "apply", payment: { id: found.payment.id, status: "failed" } };
  }
  if (/refund/i.test(type)) {
    if (!found.payment || found.payment.status !== "paid") return { action: "ignore", why: "нечего возвращать" };
    return { action: "apply", payment: { id: found.payment.id, status: "refunded" } };
  }
  return { action: "ignore", why: `событие ${type || "?"} — без изменений` };
}
