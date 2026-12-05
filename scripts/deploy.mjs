/*
 * Выкатить сайт одной командой:  npm run deploy -- "что поменяла"
 * 1) проверочная сборка у себя  2) коммит и пуш  3) на сервере — scripts/server-update.sh
 * Адрес сервера берётся из файла .deploy-host в корне проекта (одна строка, например root@123.45.67.89).
 * Файл в .gitignore — в публичный репозиторий адрес не попадёт.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const run = (cmd, opts = {}) => {
  console.log(`\n> ${cmd}`);
  const r = spawnSync(cmd, { stdio: "inherit", shell: true, ...opts });
  return r.status === 0;
};
const out = (cmd) => spawnSync(cmd, { shell: true, encoding: "utf8" }).stdout.trim();
const stop = (msg) => {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
};

let host = existsSync(".deploy-host") ? readFileSync(".deploy-host", "utf8").trim() : "";
if (!host) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  host = (await rl.question("Адрес сервера (например root@123.45.67.89): ")).trim();
  rl.close();
  if (!host) stop("Не указан сервер");
  writeFileSync(".deploy-host", host + "\n");
  console.log("Запомнила в .deploy-host — в следующий раз спрашивать не буду.");
}

const message = process.argv.slice(2).join(" ").trim() || `Обновление ${new Date().toLocaleString("ru-RU")}`;

if (!run("npm run build")) stop("Сборка упала — на сервер ничего не ушло. Пришли текст ошибки выше.");

run("git add -A");
if (out("git status --porcelain")) {
  if (!run(`git commit -m ${JSON.stringify(message)}`)) stop("Коммит не получился");
} else console.log("\nНовых изменений нет — просто обновлю сервер.");
if (!run("git push")) stop("git push не прошёл");

if (!run(`ssh ${host} "bash /var/www/sloyka/scripts/server-update.sh"`)) stop("На сервере что-то пошло не так — смотри вывод выше");
console.log("\n✔ Готово, сайт обновлён");
