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
  return new Response(\`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#075da8">
  <title>Trang chưa mở bán | LanVy Shop</title>
  <style>
    :root{color-scheme:light;--blue:#0868b5;--deep:#06477f;--ink:#18324a;--muted:#71869a;--line:#e4edf5}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:28px 18px;background:radial-gradient(ellipse at 12% 8%,#e8f4ff 0,transparent 38%),radial-gradient(ellipse at 92% 90%,#edf6ff 0,transparent 34%),#f7faff;color:var(--ink);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
    .page{width:min(100%,560px);text-align:center}
    .brand{display:inline-flex;align-items:center;gap:11px;margin-bottom:30px;color:var(--deep);font-weight:800;letter-spacing:.12em;font-size:13px}
    .brand-mark{display:grid;place-items:center;width:42px;height:42px;border-radius:14px;background:linear-gradient(145deg,#0878cb,#06477f);color:white;font-family:Georgia,serif;font-size:19px;letter-spacing:-.04em;box-shadow:0 8px 20px #075da82b}
    .card{position:relative;overflow:hidden;padding:clamp(30px,7vw,52px) clamp(22px,6vw,48px);border:1px solid #e2ebf4;border-radius:26px;background:#fff;box-shadow:0 22px 70px #123c5d0d}
    .card:before{position:absolute;inset:0 0 auto;height:4px;background:linear-gradient(90deg,#06477f,#0c83d5,#8bcaff);content:""}
    .icon{display:grid;place-items:center;width:76px;height:76px;margin:0 auto 23px;border-radius:24px;background:#edf6ff;color:var(--blue)}
    .status{display:inline-flex;align-items:center;gap:8px;padding:7px 12px;border:1px solid #dcecf9;border-radius:99px;background:#f5faff;color:#39739f;font-size:11px;font-weight:750;letter-spacing:.09em}
    .dot{width:7px;height:7px;border-radius:50%;background:#0b79c8}
    h1{margin:19px 0 11px;font-size:clamp(25px,5vw,34px);line-height:1.2;letter-spacing:-.035em;color:#163b5b}
    p{max-width:390px;margin:0 auto;color:var(--muted);font-size:14px;line-height:1.8}
    .actions{display:flex;justify-content:center;margin-top:28px}
    button{appearance:none;border:0;border-radius:12px;padding:13px 21px;background:linear-gradient(135deg,#0876c8,#07518e);color:#fff;font:700 13px inherit;cursor:pointer;box-shadow:0 8px 18px #075da82b;transition:transform .18s,box-shadow .18s}
    button:hover{transform:translateY(-1px);box-shadow:0 11px 22px #075da83b}
    button:focus-visible{outline:3px solid #8bcaff;outline-offset:3px}
    footer{margin-top:22px;color:#9aabba;font-size:11px;letter-spacing:.04em}
    @media(prefers-reduced-motion:reduce){button{transition:none}}
  </style>
</head>
<body>
  <main class="page">
    <div class="brand"><span class="brand-mark">LV</span><span>LANVY SHOP</span></div>
    <section class="card" aria-labelledby="title">
      <div class="icon" aria-hidden="true">
        <svg width="35" height="35" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="m4.5 8.7 7.5 4.2 7.5-4.2M12 13v7M8 6.2l8 4.5"/>
          <path d="M17.5 3.5v4M15.5 5.5h4"/>
        </svg>
      </div>
      <span class="status"><span class="dot"></span> CHƯA MỞ BÁN</span>
      <h1 id="title">Sản phẩm hiện chưa được mở bán</h1>
      <p>Trang bán hàng này hiện đang tạm đóng. LanVy Shop sẽ cập nhật lại khi sản phẩm sẵn sàng phục vụ bạn.</p>
      <div class="actions"><button type="button" onclick="if(history.length>1){history.back()}else{location.href='/'}">Quay lại</button></div>
    </section>
    <footer>© LanVy Shop · Chuyên phân phối hàng Thái Lan</footer>
  </main>
</body>
</html>\`, {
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
      const isProductImage = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(normalizedPath);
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
