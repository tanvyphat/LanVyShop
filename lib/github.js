const REPOSITORY = "tanvyphat/LanVyShop";
const BRANCH = "main";
const FILE_PATH = "data/products.json";
const API_URL = `https://api.github.com/repos/${REPOSITORY}/contents/${FILE_PATH}`;

function githubHeaders() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Thiếu biến môi trường GITHUB_TOKEN trên Vercel.");
  return {
    "Accept": "application/vnd.github+json",
    "Authorization": `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "LanVyShop-Admin"
  };
}

export async function readProductsDocument() {
  const response = await fetch(`${API_URL}?ref=${BRANCH}`, {
    headers: githubHeaders(),
    cache: "no-store"
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Không đọc được cấu hình GitHub (${response.status}): ${detail.slice(0, 240)}`);
  }

  const file = await response.json();
  const raw = Buffer.from(String(file.content || "").replace(/\s/g, ""), "base64").toString("utf8");
  const config = JSON.parse(raw);
  if (!Array.isArray(config.products)) throw new Error("File data/products.json không đúng cấu trúc.");
  return { sha: file.sha, config };
}

export async function writeProductsDocument(config, sha) {
  const response = await fetch(API_URL, {
    method: "PUT",
    headers: { ...githubHeaders(), "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Admin: update LanVy Shop product visibility",
      content: Buffer.from(`${JSON.stringify(config, null, 2)}\n`, "utf8").toString("base64"),
      sha,
      branch: BRANCH
    }),
    cache: "no-store"
  });

  const result = await response.json().catch(() => ({}));
  if (response.status === 409 || response.status === 422) {
    throw new Error("Dữ liệu vừa được thay đổi ở nơi khác. Hãy tải lại danh sách rồi thử lại.");
  }
  if (!response.ok) {
    throw new Error(result.message || `GitHub từ chối cập nhật (${response.status}).`);
  }
  return result.commit?.sha || null;
}
