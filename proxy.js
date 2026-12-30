import { readProductsDocument } from "./lib/github.js";
import { readSession } from "./lib/auth.js";

let productsCache = null;
let productsCacheUntil = 0;

async function getProducts() {
  const now = Date.now();
  if (productsCache && now < productsCacheUntil) return productsCache;
  const { config } = await readProductsDocument();
  productsCache = config.products;
  productsCacheUntil = now + 2500;
  return productsCache;
}

function notFound() {
  return new Response(`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trang không khả dụng | LanVy Shop</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#f8f6ef;color:#23352e;font-family:Georgia,serif"><main style="max-width:440px;padding:48px 28px;text-align:center"><div style="font-size:12px;letter-spacing:.22em;color:#718078">LANVY SHOP</div><h1 style="font-size:30px;margin:18px 0 10px">Trang hiện chưa được mở</h1><p style="color:#68756d;line-height:1.7">Sản phẩm này hiện chưa được hiển thị. Vui lòng quay lại sau.</p></main></body></html>`, {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}

export default async function proxy(request) {
  const url = new URL(request.url);
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); }
  catch { return new Response("Bad Request", { status: 400 }); }

  if (
    pathname.startsWith("/api/") ||
    pathname === "/login.html" ||
    pathname.startsWith("/css/") ||
    pathname.startsWith("/logo/")
  ) return;

  if (pathname === "/" || pathname === "/index.html") {
    if (!readSession(request.headers.get("cookie") || "")) {
      return Response.redirect(new URL("/login.html", request.url), 302);
    }
    return;
  }

  // Giữ các trang bán hàng hoạt động trong lần deploy đầu tiên trước khi Admin
  // cấu hình GITHUB_TOKEN. Khi đã cấu hình, lỗi đọc dữ liệu sẽ chặn theo nguyên tắc fail-closed.
  if (!process.env.GITHUB_TOKEN) return;

  try {
    const products = await getProducts();
    const normalizedPath = pathname.replace(/\/+$/, "") || "/";
    const product = products.find(item => {
      if (!item.url) return false;
      const basePath = item.url.replace(/\/+$/, "");
      return normalizedPath === basePath || normalizedPath.startsWith(`${basePath}/`);
    });
    if (product && !product.active) {
      // Admin dashboard still needs to load product thumbnails while a page is OFF.
      // Keep those assets private to an authenticated admin; public page requests remain blocked.
      const isProductImage = /\\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(normalizedPath);
      const isAdmin = Boolean(readSession(request.headers.get("cookie") || ""));
      if (!(isProductImage && isAdmin)) return notFound();
    }
    return;
  } catch (error) {
    console.error("LanVyShop routing configuration error:", error);
    return new Response("Không thể xác minh trạng thái trang. Vui lòng thử lại sau.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
}
