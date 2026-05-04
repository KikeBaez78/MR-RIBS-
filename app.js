const money = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

// ── State ─────────────────────────────────────────────────────────────────────
let state = null;
let currentRole = null;
let activeCategory = "Todos";
let productSearch = "";
let selectedTable = "Mesa 1";
let orderType = "Comer aqui";
let ticket = [];
let ticketStatus = "Nuevo";

const pageTitles = {
  dashboard: "Dashboard",
  pos:       "Punto de venta",
  tables:    "Mesas",
  kitchen:   "Cocina",
  customers: "Clientes",
  inventory: "Inventario",
  staff:     "Empleados",
  cash:      "Caja",
  settings:  "Menu",
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// ── API helpers ───────────────────────────────────────────────────────────────
function authHeaders() {
  const token = localStorage.getItem("mr-ribs-token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function apiGet(path) {
  const res = await fetch(path, { headers: authHeaders() });
  if (res.status === 401) { logout(); return null; }
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`);
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (res.status === 401) { logout(); return null; }
  if (!res.ok) throw new Error(`API POST ${path} → ${res.status}`);
  return res.json();
}

async function apiPut(path, body) {
  const res = await fetch(path, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (res.status === 401) { logout(); return null; }
  if (!res.ok) throw new Error(`API PUT ${path} → ${res.status}`);
  return res.json();
}

async function apiDelete(path) {
  await fetch(path, { method: "DELETE", headers: authHeaders() });
}

async function fetchState() {
  return apiGet("/api/state");
}

function logout() {
  localStorage.removeItem("mr-ribs-token");
  localStorage.removeItem("mr-ribs-role");
  showLoginScreen();
}

// ── Auth / Role system ────────────────────────────────────────────────────────
function applyRole(role) {
  currentRole = role;
  localStorage.setItem("mr-ribs-role", role);
  document.body.dataset.role = role;

  document.querySelectorAll(".nav-item").forEach((btn) => {
    const roles = (btn.dataset.roles || "").split(",");
    btn.style.display = roles.includes(role) ? "" : "none";
  });

  document.getElementById("role-overlay").classList.remove("visible");
}

function showLoginScreen() {
  document.getElementById("role-overlay").classList.add("visible");
  document.getElementById("step-choose").style.display = "";
  document.getElementById("step-credential").style.display = "none";
}

let pendingRole = null;

function showCredentialStep(role) {
  pendingRole = role;
  const isAdmin = role === "admin";
  document.getElementById("step-choose").style.display = "none";
  document.getElementById("step-credential").style.display = "";
  document.getElementById("credential-title").textContent = isAdmin ? "Contraseña" : "PIN de mesero";
  document.getElementById("credential-hint").textContent = isAdmin
    ? "Ingresa la contraseña de administrador"
    : "Ingresa tu PIN de 4 digitos";
  const input = document.getElementById("credential-input");
  input.value = "";
  input.inputMode = isAdmin ? "text" : "numeric";
  input.maxLength = isAdmin ? 100 : 4;
  document.getElementById("login-error").style.display = "none";
  setTimeout(() => input.focus(), 100);
}

async function submitLogin() {
  const input = document.getElementById("credential-input");
  const errorEl = document.getElementById("login-error");
  const btn = document.getElementById("login-submit");

  const value = input.value.trim();
  if (!value) return;

  btn.disabled = true;
  btn.textContent = "Verificando...";
  errorEl.style.display = "none";

  try {
    const body = pendingRole === "admin"
      ? { role: "admin", password: value }
      : { role: "mesero", pin: value };

    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();

    if (!res.ok) {
      errorEl.textContent = data.error || "Credencial incorrecta";
      errorEl.style.display = "block";
      input.value = "";
      input.focus();
    } else {
      localStorage.setItem("mr-ribs-token", data.token);
      applyRole(data.role);
      await initApp(data.role);
    }
  } catch {
    errorEl.textContent = "Error de conexion. Intenta de nuevo.";
    errorEl.style.display = "block";
  } finally {
    btn.disabled = false;
    btn.textContent = "Entrar";
  }
}

function bindLoginOverlay() {
  document.querySelectorAll(".role-btn").forEach((btn) => {
    btn.addEventListener("click", () => showCredentialStep(btn.dataset.role));
  });

  document.getElementById("back-to-roles").addEventListener("click", () => {
    document.getElementById("step-choose").style.display = "";
    document.getElementById("step-credential").style.display = "none";
  });

  document.getElementById("login-submit").addEventListener("click", submitLogin);

  document.getElementById("credential-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitLogin();
  });
}

// ── Sidebar toggle (mobile / tablet) ─────────────────────────────────────────
function openSidebar() {
  document.querySelector(".sidebar").classList.add("open");
  document.getElementById("sidebar-backdrop").classList.add("visible");
}

function closeSidebar() {
  document.querySelector(".sidebar").classList.remove("open");
  document.getElementById("sidebar-backdrop").classList.remove("visible");
}

// ── Init & polling ────────────────────────────────────────────────────────────
async function initApp(role) {
  try {
    state = await fetchState();
  } catch {
    alert("No se puede conectar al servidor. Verifica que el servidor este encendido.");
    return;
  }

  const startView = role === "mesero" ? "pos" : "dashboard";
  renderNavigation();
  bindActions();
  switchView(startView);
  renderAll();

  // Sync every 8 seconds from other devices
  setInterval(syncFromServer, 8000);
}

async function syncFromServer() {
  try {
    const fresh = await fetchState();
    state.tables    = fresh.tables;
    state.kitchen   = fresh.kitchen;
    state.orders    = fresh.orders;
    state.customers = fresh.customers;
    state.inventory = fresh.inventory;
    state.movements = fresh.movements;
    state.account   = fresh.account;

    renderTables();
    renderKitchen();
    renderMetrics();
    renderCash();
    renderCustomers();
    renderInventory();
    renderAccount();
  } catch {
    // Red caida, reintentar en el siguiente ciclo
  }
}

// ── View helpers ──────────────────────────────────────────────────────────────
function ticketSubtotal(items = ticket) {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function ticketTotal(items = ticket) {
  return ticketSubtotal(items);
}

function needsSauce(product) {
  const sourceProduct =
    product.tags && product.category
      ? product
      : state.products.find((item) => item.name === product.name) || product;
  const sauceCategories = ["Costillas", "Alitas y boneless", "Especialidades", "Nachos", "Boxes"];
  const sauceWords = ["BBQ", "Bufalo", "Habanero", "Jack Daniels", "Costilla"];

  return (
    sauceCategories.includes(sourceProduct.category) ||
    (sourceProduct.tags || []).some((tag) =>
      sauceWords.some((word) => tag.toLowerCase().includes(word.toLowerCase()))
    )
  );
}

function askSauce(product) {
  if (!needsSauce(product)) return "Sin notas";
  return `Salsa: ${state.sauces[0]}`;
}

function switchView(viewId) {
  document.querySelectorAll(".nav-item").forEach((item) =>
    item.classList.toggle("active", item.dataset.view === viewId)
  );
  document.querySelectorAll(".view").forEach((view) =>
    view.classList.toggle("active", view.id === viewId)
  );
  document.getElementById("page-title").textContent = pageTitles[viewId];
  closeSidebar();
}

function orderLabel() {
  return orderType === "Comer aqui" ? selectedTable : "Para llevar";
}

// ── Render functions ──────────────────────────────────────────────────────────
function renderNavigation() {
  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });
}

function renderAccount() {
  document.getElementById("tenant-label").textContent =
    `${state.account.business} · ${state.account.branch}`;
  document.getElementById("plan-label").textContent = state.account.plan;
  document.getElementById("branch-label").textContent =
    `${state.account.branch} · Usuario ${state.account.user}`;
  document.getElementById("shift-button").textContent = state.account.shiftOpen
    ? "Turno abierto"
    : "Turno cerrado";
}

function renderOrderMode() {
  document.querySelectorAll(".mode-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.orderType === orderType);
  });

  const tableSelect = document.getElementById("table-select");
  tableSelect.innerHTML = state.tables
    .map(
      (table) =>
        `<option value="${table.name}" ${table.name === selectedTable ? "selected" : ""}>${table.name}</option>`
    )
    .join("");
  tableSelect.disabled = orderType !== "Comer aqui";
}

function renderMetrics() {
  const paidOrders = state.orders.filter((order) => order.status === "Pagado");
  const sales = paidOrders.reduce((sum, order) => sum + order.total, 0) + 18420;
  const average = Math.round(sales / Math.max(paidOrders.length + 48, 1));
  const occupiedTables = state.tables.filter((table) => table.total > 0).length;
  const kitchenCount = Object.values(state.kitchen).flat().length;
  const openOrders = state.tables.filter((table) => table.status !== "ready").length;
  const occupancy = Math.round((occupiedTables / state.tables.length) * 100);

  document.getElementById("metric-sales").textContent = money.format(sales);
  document.getElementById("metric-sales-note").textContent =
    `${paidOrders.length} ventas nuevas guardadas`;
  document.getElementById("metric-open-orders").textContent = openOrders;
  document.getElementById("metric-kitchen-note").textContent = `${kitchenCount} comandas activas`;
  document.getElementById("metric-tables").textContent =
    `${occupiedTables}/${state.tables.length}`;
  document.getElementById("metric-table-note").textContent = `${occupancy}% ocupacion`;
  document.getElementById("metric-average").textContent = money.format(average);
}

function renderCategories() {
  const categories = ["Todos", ...new Set(state.products.map((item) => item.category))];
  const tabs = document.getElementById("category-tabs");
  const select = document.getElementById("category-select");

  tabs.innerHTML = categories
    .map(
      (category) =>
        `<button class="segment-button ${category === activeCategory ? "active" : ""}" data-category="${category}">${category}</button>`
    )
    .join("");
  select.innerHTML = categories
    .map(
      (category) =>
        `<option value="${category}" ${category === activeCategory ? "selected" : ""}>${category}</option>`
    )
    .join("");

  tabs.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => {
      activeCategory = button.dataset.category;
      renderCategories();
      renderProducts();
    });
  });

  select.onchange = () => {
    activeCategory = select.value;
    renderCategories();
    renderProducts();
  };
}

function renderProducts() {
  const normalizedSearch = productSearch.trim().toLowerCase();
  const filtered = state.products.filter((product) => {
    const matchesCategory =
      activeCategory === "Todos" || product.category === activeCategory;
    const matchesSearch =
      !normalizedSearch ||
      product.name.toLowerCase().includes(normalizedSearch) ||
      product.category.toLowerCase().includes(normalizedSearch) ||
      product.tags.some((tag) => tag.toLowerCase().includes(normalizedSearch));
    return matchesCategory && matchesSearch;
  });

  document.getElementById("product-count").textContent =
    `${filtered.length} productos visibles de ${state.products.length} cargados`;

  document.getElementById("product-grid").innerHTML = filtered
    .map(
      (product) => `
        <button class="product-card" data-product-index="${state.products.indexOf(product)}">
          <h3>${product.name}</h3>
          <p class="muted">${product.category}</p>
          <div class="pill-row">
            ${product.tags.map((tag) => `<span class="pill">${tag}</span>`).join("")}
          </div>
          <span class="price">${money.format(product.price)}</span>
        </button>
      `
    )
    .join("");

  document.querySelectorAll(".product-card").forEach((card) => {
    card.addEventListener("click", () => {
      const product = state.products[Number(card.dataset.productIndex)];
      const note = askSauce(product);
      const existing = ticket.find(
        (item) => item.name === product.name && item.note === note
      );

      if (existing) {
        existing.qty += 1;
      } else {
        ticket.push({ ...product, qty: 1, note, customNote: "" });
      }

      ticketStatus = "Editando";
      renderTicket();
    });
  });
}

function renderTicket() {
  const subtotal = ticketSubtotal();

  document.getElementById("current-ticket-title").textContent =
    `Ticket abierto · ${orderLabel()}`;
  document.getElementById("current-ticket-status").textContent = ticketStatus;
  document.getElementById("ticket-items").innerHTML = ticket.length
    ? ticket
        .map(
          (item, index) => `
            <div class="ticket-line">
              <div style="flex:1;min-width:0">
                <strong>${item.name}</strong>
                ${
                  needsSauce(item)
                    ? `<select class="sauce-select" data-index="${index}">
                        ${state.sauces
                          .map(
                            (sauce) =>
                              `<option value="${sauce}" ${item.note === `Salsa: ${sauce}` ? "selected" : ""}>${sauce}</option>`
                          )
                          .join("")}
                      </select>`
                    : `<span style="display:block;color:var(--muted);font-size:13px">${item.note}</span>`
                }
                <input
                  class="note-input"
                  placeholder="Nota especial (ej: sin cebolla)"
                  data-note-index="${index}"
                  value="${item.customNote || ""}"
                />
              </div>
              <div class="ticket-price" style="flex-direction:column;align-items:flex-end;gap:6px">
                <strong>${money.format(item.price * item.qty)}</strong>
                <div class="qty-control">
                  <button class="qty-btn" data-minus="${index}">−</button>
                  <span class="qty-display">${item.qty}</span>
                  <button class="qty-btn" data-plus="${index}">+</button>
                </div>
              </div>
            </div>
          `
        )
        .join("")
    : `<p class="muted">Agrega productos al ticket.</p>`;

  document.querySelectorAll("[data-minus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = Number(btn.dataset.minus);
      if (ticket[i].qty > 1) {
        ticket[i].qty -= 1;
      } else {
        ticket.splice(i, 1);
      }
      renderTicket();
    });
  });

  document.querySelectorAll("[data-plus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ticket[Number(btn.dataset.plus)].qty += 1;
      renderTicket();
    });
  });

  document.querySelectorAll(".sauce-select").forEach((select) => {
    select.addEventListener("change", () => {
      ticket[Number(select.dataset.index)].note = `Salsa: ${select.value}`;
      renderTicket();
    });
  });

  document.querySelectorAll(".note-input").forEach((input) => {
    input.addEventListener("change", () => {
      ticket[Number(input.dataset.noteIndex)].customNote = input.value;
    });
  });

  document.getElementById("ticket-subtotal").textContent = money.format(subtotal);
  document.getElementById("ticket-total").textContent = money.format(subtotal);
}

function renderTopProducts() {
  const totals = new Map();
  state.orders.forEach((order) => {
    order.items.forEach((item) => {
      totals.set(item.name, (totals.get(item.name) || 0) + item.price * item.qty);
    });
  });

  const fallback = [
    ["Rack BBQ Clasico", 6282],
    ["Combo Familiar",   3895],
    ["Burger Brisket",   2646],
    ["Papas Loaded",     1309],
  ];

  const rows = totals.size
    ? [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
    : fallback;

  document.getElementById("top-products").innerHTML = rows
    .map(
      ([name, total], index) => `
        <div class="ranking-item">
          <span>${index + 1}. ${name}</span>
          <strong>${money.format(total)}</strong>
        </div>
      `
    )
    .join("");
}

function renderTables() {
  document.getElementById("tables-grid").innerHTML = state.tables
    .map(
      (table) => `
        <article class="table-card ${selectedTable === table.name ? "selected" : ""}" data-table="${table.name}">
          <div class="panel-header">
            <strong>${table.name}</strong>
            <span class="status ${table.status}">${table.state}</span>
          </div>
          <small>Ticket actual</small>
          <h3>${money.format(table.total)}</h3>
        </article>
      `
    )
    .join("");

  document.querySelectorAll(".table-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectedTable = card.dataset.table;
      orderType = "Comer aqui";
      ticketStatus = "Nuevo";
      ticket = [];
      switchView("pos");
      renderAll();
    });
  });
}

function renderKitchen() {
  document.getElementById("kitchen-board").innerHTML = Object.entries(state.kitchen)
    .map(
      ([column, orders]) => `
        <div class="kanban-column">
          <h2>${column}</h2>
          ${orders
            .map(
              (order) => `
                <article class="order-card">
                  <div class="panel-header">
                    <div>
                      <strong>${order.table}</strong>
                      <span class="kitchen-ticket-id">${order.id || "Comanda"}</span>
                    </div>
                    <span class="pill">${order.time}</span>
                  </div>
                  <ul>
                    ${order.items.map((item) => `<li>${item}</li>`).join("")}
                  </ul>
                  <div class="kitchen-meta">Comanda enviada a cocina</div>
                </article>
              `
            )
            .join("")}
        </div>
      `
    )
    .join("");
}

function renderCustomers() {
  document.getElementById("customers-table").innerHTML = state.customers
    .map(
      (customer) => `
        <tr>
          <td><strong>${customer.name}</strong></td>
          <td>${customer.phone}</td>
          <td>${customer.visits}</td>
          <td>${customer.points}</td>
          <td>${customer.preference}</td>
        </tr>
      `
    )
    .join("");
}

function renderInventory() {
  document.getElementById("inventory-grid").innerHTML = state.inventory
    .map((item) => {
      const percent = Math.round((item.current / item.target) * 100);
      const low = percent < 35;
      return `
        <article class="inventory-card">
          <div class="panel-header">
            <h3>${item.name}</h3>
            <span class="status ${low ? "open" : "ready"}">${low ? "Bajo" : "OK"}</span>
          </div>
          <p class="muted">${item.current} de ${item.target} unidades</p>
          <div class="progress ${low ? "low" : ""}">
            <span style="width: ${Math.min(percent, 100)}%"></span>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderStaff() {
  document.getElementById("staff-grid").innerHTML = state.staff
    .map(
      (person) => `
        <article class="staff-card">
          <div class="avatar">${person.initials}</div>
          <h3>${person.name}</h3>
          <p class="muted">${person.role}</p>
          <strong>${person.metric}</strong>
          <p class="muted">${person.note}</p>
        </article>
      `
    )
    .join("");
}

function renderCash() {
  const baseTotals = { Efectivo: 7800, Tarjeta: 8940, Transferencia: 1680 };
  const paidOrders = state.orders.filter((order) => order.status === "Pagado");
  const paymentTotals = state.paymentMethods.reduce((totals, method) => {
    totals[method] = baseTotals[method] || 0;
    return totals;
  }, {});

  paidOrders.forEach((order) => {
    paymentTotals[order.paymentMethod] =
      (paymentTotals[order.paymentMethod] || 0) + order.total;
  });

  const total = Object.values(paymentTotals).reduce((sum, amount) => sum + amount, 0);

  document.getElementById("cash-total").textContent = money.format(total);
  document.getElementById("cash-cash").textContent = money.format(paymentTotals.Efectivo || 0);
  document.getElementById("cash-card").textContent = money.format(paymentTotals.Tarjeta || 0);
  document.getElementById("cash-transfer").textContent = money.format(paymentTotals.Transferencia || 0);
  document.getElementById("close-shift-button").textContent = state.account.shiftOpen
    ? "Cerrar caja"
    : "Abrir caja";

  document.querySelector(".movement-list").innerHTML = state.movements
    .slice(0, 8)
    .map(
      (movement) => `
        <div>
          <span>${movement.label}</span>
          <strong>${movement.method || "Caja"} · ${movement.amount >= 0 ? "+" : "-"}${money.format(Math.abs(movement.amount))}</strong>
        </div>
      `
    )
    .join("");
}

function renderMenuAdmin() {
  document.getElementById("menu-admin").innerHTML = state.products
    .map(
      (product) => `
        <article class="menu-row">
          <div>
            <h3>${product.name}</h3>
            <p class="muted">${product.category} - ${product.tags.join(", ")}</p>
          </div>
          <strong>${money.format(product.price)}</strong>
        </article>
      `
    )
    .join("");
}

function renderAll() {
  renderAccount();
  renderOrderMode();
  renderMetrics();
  renderCategories();
  renderProducts();
  renderTicket();
  renderTopProducts();
  renderTables();
  renderKitchen();
  renderCustomers();
  renderInventory();
  renderStaff();
  renderCash();
  renderMenuAdmin();
}

// ── Actions (async — write to API) ────────────────────────────────────────────
async function sendTicketToKitchen() {
  if (!ticket.length) {
    alert("Agrega productos antes de enviar a cocina.");
    return;
  }

  const kitchenId = `K-${String(Date.now()).slice(-5)}`;
  await apiPost("/api/kitchen", {
    id:    kitchenId,
    table: orderLabel(),
    time:  "0 min",
    items: ticket.map((item) => `${item.qty} ${item.name} - ${item.note}`),
  });

  if (orderType === "Comer aqui") {
    await apiPut(`/api/tables/${encodeURIComponent(selectedTable)}`, {
      state:  "Cocina",
      total:  ticketSubtotal(),
      status: "preparing",
    });
  }

  ticketStatus = "En cocina";
  state = await fetchState();
  renderAll();
}

function chargeTicket() {
  if (!ticket.length) {
    alert("Agrega productos antes de cobrar.");
    return;
  }

  // Populate and show payment modal
  document.getElementById("modal-total").textContent = money.format(ticketTotal());
  document.getElementById("payment-methods").innerHTML = state.paymentMethods
    .map((m) => `<button class="payment-method-btn" data-method="${m}">${m}</button>`)
    .join("");

  document.querySelectorAll(".payment-method-btn").forEach((btn) => {
    btn.addEventListener("click", () => processPayment(btn.dataset.method));
  });

  document.getElementById("payment-modal").style.display = "flex";
}

async function processPayment(method) {
  document.getElementById("payment-modal").style.display = "none";

  const total = ticketTotal();
  await apiPost("/api/orders", {
    id:            crypto.randomUUID(),
    tableName:     orderLabel(),
    orderType,
    status:        "Pagado",
    total,
    paymentMethod: method,
    items:         clone(ticket),
    createdAt:     new Date().toISOString(),
  });

  await apiPost("/api/movements", {
    label:  `Venta ${orderLabel()}`,
    amount: total,
    method,
  });

  if (orderType === "Comer aqui") {
    await apiPut(`/api/tables/${encodeURIComponent(selectedTable)}`, {
      state:  "Libre",
      total:  0,
      status: "ready",
    });
  }

  ticket = [];
  ticketStatus = "Pagado";
  state = await fetchState();
  renderAll();
}

function updateSelectedTable(stateLabel, total, status) {
  const table = state.tables.find((item) => item.name === selectedTable);
  if (!table) return;
  table.state  = stateLabel;
  table.total  = total;
  table.status = status;
}

async function createNewOrder() {
  ticket = [];
  ticketStatus = "Nuevo";
  orderType = "Comer aqui";
  switchView("pos");
  renderAll();
}

async function openTable() {
  const nextFreeTable = state.tables.find((table) => table.total === 0);
  if (!nextFreeTable) {
    alert("No hay mesas libres en este momento.");
    return;
  }

  selectedTable = nextFreeTable.name;
  orderType = "Comer aqui";

  await apiPut(`/api/tables/${encodeURIComponent(nextFreeTable.name)}`, {
    state:  "Ocupada",
    total:  0,
    status: "open",
  });

  state = await fetchState();
  switchView("pos");
  renderAll();
}

async function addCustomer() {
  const name = prompt("Nombre del cliente");
  if (!name) return;
  const phone      = prompt("Telefono") || "Sin telefono";
  const preference = prompt("Preferencia o nota") || "Sin notas";

  await apiPost("/api/customers", { name, phone, preference });
  state = await fetchState();
  renderCustomers();
}

async function addProduct() {
  const name = prompt("Nombre del producto");
  if (!name) return;
  const category = prompt("Categoria") || "Especiales";
  const price    = Number(prompt("Precio") || 0);

  await apiPost("/api/products", { name, category, price, tags: ["Nuevo"] });
  state = await fetchState();
  renderCategories();
  renderProducts();
  renderMenuAdmin();
}

async function createPurchaseOrder() {
  const item = state.inventory.find((entry) => entry.current < entry.target);
  if (!item) {
    alert("El inventario esta completo.");
    return;
  }

  await apiPost(`/api/inventory/restock/${encodeURIComponent(item.name)}`, {});
  await apiPost("/api/movements", { label: `Compra ${item.name}`, amount: -1200, method: "Efectivo" });
  state = await fetchState();
  renderInventory();
  renderCash();
}

async function showAllProducts() {
  activeCategory = "Todos";
  productSearch  = "";
  document.getElementById("product-search").value = "";
  renderCategories();
  renderProducts();
}

function setOrderType(nextType) {
  orderType = nextType;
  ticketStatus = nextType === "Para llevar" ? "Para llevar" : "Nuevo";
  renderOrderMode();
  renderTicket();
}

function setSelectedTable(nextTable) {
  selectedTable = nextTable;
  orderType = "Comer aqui";
  renderOrderMode();
  renderTicket();
  renderTables();
}

async function resetRealMenu() {
  await apiPut("/api/products/reset", {});
  activeCategory = "Todos";
  productSearch  = "";
  document.getElementById("product-search").value = "";
  state = await fetchState();
  renderAll();
}

async function toggleShift() {
  await apiPost("/api/shift", {});
  state = await fetchState();
  renderAccount();
  renderCash();
}

// ── Bind DOM actions ──────────────────────────────────────────────────────────
function bindActions() {
  document.getElementById("send-kitchen-button").addEventListener("click", sendTicketToKitchen);
  document.getElementById("charge-ticket-button").addEventListener("click", chargeTicket);
  document.getElementById("new-order-button").addEventListener("click", createNewOrder);
  document.getElementById("open-table-button").addEventListener("click", openTable);
  document.getElementById("new-customer-button").addEventListener("click", addCustomer);
  document.getElementById("new-product-button").addEventListener("click", addProduct);
  document.getElementById("purchase-order-button").addEventListener("click", createPurchaseOrder);
  document.getElementById("show-all-products").addEventListener("click", showAllProducts);
  document.getElementById("reset-menu-button").addEventListener("click", resetRealMenu);
  document.getElementById("close-shift-button").addEventListener("click", toggleShift);
  document.getElementById("shift-button").addEventListener("click", toggleShift);
  document.getElementById("change-role-button").addEventListener("click", logout);

  document.querySelectorAll(".mode-button").forEach((button) => {
    button.addEventListener("click", () => setOrderType(button.dataset.orderType));
  });
  document.getElementById("table-select").addEventListener("change", (event) => {
    setSelectedTable(event.target.value);
  });
  document.getElementById("product-search").addEventListener("input", (event) => {
    productSearch = event.target.value;
    renderProducts();
  });

  // Payment modal cancel
  document.getElementById("cancel-payment").addEventListener("click", () => {
    document.getElementById("payment-modal").style.display = "none";
  });

  // Sidebar toggle
  document.getElementById("hamburger-button").addEventListener("click", openSidebar);
  document.getElementById("sidebar-backdrop").addEventListener("click", closeSidebar);
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
(function bootstrap() {
  bindLoginOverlay();

  const token = localStorage.getItem("mr-ribs-token");
  const savedRole = localStorage.getItem("mr-ribs-role");

  if (token && savedRole) {
    applyRole(savedRole);
    initApp(savedRole);
  } else {
    showLoginScreen();
  }
})();
