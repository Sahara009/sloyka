import { db, hasDb } from "@/lib/server/db";
import { lavaWebhookAuthorized, type LavaEvent } from "@/lib/club/lava";
import { planLavaEvent } from "@/lib/club/billing";
import { normEmail } from "@/lib/club/rules";

/**
 * Уведомления Lava.top об оплатах клуба. Отвечаем 200 на всё, что приняли (иначе Lava повторяет до 19 раз),
 * 401 — чужим. Что менять — решает planLavaEvent (src/lib/club/billing.ts).
 */
export async function POST(req: Request) {
  if (!lavaWebhookAuthorized(req)) return new Response("unauthorized", { status: 401 });
  if (!hasDb) return new Response("no db", { status: 503 });
  const ev = (await req.json().catch(() => null)) as LavaEvent | null;
  if (!ev || typeof ev !== "object") return new Response("bad json", { status: 400 });

  const contractId = typeof ev.contractId === "string" ? ev.contractId : undefined;
  const parent = typeof ev.parentContractId === "string" ? ev.parentContractId : undefined;
  const email = typeof ev.buyer?.email === "string" ? normEmail(ev.buyer.email) : undefined;

  let payment = contractId ? await db().clubPayment.findUnique({ where: { providerId: contractId } }) : null;
  let member = payment ? await db().clubMember.findUnique({ where: { id: payment.memberId } }) : null;
  if (!member && parent) member = await db().clubMember.findFirst({ where: { contractId: parent } });
  if (!member && parent) {
    const first = await db().clubPayment.findUnique({ where: { providerId: parent } });
    if (first) member = await db().clubMember.findUnique({ where: { id: first.memberId } });
  }
  // запасной путь: последний неоплаченный платёж этой почты
  if (!payment && !parent && email && ev.eventType === "payment.success") {
    const m = await db().clubMember.findUnique({ where: { email } });
    if (m) {
      payment = await db().clubPayment.findFirst({ where: { memberId: m.id, status: "new" }, orderBy: { createdAt: "desc" } });
      member = m;
    }
  }
  const recurringSeen = !!(ev.eventType === "subscription.recurring.payment.success" && contractId && (await db().clubPayment.findUnique({ where: { providerId: contractId } })));

  const plan = planLavaEvent(ev, { payment, member, recurringSeen });
  if (plan.action === "ignore") {
    console.log("[club/lava]", ev.eventType, contractId, "—", plan.why);
    return Response.json({ ok: true, ignored: plan.why });
  }
  const now = new Date();
  await db().$transaction([
    ...(plan.payment ? [db().clubPayment.update({ where: { id: plan.payment.id }, data: { status: plan.payment.status, ...(plan.payment.status === "paid" ? { paidAt: now, amount: ev.amount ?? undefined } : {}) } })] : []),
    ...(plan.newPayment ? [db().clubPayment.create({ data: { ...plan.newPayment, status: "paid", paidAt: now } })] : []),
    ...(plan.member ? [db().clubMember.update({ where: { id: plan.member.id }, data: plan.member.data })] : []),
  ]);
  console.log("[club/lava]", ev.eventType, contractId, "— применено");
  return Response.json({ ok: true });
}
