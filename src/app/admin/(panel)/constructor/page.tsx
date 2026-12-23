import Link from "next/link";
import { LogoLab } from "@/components/admin/LogoLab";

/** Конструктор логотипов — прототип (22.12): табличка Леона, картинка → 3D-файл. Потом то же ядро уйдёт в клуб и в магазин. */
export default function AdminConstructor() {
  return (
    <>
      <p>
        <Link href="/admin/club">← Клуб</Link>
      </p>
      <h1>Конструктор логотипов — прототип</h1>
      <p className="muted small">
        Табличка Леона ⌀115 × 2,5 мм. Загрузите логотип (PNG, JPG или SVG), разместите его и скачайте файл для печати. 3MF открывается в Bambu Studio одной моделью из двух
        частей — табличке и логотипу можно назначить разные филаменты.
      </p>
      <LogoLab />
    </>
  );
}
