import { execFileSync } from "node:child_process";

const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
const current = process.env.VERCEL_GIT_COMMIT_SHA;

if (!previous || !current) {
  console.log("Không có đủ SHA để so sánh; tiếp tục build.");
  process.exit(1);
}

try {
  const output = execFileSync("git", ["diff", "--name-only", `${previous}...${current}`], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"]
  });
  const changedFiles = output.split("\n").map(path => path.trim()).filter(Boolean);
  const onlyProductConfigChanged = changedFiles.length > 0 &&
    changedFiles.every(path => path === "data/products.json");

  if (onlyProductConfigChanged) {
    console.log("Chỉ thay đổi dữ liệu ON/OFF; bỏ qua build để cập nhật trạng thái gần như tức thì.");
    process.exit(0);
  }

  console.log("Có thay đổi mã nguồn; tiếp tục build.");
  process.exit(1);
} catch {
  console.log("Không thể so sánh commit; tiếp tục build an toàn.");
  process.exit(1);
}
