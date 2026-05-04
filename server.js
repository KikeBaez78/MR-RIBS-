const express = require("express");
const { Pool } = require("pg");
const jwt = require("jsonwebtoken");
const path = require("path");

const app = express();
const port = Number(process.env.PORT || 4173);

// ── Database ──────────────────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

app.use(express.json());
app.use(express.static(__dirname));

// ── Schema ────────────────────────────────────────────────────────────────────
async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS restaurant_tables (
      name   TEXT PRIMARY KEY,
      state  TEXT NOT NULL DEFAULT 'Libre',
      total  INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ready'
    );
    CREATE TABLE IF NOT EXISTS products (
      id       SERIAL PRIMARY KEY,
      name     TEXT NOT NULL,
      category TEXT NOT NULL,
      price    INTEGER NOT NULL,
      tags     JSONB NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS customers (
      id         SERIAL PRIMARY KEY,
      name       TEXT NOT NULL,
      phone      TEXT DEFAULT '',
      visits     INTEGER DEFAULT 1,
      points     INTEGER DEFAULT 0,
      preference TEXT DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS orders (
      id             TEXT PRIMARY KEY,
      table_name     TEXT,
      order_type     TEXT,
      status         TEXT DEFAULT 'Pagado',
      total          INTEGER DEFAULT 0,
      payment_method TEXT,
      items          JSONB DEFAULT '[]',
      created_at     TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS kitchen_orders (
      id          TEXT PRIMARY KEY,
      column_name TEXT NOT NULL DEFAULT 'Por preparar',
      table_name  TEXT NOT NULL,
      time_label  TEXT NOT NULL DEFAULT '0 min',
      items       JSONB NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS movements (
      id         SERIAL PRIMARY KEY,
      label      TEXT NOT NULL,
      amount     INTEGER NOT NULL,
      method     TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS inventory (
      name    TEXT PRIMARY KEY,
      current INTEGER NOT NULL DEFAULT 0,
      target  INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS staff (
      id       SERIAL PRIMARY KEY,
      initials TEXT NOT NULL,
      name     TEXT NOT NULL,
      role     TEXT NOT NULL,
      metric   TEXT NOT NULL,
      note     TEXT DEFAULT ''
    );
  `);
}

// ── Seed data ─────────────────────────────────────────────────────────────────
const seed = {
  settings: {
    business:  "Mr Ribs",
    branch:    "Sucursal Matriz",
    plan:      "SaaS Pro",
    user:      "Admin",
    shiftOpen: "true",
  },
  tables: [
    { name: "Mesa 1", state: "Libre",   total: 0,    status: "ready"     },
    { name: "Mesa 2", state: "Ocupada", total: 624,  status: "open"      },
    { name: "Mesa 3", state: "Cocina",  total: 349,  status: "preparing" },
    { name: "Mesa 4", state: "Pagando", total: 742,  status: "ready"     },
    { name: "Mesa 5", state: "Libre",   total: 0,    status: "ready"     },
    { name: "Mesa 6", state: "Cocina",  total: 1026, status: "preparing" },
  ],
  products: [
    { name: "Chesseburger",             category: "Hamburguesas",      price: 125, tags: ["Res","Queso","Papas"] },
    { name: "Doble Chesseburger Bacon", category: "Hamburguesas",      price: 180, tags: ["Doble carne","Bacon","Papas"] },
    { name: "Guacamole Burger",         category: "Hamburguesas",      price: 180, tags: ["Guacamole","Tocino","Papas"] },
    { name: "Hawaiana",                 category: "Hamburguesas",      price: 180, tags: ["Pina","Jamon","BBQ"] },
    { name: "Rib's Burger",             category: "Hamburguesas",      price: 220, tags: ["Costilla BBQ","Aros","Papas"] },
    { name: "La MR",                    category: "Hamburguesas",      price: 240, tags: ["Doble carne","Doble tocino","BBQ"] },
    { name: "Orden de costillas",       category: "Costillas",         price: 280, tags: ["Papas","Elote","Pan"] },
    { name: "1/2 orden de costillas",   category: "Costillas",         price: 230, tags: ["Papas","Elote","Pan"] },
    { name: "Asada Ribs",               category: "Especialidades",    price: 260, tags: ["Jack Daniels","Aguacate","Elote"] },
    { name: "Asada Fries 300gr",        category: "Especialidades",    price: 200, tags: ["Carne asada","Papas","Queso"] },
    { name: "Asada Fries 200gr",        category: "Especialidades",    price: 170, tags: ["Carne asada","Papas","Queso"] },
    { name: "Boneless Fries 300gr",     category: "Especialidades",    price: 220, tags: ["Boneless","Papas","Aguacate"] },
    { name: "Boneless Fries 200gr",     category: "Especialidades",    price: 190, tags: ["Boneless","Papas","Aguacate"] },
    { name: "Boneless",                 category: "Alitas y boneless", price: 160, tags: ["350gr","Salsa a elegir"] },
    { name: "Alitas",                   category: "Alitas y boneless", price: 160, tags: ["400gr","Apio","Aderezo"] },
    { name: "Mister Box",               category: "Boxes",             price: 500, tags: ["Costillar","Alitas","2 burgers"] },
    { name: 'Burger Box "X4"',          category: "Boxes",             price: 530, tags: ["4 cheeseburgers","12 alitas","Papas"] },
    { name: "Burger Box",               category: "Boxes",             price: 480, tags: ["4 cheeseburgers","Papas","4 aguas"] },
    { name: "Nachos Ribs",              category: "Nachos",            price: 280, tags: ["Costilla BBQ","Boneless","Elote"] },
    { name: "Nachos con costilla",      category: "Nachos",            price: 260, tags: ["Costilla BBQ","Elote","Ranch"] },
    { name: "Nachos con carne asada",   category: "Nachos",            price: 220, tags: ["Carne asada","Aguacate","Jalapenos"] },
    { name: "Papas fritas chicas",      category: "Extras",            price: 70,  tags: ["Extra"] },
    { name: "Papas fritas grandes",     category: "Extras",            price: 120, tags: ["Extra"] },
    { name: "Elote entero",             category: "Extras",            price: 40,  tags: ["Extra"] },
    { name: "Queso 250gr",              category: "Extras",            price: 50,  tags: ["Extra"] },
    { name: "Aros de cebolla",          category: "Extras",            price: 70,  tags: ["Hechos en casa"] },
    { name: "Salsa",                    category: "Extras",            price: 50,  tags: ["BBQ","Bufalo","Habanero"] },
    { name: "Soda",                     category: "Bebidas",           price: 35,  tags: ["Bebida"] },
  ],
  customers: [
    { name: "Ana Lopez",     phone: "664 102 8891", visits: 18, points: 920,  preference: "Salsa BBQ dulce" },
    { name: "Carlos Rivera", phone: "664 220 1180", visits: 11, points: 540,  preference: "Costillas bien doradas" },
    { name: "Mariana Cruz",  phone: "664 311 7642", visits: 7,  points: 330,  preference: "Sin cebolla" },
    { name: "Luis Medina",   phone: "664 500 0192", visits: 24, points: 1280, preference: "Cliente VIP" },
  ],
  inventory: [
    { name: "Costilla BBQ",  current: 22,  target: 30  },
    { name: "Salsa de casa", current: 14,  target: 40  },
    { name: "Papas",         current: 55,  target: 80  },
    { name: "Pan brioche",   current: 36,  target: 60  },
    { name: "Brisket",       current: 18,  target: 25  },
    { name: "Alitas",        current: 28,  target: 50  },
    { name: "Vasos",         current: 120, target: 200 },
    { name: "Empaques",      current: 46,  target: 150 },
  ],
  staff: [
    { initials: "AD", name: "Admin Mr Ribs",  role: "Administrador", metric: "Acceso completo", note: "Puede configurar menu, usuarios y reportes" },
    { initials: "CJ", name: "Cajero Mr Ribs", role: "Cajero",        metric: "POS y caja",      note: "Puede vender, cobrar y abrir mesas" },
  ],
  movements: [
    { label: "Venta mesa 4",      amount: 742,  method: "Tarjeta"       },
    { label: "Compra hielo",      amount: -320, method: "Efectivo"      },
    { label: "Venta para llevar", amount: 510,  method: "Transferencia" },
    { label: "Salida de caja",    amount: -900, method: "Efectivo"      },
  ],
  kitchen: [
    { id: "K-001", column_name: "Por preparar",   table_name: "Mesa 2",     time_label: "4 min",  items: ["2 Limonada Mineral","1 Papas Loaded"] },
    { id: "K-002", column_name: "Por preparar",   table_name: "Pickup #42", time_label: "2 min",  items: ["1 Burger Brisket","1 Pay de Queso"] },
    { id: "K-003", column_name: "En preparacion", table_name: "Mesa 6",     time_label: "12 min", items: ["2 Rack BBQ Clasico","1 Alitas Buffalo"] },
    { id: "K-004", column_name: "En preparacion", table_name: "Mesa 3",     time_label: "9 min",  items: ["1 Half Rack Picante","Sin cebolla"] },
    { id: "K-005", column_name: "Listo",          table_name: "Mesa 4",     time_label: "18 min", items: ["1 Combo Familiar","Extra BBQ"] },
  ],
};

async function seedIfEmpty() {
  const { rows } = await pool.query("SELECT COUNT(*) AS n FROM settings");
  if (parseInt(rows[0].n) > 0) return;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const [key, value] of Object.entries(seed.settings)) {
      await client.query("INSERT INTO settings (key, value) VALUES ($1, $2)", [key, value]);
    }
    for (const t of seed.tables) {
      await client.query(
        "INSERT INTO restaurant_tables (name, state, total, status) VALUES ($1, $2, $3, $4)",
        [t.name, t.state, t.total, t.status]
      );
    }
    for (const p of seed.products) {
      await client.query(
        "INSERT INTO products (name, category, price, tags) VALUES ($1, $2, $3, $4)",
        [p.name, p.category, p.price, JSON.stringify(p.tags)]
      );
    }
    for (const c of seed.customers) {
      await client.query(
        "INSERT INTO customers (name, phone, visits, points, preference) VALUES ($1, $2, $3, $4, $5)",
        [c.name, c.phone, c.visits, c.points, c.preference]
      );
    }
    for (const i of seed.inventory) {
      await client.query(
        "INSERT INTO inventory (name, current, target) VALUES ($1, $2, $3)",
        [i.name, i.current, i.target]
      );
    }
    for (const s of seed.staff) {
      await client.query(
        "INSERT INTO staff (initials, name, role, metric, note) VALUES ($1, $2, $3, $4, $5)",
        [s.initials, s.name, s.role, s.metric, s.note]
      );
    }
    for (const m of seed.movements) {
      await client.query(
        "INSERT INTO movements (label, amount, method) VALUES ($1, $2, $3)",
        [m.label, m.amount, m.method]
      );
    }
    for (const k of seed.kitchen) {
      await client.query(
        "INSERT INTO kitchen_orders (id, column_name, table_name, time_label, items) VALUES ($1, $2, $3, $4, $5)",
        [k.id, k.column_name, k.table_name, k.time_label, JSON.stringify(k.items)]
      );
    }

    await client.query("COMMIT");
    console.log("Base de datos inicializada con datos de ejemplo.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// ── Auth ──────────────────────────────────────────────────────────────────────
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-in-production";

function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No autenticado" });
  }
  try {
    req.user = jwt.verify(auth.slice(7), JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Sesion expirada, vuelve a ingresar" });
  }
}

app.post("/api/login", (req, res) => {
  const { role, password, pin } = req.body;

  if (role === "admin") {
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword || password !== adminPassword) {
      return res.status(401).json({ error: "Contraseña incorrecta" });
    }
  } else if (role === "mesero") {
    const meseroPIN = process.env.MESERO_PIN || "1234";
    if (pin !== meseroPIN) {
      return res.status(401).json({ error: "PIN incorrecto" });
    }
  } else {
    return res.status(400).json({ error: "Rol invalido" });
  }

  const token = jwt.sign({ role }, JWT_SECRET, { expiresIn: "30d" });
  res.json({ token, role });
});

// All routes below require a valid JWT
app.use("/api", requireAuth);

// ── Full state helper ─────────────────────────────────────────────────────────
async function getFullState() {
  const [
    settingsRes,
    tablesRes,
    productsRes,
    customersRes,
    ordersRes,
    movementsRes,
    inventoryRes,
    staffRes,
    kitchenRes,
  ] = await Promise.all([
    pool.query("SELECT key, value FROM settings"),
    pool.query("SELECT * FROM restaurant_tables ORDER BY name"),
    pool.query("SELECT * FROM products ORDER BY category, name"),
    pool.query("SELECT * FROM customers ORDER BY name"),
    pool.query("SELECT * FROM orders ORDER BY created_at DESC"),
    pool.query("SELECT * FROM movements ORDER BY id DESC LIMIT 20"),
    pool.query("SELECT * FROM inventory ORDER BY name"),
    pool.query("SELECT * FROM staff ORDER BY id"),
    pool.query("SELECT * FROM kitchen_orders"),
  ]);

  const account = {};
  for (const row of settingsRes.rows) {
    account[row.key] =
      row.value === "true" ? true : row.value === "false" ? false : row.value;
  }

  const orders = ordersRes.rows.map((o) => ({
    id:            o.id,
    tableName:     o.table_name,
    orderType:     o.order_type,
    status:        o.status,
    total:         o.total,
    paymentMethod: o.payment_method,
    items:         o.items,
    createdAt:     o.created_at,
  }));

  const kitchen = { "Por preparar": [], "En preparacion": [], "Listo": [] };
  for (const row of kitchenRes.rows) {
    if (!kitchen[row.column_name]) kitchen[row.column_name] = [];
    kitchen[row.column_name].push({
      id:    row.id,
      table: row.table_name,
      time:  row.time_label,
      items: row.items,
    });
  }

  return {
    account,
    tables:         tablesRes.rows,
    products:       productsRes.rows,
    customers:      customersRes.rows,
    orders,
    movements:      movementsRes.rows,
    inventory:      inventoryRes.rows,
    staff:          staffRes.rows,
    kitchen,
    sauces:         ["BBQ Original", "BBQ Habanero", "Jack Daniels Acanelado", "Bufalo"],
    paymentMethods: ["Efectivo", "Transferencia", "Tarjeta"],
  };
}

// ── API Routes ────────────────────────────────────────────────────────────────
app.get("/api/state", async (req, res) => {
  try {
    res.json(await getFullState());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/shift", async (req, res) => {
  const { rows } = await pool.query("SELECT value FROM settings WHERE key = 'shiftOpen'");
  const next = rows[0].value === "true" ? "false" : "true";
  await pool.query("UPDATE settings SET value = $1 WHERE key = 'shiftOpen'", [next]);
  res.json({ shiftOpen: next === "true" });
});

app.put("/api/tables/:name", async (req, res) => {
  const { state, total, status } = req.body;
  await pool.query(
    "UPDATE restaurant_tables SET state = $1, total = $2, status = $3 WHERE name = $4",
    [state, total, status, req.params.name]
  );
  res.json({ ok: true });
});

app.post("/api/kitchen", async (req, res) => {
  const { id, table, time, items } = req.body;
  await pool.query(
    "INSERT INTO kitchen_orders (id, column_name, table_name, time_label, items) VALUES ($1, 'Por preparar', $2, $3, $4)",
    [id, table, time || "0 min", JSON.stringify(items)]
  );
  res.json({ ok: true });
});

app.delete("/api/kitchen/:id", async (req, res) => {
  await pool.query("DELETE FROM kitchen_orders WHERE id = $1", [req.params.id]);
  res.json({ ok: true });
});

app.post("/api/orders", async (req, res) => {
  const { id, tableName, orderType, status, total, paymentMethod, items, createdAt } = req.body;
  await pool.query(
    "INSERT INTO orders (id, table_name, order_type, status, total, payment_method, items, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
    [id, tableName, orderType, status, total, paymentMethod, JSON.stringify(items), createdAt]
  );
  res.json({ ok: true });
});

app.post("/api/customers", async (req, res) => {
  const { name, phone, preference } = req.body;
  const { rows } = await pool.query(
    "INSERT INTO customers (name, phone, preference, visits, points) VALUES ($1,$2,$3,1,0) RETURNING id",
    [name, phone || "", preference || ""]
  );
  res.json({ id: rows[0].id });
});

app.post("/api/products", async (req, res) => {
  const { name, category, price, tags } = req.body;
  const { rows } = await pool.query(
    "INSERT INTO products (name, category, price, tags) VALUES ($1,$2,$3,$4) RETURNING id",
    [name, category, price, JSON.stringify(tags || ["Nuevo"])]
  );
  res.json({ id: rows[0].id });
});

app.put("/api/products/reset", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM products");
    for (const p of seed.products) {
      await client.query(
        "INSERT INTO products (name, category, price, tags) VALUES ($1,$2,$3,$4)",
        [p.name, p.category, p.price, JSON.stringify(p.tags)]
      );
    }
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.post("/api/inventory/restock/:name", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM inventory WHERE name = $1", [req.params.name]);
  if (!rows.length) return res.status(404).json({ error: "No encontrado" });
  await pool.query("UPDATE inventory SET current = target WHERE name = $1", [req.params.name]);
  res.json({ ok: true });
});

app.post("/api/movements", async (req, res) => {
  const { label, amount, method } = req.body;
  await pool.query("INSERT INTO movements (label, amount, method) VALUES ($1,$2,$3)", [label, amount, method || ""]);
  res.json({ ok: true });
});

// ── Start ─────────────────────────────────────────────────────────────────────
async function start() {
  try {
    await initSchema();
    await seedIfEmpty();
    app.listen(port, "0.0.0.0", () => {
      console.log(`\nMr Ribs CRM listo en http://localhost:${port}`);
      console.log(`Red local: http://<TU-IP>:${port}\n`);
    });
  } catch (err) {
    console.error("Error al iniciar el servidor:", err);
    process.exit(1);
  }
}

start();
