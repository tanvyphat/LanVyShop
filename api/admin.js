import {
  createSessionToken,
  expiredSessionCookie,
  readSession,
  sessionCookie,
  verifyAdminCredentials
} from "../lib/auth.js";
import { readProductsDocument, writeProductsDocument } from "../lib/github.js";

const loginAttempts = new Map();
const RESERVED_PATHS = new Set(["api", "css", "logo", "login.html", "index.html"]);

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(JSON.stringify(data));
}

function bodyOf(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (!origin || !host) return false;
  try { return new URL(origin).host === String(host).split(",")[0].trim(); }
  catch { return false; }
}

function sessionOf(req) {
  return readSession(req.headers.cookie || "");
}

function rateLimit(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .split(",")[0].trim();
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now - record.startedAt > 15 * 60 * 1000) {
    loginAttempts.set(ip, { startedAt: now, count: 0 });
    return { allowed: true };
  }
  if (record.count >= 8) {
    return { allowed: false, retryAfter: Math.ceil((15 * 60 * 1000 - (now - record.startedAt)) / 1000) };
  }
  return { allowed: true, ip };
}

function recordFailedLogin(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
    .split(",")[0].trim();
  const now = Date.now();
  let record = loginAttempts.get(ip);
  if (!record || now - record.startedAt > 15 * 60 * 1000) record = { startedAt: now, count: 0 };
  record.count += 1;
  loginAttempts.set(ip, record);
}

function validImage(value) {
  if (value === "") return true;
  if (typeof value !== "string" || value.length > 500) return false;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("..")) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

function validateProducts(input) {
  if (!Array.isArray(input) || input.length > 100) throw new Error("Danh sách sản phẩm không hợp lệ.");
  const ids = new Set();
  const urls = new Set();

  const products = input.map((item, index) => {
    const id = String(item?.id || "").trim();
    const name = String(item?.name || "").trim();
    const description = String(item?.description || "").trim();
    const image = String(item?.image || "").trim();
    const url = String(item?.url || "").trim().replace(/\/$/, "");
    const active = item?.active;

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error(`Mã định danh ở dòng ${index + 1} không hợp lệ.`);
    if (!name || name.length > 100) throw new Error(`Tên trang ở dòng ${index + 1} phải có từ 1–100 ký tự.`);
    if (description.length > 240) throw new Error(`Mô tả ở dòng ${index + 1} tối đa 240 ký tự.`);
    if (typeof active !== "boolean") throw new Error("Trạng thái ON/OFF không hợp lệ.");
    if (!validImage(image)) throw new Error(`Đường dẫn ảnh ở dòng ${index + 1} không hợp lệ.`);

    if (url) {
      const match = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(url);
      if (!match || RESERVED_PATHS.has(match[1])) throw new Error(`Đường dẫn ở dòng ${index + 1} phải có dạng /ten-trang.`);
      if (urls.has(url)) throw new Error("Không được có hai trang dùng chung một đường dẫn.");
      urls.add(url);
    } else if (active) {
      throw new Error(`Trang "${name}" chưa có đường dẫn nên không thể bật ON.`);
    }

    if (ids.has(id)) throw new Error("Mã định danh bị trùng.");
    ids.add(id);
    return { id, name, description, image, url, active };
  });

  return products;
}

export default async function handler(req, res) {
  const action = new URL(req.url, `https://${req.headers.host || "localhost"}`).searchParams.get("action");

  if (req.method === "GET" && action === "me") {
    const session = sessionOf(req);
    return session ? send(res, 200, { ok: true, email: session.email }) : send(res, 401, { ok: false });
  }

  if (req.method === "POST" && action === "login") {
    if (!sameOrigin(req)) return send(res, 403, { message: "Yêu cầu không hợp lệ. Hãy tải lại trang đăng nhập." });
    const limit = rateLimit(req);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfter));
      return send(res, 429, { message: "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau." });
    }

    const { email, password } = bodyOf(req);
    if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD_HASH || !process.env.SESSION_SECRET) {
      return send(res, 503, { message: "Admin chưa được cấu hình trên Vercel. Hãy hoàn tất Environment Variables." });
    }
    if (!verifyAdminCredentials(email, password)) {
      recordFailedLogin(req);
      return send(res, 401, { message: "Gmail hoặc mật khẩu không chính xác." });
    }

    loginAttempts.delete(String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim());
    try {
      const token = createSessionToken(email);
      res.setHeader("Set-Cookie", sessionCookie(token));
      return send(res, 200, { ok: true });
    } catch {
      return send(res, 503, { message: "Cấu hình bảo mật phiên đăng nhập chưa hợp lệ." });
    }
  }

  if (req.method === "POST" && action === "logout") {
    if (!sameOrigin(req)) return send(res, 403, { message: "Yêu cầu không hợp lệ." });
    res.setHeader("Set-Cookie", expiredSessionCookie());
    return send(res, 200, { ok: true });
  }

  if (action === "products" && req.method === "GET") {
    if (!sessionOf(req)) return send(res, 401, { message: "Phiên đăng nhập đã hết hạn." });
    try {
      const { config } = await readProductsDocument();
      return send(res, 200, config);
    } catch (error) {
      return send(res, 502, { message: error.message || "Không đọc được dữ liệu từ GitHub." });
    }
  }

  if (action === "products" && req.method === "PUT") {
    if (!sameOrigin(req)) return send(res, 403, { message: "Yêu cầu không hợp lệ." });
    if (!sessionOf(req)) return send(res, 401, { message: "Phiên đăng nhập đã hết hạn." });
    if (process.env.VERCEL_ENV === "preview") {
      return send(res, 403, { message: "Bản Preview chỉ để kiểm tra giao diện; hãy dùng website Production để thay đổi trạng thái thật." });
    }
    try {
      const products = validateProducts(bodyOf(req).products);
      const { sha, config } = await readProductsDocument();
      const nextConfig = {
        version: 1,
        updatedAt: new Date().toISOString(),
        products
      };
      const commitSha = await writeProductsDocument(nextConfig, sha);
      return send(res, 200, { ...nextConfig, commitSha });
    } catch (error) {
      const status = /thay đổi ở nơi khác/.test(error.message) ? 409 : 400;
      return send(res, status, { message: error.message || "Không thể lưu cấu hình." });
    }
  }

  return send(res, 404, { message: "Không tìm thấy API." });
}
