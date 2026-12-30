import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const terminal = createInterface({ input: stdin, output: stdout });
const password = await terminal.question("Nhập mật khẩu Admin (tối thiểu 12 ký tự): ");
terminal.close();

if (password.length < 12) {
  console.error("Mật khẩu cần tối thiểu 12 ký tự.");
  process.exit(1);
}

const salt = randomBytes(16).toString("hex");
const hash = scryptSync(password, salt, 64).toString("hex");
console.log("\nGiá trị để dán vào Vercel Environment Variables:");
console.log(`ADMIN_PASSWORD_HASH=${salt}:${hash}`);
