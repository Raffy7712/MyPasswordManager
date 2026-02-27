const Database = require('better-sqlite3');
const argon2 = require('argon2');
const path = require('path');
const fs = require('fs');

const dbDir = path.join(__dirname, 'db');
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir);

const db = new Database(path.join(dbDir, 'database.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS passwords (
    id          TEXT PRIMARY KEY,
    service     TEXT NOT NULL,
    username    TEXT NOT NULL,
    password    TEXT NOT NULL,
    category    TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    notes       TEXT DEFAULT ''
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS master_account (
    id         INTEGER PRIMARY KEY CHECK (id = 1),
    password   TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`);

// Helpers
const toRoman = (month) => {
  const romans = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
  return romans[month - 1];
};

const generateId = () => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const roman = toRoman(month);

  const row = db.prepare(`
    SELECT COUNT(*) as count FROM passwords
    WHERE id LIKE ?
  `).get(`PW.%.${roman}.${year}`);

  const sequence = String((row.count) + 1).padStart(3, '0');
  return `PW.${sequence}.${roman}.${year}`;
};

const formatDate = (date = new Date()) => {
  return date.toLocaleDateString('id-ID', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  });
};

const isDuplicate = (service, username, password, excludeId = null) => {
  const query = excludeId
    ? db.prepare(`
        SELECT 1 FROM passwords
        WHERE LOWER(service) = LOWER(?) AND username = ? AND password = ? AND id != ?
      `).get(service, username, password, excludeId)
    : db.prepare(`
        SELECT 1 FROM passwords
        WHERE LOWER(service) = LOWER(?) AND username = ? AND password = ?
      `).get(service, username, password);

  return !!query;
};

const isIdExists = (id) => {
  const row = db.prepare(`SELECT 1 FROM passwords WHERE id = ?`).get(id);
  return !!row;
};

const resequenceIds = () => {
  const rows = db.prepare(`SELECT id FROM passwords ORDER BY id ASC`).all();

  // Ambil semua period unik dari JS, bukan SQL
  const groups = [...new Set(rows.map(row => {
    const parts = row.id.split('.');
    return `${parts[2]}.${parts[3]}`; // contoh: "I.2025"
  }))];

  const update = db.prepare(`UPDATE passwords SET id = ? WHERE id = ?`);

  const resequence = db.transaction(() => {
    groups.forEach(period => {
      const periodRows = db.prepare(`
        SELECT id FROM passwords
        WHERE id LIKE ?
        ORDER BY id ASC
      `).all(`PW.%.${period}`);

      periodRows.forEach((row, index) => {
        const newId = `PW.${String(index + 1).padStart(3, '0')}.${period}`;
        if (row.id !== newId) {
          update.run(newId, row.id);
        }
      });
    });
  });

  resequence();
};

// CRUD
const insertPassword = (service, username, password, category, notes = '') => {
  if (isDuplicate(service, username, password)) {
    return { success: false, message: `Duplicate: "${service}" with the same username & password already exists` };
  }

  const id = generateId();

  if (isIdExists(id)) {
    return { success: false, message: `ID ${id} already exists, try again` };
  }

  const now = formatDate();
  db.prepare(`
    INSERT INTO passwords (id, service, username, password, category, created_at, updated_at, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, service, username, password, category, now, now, notes);

  return { success: true, message: `Inserted: ${id}`, data: { id, service, credentials: { username, password }, category, createdAt: now, updatedAt: now, notes } };
};

const getPasswords = (id = null) => {
  if (id) {
    const row = db.prepare(`SELECT * FROM passwords WHERE id = ?`).get(id);
    if (!row) return { success: false, message: `ID ${id} not found` };
    return { success: true, data: formatRow(row) };
  }

  const rows = db.prepare(`SELECT * FROM passwords`).all();
  return { success: true, data: rows.map(formatRow) };
};

const updatePassword = (id, updates = {}) => {
  const existing = db.prepare(`SELECT * FROM passwords WHERE id = ?`).get(id);
  if (!existing) return { success: false, message: `ID ${id} not found` };

  const mergedUsername = updates.username ?? existing.username;
  const mergedPassword = updates.password ?? existing.password;
  const mergedService  = updates.service  ?? existing.service;

  if (isDuplicate(mergedService, mergedUsername, mergedPassword, id)) {
    return { success: false, message: 'Duplicate: the same data already exists in another entry' };
  }

  const now = formatDate();
  db.prepare(`
    UPDATE passwords SET
      service    = ?,
      username   = ?,
      password   = ?,
      category   = ?,
      notes      = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    mergedService,
    mergedUsername,
    mergedPassword,
    updates.category ?? existing.category,
    updates.notes    ?? existing.notes,
    now,
    id
  );

  return { success: true, message: `Updated: ${id}`, data: getPasswords(id).data };
};

const deletePassword = (id) => {
  const existing = db.prepare(`SELECT 1 FROM passwords WHERE id = ?`).get(id);
  if (!existing) return { success: false, message: `ID ${id} not found` };

  db.prepare(`DELETE FROM passwords WHERE id = ?`).run(id);
  resequenceIds();
  return { success: true, message: `Deleted: ${id}` };
};

const formatRow = (row) => ({
  id: row.id,
  service: row.service,
  credentials: {
    username: row.username,
    password: row.password
  },
  category: row.category,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  notes: row.notes
});

// Master Password
const setMasterPassword = async (password) => {
  const existing = db.prepare(`SELECT 1 FROM master_account WHERE id = 1`).get();
  if (existing) return { success: false, message: 'Master password already exists, use updateMasterPassword' };

  const hashed = await argon2.hash(password);
  const now = formatDate();
  db.prepare(`
    INSERT INTO master_account (id, password, created_at, updated_at)
    VALUES (1, ?, ?, ?)
  `).run(hashed, now, now);

  return { success: true, message: 'Master password created successfully' };
};

const verifyMasterPassword = async (password) => {
  const row = db.prepare(`SELECT password FROM master_account WHERE id = 1`).get();
  if (!row) return false;

  try {
    return await argon2.verify(row.password, password);
  } catch {
    return false;
  }
};

const updateMasterPassword = async (oldPassword, newPassword) => {
  const isValid = await verifyMasterPassword(oldPassword);
  if (!isValid) return { success: false, message: 'Old password is incorrect' };

  const hashed = await argon2.hash(newPassword);
  const now = formatDate();
  db.prepare(`
    UPDATE master_account SET password = ?, updated_at = ? WHERE id = 1
  `).run(hashed, now);

  return { success: true, message: 'Master password updated successfully' };
};

const hasMasterPassword = () => {
  const row = db.prepare(`SELECT 1 FROM master_account WHERE id = 1`).get();
  return !!row;
};

module.exports = {
  insertPassword,
  getPasswords,
  updatePassword,
  deletePassword,
  setMasterPassword,
  verifyMasterPassword,
  updateMasterPassword,
  hasMasterPassword
};