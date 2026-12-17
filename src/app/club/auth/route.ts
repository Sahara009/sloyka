import { redirect } from "next/navigation";
import { verifyLogin } from "@/lib/club/server";
import { hasDb } from "@/lib/server/db";

/** Ссылка из письма: /club/auth?t=… → вход и в кабинет (cookie ставится вместе с переходом) */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const m = hasDb ? await verifyLogin(token) : null;
  redirect(m ? "/club/account" : "/club/login?e=linkBad");
}
