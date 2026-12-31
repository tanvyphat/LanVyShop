const listElement = document.getElementById("productList");
const dialog = document.getElementById("productDialog");
const form = document.getElementById("productForm");
const toastElement = document.getElementById("toast");

let products = [];
let activeFilter = "all";
let searchTerm = "";
let toastTimer;

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

function showToast(message, isError = false) {
  toastElement.textContent = message;
  toastElement.className = `pointer-events-none fixed bottom-5 right-5 z-50 max-w-[calc(100vw-40px)] rounded-xl px-5 py-3.5 text-sm text-white shadow-xl ${isError ? "bg-red-700" : "bg-slate-950"}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastElement.classList.add("hidden"), 3200);
}

function updateStats() {
  document.getElementById("totalCount").textContent = products.length;
  document.getElementById("activeCount").textContent = products.filter(item => item.active).length;
  document.getElementById("hiddenCount").textContent = products.filter(item => !item.active).length;
}

function renderProducts() {
  updateStats();
  const filtered = products.filter(item => {
    const matchesFilter = activeFilter === "all" ||
      (activeFilter === "active" && item.active) ||
      (activeFilter === "hidden" && !item.active);
    const text = `${item.name} ${item.description} ${item.url}`.toLowerCase();
    return matchesFilter && text.includes(searchTerm);
  });

  if (!filtered.length) {
    listElement.innerHTML = `<div class="rounded-2xl border border-dashed border-slate-200 px-5 py-12 text-center"><p class="text-sm font-semibold text-slate-600">Không tìm thấy trang phù hợp</p><p class="mt-1 text-xs text-slate-400">Thử thay đổi từ khóa hoặc bộ lọc.</p></div>`;
    return;
  }

  listElement.innerHTML = filtered.map(item => {
    const isReady = Boolean(item.url);
    const image = item.image
      ? `<img src="${escapeHtml(item.image)}" alt="" class="h-full w-full object-contain p-1" loading="lazy" onerror="this.remove()">`
      : `<span class="text-[10px] font-medium text-slate-400">NO IMAGE</span>`;
    const route = isReady ? escapeHtml(item.url) : "Chưa gắn đường dẫn";
    return `
      <article class="rounded-2xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md sm:p-5" data-id="${escapeHtml(item.id)}">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div class="grid size-[76px] shrink-0 place-items-center overflow-hidden rounded-xl border border-slate-100 bg-slate-50">${image}</div>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2"><h3 class="text-base font-semibold text-slate-800">${escapeHtml(item.name)}</h3><span class="rounded-full px-2.5 py-1 text-[10px] font-semibold ${item.active ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-500"}">${item.active ? "ĐANG HIỂN THỊ" : "ĐANG ẨN"}</span></div>
            <p class="mt-1.5 truncate text-xs text-slate-500">${escapeHtml(item.description || "Chưa có mô tả")}</p>
            <p class="mt-2 inline-flex max-w-full items-center gap-1.5 truncate rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-500"><span class="text-blue-400">↗</span>${route}</p>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:min-w-[175px] sm:flex-col sm:items-end sm:justify-center sm:border-0 sm:pt-0">
            <label class="inline-flex items-center gap-3 ${isReady ? "cursor-pointer" : "cursor-not-allowed opacity-50"}" title="${isReady ? "Bật hoặc tắt trang" : "Cần thêm đường dẫn trước khi bật"}">
              <span class="text-xs font-medium text-slate-500">${item.active ? "ON" : "OFF"}</span>
              <span class="relative inline-flex items-center"><input type="checkbox" data-toggle="${escapeHtml(item.id)}" class="peer sr-only" ${item.active ? "checked" : ""} ${isReady ? "" : "disabled"} aria-label="${item.active ? "Tắt" : "Bật"} trang ${escapeHtml(item.name)}"><span class="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-blue-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600"></span><span class="pointer-events-none absolute left-1 size-4 rounded-full bg-white shadow-sm transition peer-checked:translate-x-5"></span></span>
            </label>
            ${isReady ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-800" aria-label="Mở trang ${escapeHtml(item.name)}">Mở trang <span aria-hidden="true">↗</span></a>` : ""}
            <button type="button" data-edit="${escapeHtml(item.id)}" class="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-blue-500 hover:text-blue-700">Chỉnh sửa</button>
          </div>
        </div>
      </article>`;
  }).join("");
}

async function loadProducts() {
  document.getElementById("syncLabel").textContent = "Đang tải dữ liệu...";
  try {
    const response = await fetch("/api/admin?action=products", { credentials: "same-origin", cache: "no-store" });
    if (response.status === 401) return location.replace("/login.html");
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Không tải được dữ liệu.");
    products = Array.isArray(data.products) ? data.products : [];
    renderProducts();
    document.getElementById("syncLabel").textContent = "Đã đồng bộ GitHub";
    document.getElementById("updatedAt").textContent = data.updatedAt
      ? `Cập nhật lần cuối: ${new Date(data.updatedAt).toLocaleString("vi-VN")}`
      : "Cấu hình ban đầu";
  } catch (error) {
    document.getElementById("syncLabel").textContent = "Không thể kết nối";
    listElement.innerHTML = `<div class="rounded-2xl border border-red-100 bg-red-50 px-5 py-6 text-sm leading-6 text-red-700">${escapeHtml(error.message)}<br><span class="text-xs text-red-500">Kiểm tra GITHUB_TOKEN và quyền Contents: Read and write trong Vercel Environment Variables.</span></div>`;
  }
}

async function saveProducts(nextProducts, successMessage) {
  const saveButton = document.getElementById("saveProductButton");
  if (saveButton) saveButton.disabled = true;
  try {
    const response = await fetch("/api/admin?action=products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ products: nextProducts })
    });
    const data = await response.json();
    if (response.status === 401) return location.replace("/login.html");
    if (!response.ok) throw new Error(data.message || "Không thể lưu thay đổi.");
    products = data.products;
    renderProducts();
    document.getElementById("syncLabel").textContent = "Đã đồng bộ GitHub";
    document.getElementById("updatedAt").textContent = `Cập nhật lần cuối: ${new Date(data.updatedAt).toLocaleString("vi-VN")}`;
    showToast(successMessage || "Đã lưu thay đổi lên GitHub.");
    return true;
  } catch (error) {
    showToast(error.message || "Không thể lưu thay đổi.", true);
    return false;
  } finally {
    if (saveButton) saveButton.disabled = false;
  }
}

function openDialog(product = null) {
  form.reset();
  document.getElementById("formError").classList.add("hidden");
  document.getElementById("dialogTitle").textContent = product ? "Chỉnh sửa trang" : "Thêm trang bán hàng";
  form.elements.id.value = product?.id || "";
  form.elements.name.value = product?.name || "";
  form.elements.description.value = product?.description || "";
  form.elements.url.value = product?.url || "";
  form.elements.url.readOnly = Boolean(product);
  form.elements.url.classList.toggle("bg-slate-100", Boolean(product));
  form.elements.image.value = product?.image || "";
  form.elements.active.checked = Boolean(product?.active);
  dialog.showModal();
}

document.getElementById("addProductButton").addEventListener("click", () => openDialog());
document.getElementById("closeDialogButton").addEventListener("click", () => dialog.close());
document.getElementById("cancelDialogButton").addEventListener("click", () => dialog.close());

document.getElementById("searchInput").addEventListener("input", event => {
  searchTerm = event.target.value.trim().toLowerCase();
  renderProducts();
});

document.querySelectorAll(".filterButton").forEach(button => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filterButton").forEach(item => {
      const selected = item === button;
      item.setAttribute("aria-pressed", String(selected));
      item.className = selected
        ? "filterButton rounded-lg bg-blue-700 px-3 py-2 text-[10px] font-semibold text-white"
        : "filterButton rounded-lg px-3 py-2 text-[10px] font-medium text-slate-500 transition hover:bg-slate-100";
    });
    renderProducts();
  });
});

listElement.addEventListener("click", event => {
  const button = event.target.closest("[data-edit]");
  if (!button) return;
  const product = products.find(item => item.id === button.dataset.edit);
  if (product) openDialog(product);
});

listElement.addEventListener("change", async event => {
  const toggle = event.target.closest("[data-toggle]");
  if (!toggle) return;
  const product = products.find(item => item.id === toggle.dataset.toggle);
  if (!product) return;
  const next = products.map(item => item.id === product.id ? { ...item, active: toggle.checked } : { ...item });
  const saved = await saveProducts(next, toggle.checked ? "Đã bật trang bán hàng." : "Đã tắt trang bán hàng.");
  if (!saved) renderProducts();
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const error = document.getElementById("formError");
  error.classList.add("hidden");

  const url = form.elements.url.value.trim().replace(/\/$/, "");
  const editingId = form.elements.id.value;
  const id = editingId || url.replace(/^\//, "");
  const product = {
    id,
    name: form.elements.name.value.trim(),
    description: form.elements.description.value.trim(),
    image: form.elements.image.value.trim(),
    url,
    active: form.elements.active.checked
  };

  const duplicate = products.some(item => item.url && item.url === product.url && item.id !== editingId);
  if (duplicate) {
    error.textContent = "Đã có một trang khác sử dụng đường dẫn này.";
    error.classList.remove("hidden");
    return;
  }
  if (!product.url && product.active) {
    error.textContent = "Hãy nhập đường dẫn trang trước khi bật công khai.";
    error.classList.remove("hidden");
    return;
  }

  const next = editingId
    ? products.map(item => item.id === editingId ? product : { ...item })
    : [...products, product];

  const saved = await saveProducts(next, editingId ? "Đã cập nhật trang bán hàng." : "Đã thêm trang mới.");
  if (saved) dialog.close();
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  try { await fetch("/api/admin?action=logout", { method: "POST", credentials: "same-origin" }); }
  finally { location.replace("/login.html"); }
});

loadProducts();
