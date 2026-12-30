import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.resolve(__dirname, 'game.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Automatic schema initialization for WoT-style progression
db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nickname TEXT NOT NULL UNIQUE COLLATE NOCASE,
    xp INTEGER NOT NULL DEFAULT 300,
    silver INTEGER NOT NULL DEFAULT 6000,
    selected_tank TEXT NOT NULL DEFAULT 't26',
    battles INTEGER NOT NULL DEFAULT 0,
    kills INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tank_upgrades (
    player_id INTEGER NOT NULL,
    tank_id TEXT NOT NULL,
    turret_level INTEGER NOT NULL DEFAULT 1,
    engine_level INTEGER NOT NULL DEFAULT 1,
    chassis_level INTEGER NOT NULL DEFAULT 1,
    camo TEXT NOT NULL DEFAULT '4bo',
    owned_camos TEXT NOT NULL DEFAULT '["4bo"]',
    PRIMARY KEY (player_id, tank_id),
    FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
  );
`);

export const STARTER_TANKS = ['t26', 'bt5'];

export function isValidTankId(raw) {
  return raw === 't26' || raw === 'bt5';
}

export const UPGRADE_CATALOG = {
  t26: {
    turret: {
      2: { name: 'Т-26 обр. 1938 г. (коническая с антенной)', xpCost: 220, silverCost: 2400 },
    },
    engine: {
      2: { name: 'ГАЗ-Т26М (95 л.с. форсированный)', xpCost: 160, silverCost: 1800 },
    },
    chassis: {
      2: { name: 'Т-26М (усиленная листовая рессора)', xpCost: 140, silverCost: 1500 },
    },
  },
  bt5: {
    turret: {
      2: { name: 'БТ-5 (командирская с поручневой антенной)', xpCost: 240, silverCost: 2600 },
    },
    engine: {
      2: { name: 'М-5 форсированный (450 л.с., +10% тяги)', xpCost: 170, silverCost: 1900 },
    },
    chassis: {
      2: { name: 'Подвеска Кристи (усиленная, +20% поворот)', xpCost: 150, silverCost: 1600 },
    },
  },
};

export const CAMO_CATALOG = {
  '4bo': { name: '4БО Защитный', silverCost: 0 },
  winter: { name: 'Зимний (смываемый)', silverCost: 1200 },
  summer: { name: 'Летний двухцветный', silverCost: 1800 },
};

const stmtGetPlayer = db.prepare(`SELECT * FROM players WHERE nickname = ?`);
const stmtGetPlayerById = db.prepare(`SELECT * FROM players WHERE id = ?`);
const stmtInsertPlayer = db.prepare(`
  INSERT INTO players (nickname, xp, silver, selected_tank)
  VALUES (?, 300, 6000, 't26')
`);
const stmtGetUpgrade = db.prepare(`
  SELECT * FROM tank_upgrades WHERE player_id = ? AND tank_id = ?
`);
const stmtInsertUpgrade = db.prepare(`
  INSERT OR IGNORE INTO tank_upgrades (player_id, tank_id, turret_level, engine_level, chassis_level, camo, owned_camos)
  VALUES (?, ?, 1, 1, 1, '4bo', '["4bo"]')
`);
const stmtAddRewards = db.prepare(`
  UPDATE players
  SET xp = xp + ?,
      silver = silver + ?,
      battles = battles + ?,
      kills = kills + ?,
      updated_at = datetime('now')
  WHERE id = ?
`);
const stmtSpend = db.prepare(`
  UPDATE players
  SET xp = xp - ?, silver = silver - ?, updated_at = datetime('now')
  WHERE id = ? AND xp >= ? AND silver >= ?
`);
const stmtSetTurret = db.prepare(`
  UPDATE tank_upgrades SET turret_level = ? WHERE player_id = ? AND tank_id = ?
`);
const stmtSetEngine = db.prepare(`
  UPDATE tank_upgrades SET engine_level = ? WHERE player_id = ? AND tank_id = ?
`);
const stmtSetChassis = db.prepare(`
  UPDATE tank_upgrades SET chassis_level = ? WHERE player_id = ? AND tank_id = ?
`);
const stmtSetCamo = db.prepare(`
  UPDATE tank_upgrades SET camo = ?, owned_camos = ? WHERE player_id = ? AND tank_id = ?
`);
const stmtSetSelectedTank = db.prepare(`
  UPDATE players SET selected_tank = ?, updated_at = datetime('now') WHERE id = ?
`);

// Auto-grant BT-5 as a second default starter tank for ALL existing players in game.db
db.exec(`
  INSERT OR IGNORE INTO tank_upgrades (player_id, tank_id, turret_level, engine_level, chassis_level, camo, owned_camos)
  SELECT id, 't26', 1, 1, 1, '4bo', '["4bo"]' FROM players;
  INSERT OR IGNORE INTO tank_upgrades (player_id, tank_id, turret_level, engine_level, chassis_level, camo, owned_camos)
  SELECT id, 'bt5', 1, 1, 1, '4bo', '["4bo"]' FROM players;
`);

export function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[^\p{L}\p{N}_\- ]/gu, '')
    .replace(/\s+/g, ' ')
    .slice(0, 20);
}

function formatUpgrade(upgrade) {
  let ownedCamos = ['4bo'];
  try {
    const parsed = JSON.parse(upgrade.owned_camos || '["4bo"]');
    if (Array.isArray(parsed)) ownedCamos = parsed;
  } catch {
    ownedCamos = ['4bo'];
  }
  return {
    tankId: upgrade.tank_id,
    turretLevel: upgrade.turret_level,
    engineLevel: upgrade.engine_level,
    chassisLevel: upgrade.chassis_level,
    camo: upgrade.camo,
    ownedCamos,
  };
}

function ensureStarterTanks(playerId) {
  for (const tid of STARTER_TANKS) {
    stmtInsertUpgrade.run(playerId, tid);
  }
}

function loadProfileWithAllTanks(player) {
  ensureStarterTanks(player.id);
  const selectedTank = isValidTankId(player.selected_tank) ? player.selected_tank : 't26';
  const upgradesByTank = {};
  for (const tid of STARTER_TANKS) {
    const row = stmtGetUpgrade.get(player.id, tid);
    upgradesByTank[tid] = formatUpgrade(row);
  }
  return {
    id: player.id,
    nickname: player.nickname,
    xp: player.xp,
    silver: player.silver,
    selectedTank,
    ownedTanks: [...STARTER_TANKS],
    battles: player.battles,
    kills: player.kills,
    upgrades: upgradesByTank[selectedTank],
    upgradesByTank,
  };
}

export function getOrCreatePlayer(rawNickname) {
  const nickname = sanitizeNickname(rawNickname);
  if (nickname.length < 2) {
    throw new Error('Позывной должен содержать от 2 до 20 символов.');
  }

  let player = stmtGetPlayer.get(nickname);
  if (!player) {
    const info = stmtInsertPlayer.run(nickname);
    player = stmtGetPlayerById.get(info.lastInsertRowid);
  }
  return loadProfileWithAllTanks(player);
}

export function getPlayerProfileById(playerId) {
  const id = Number(playerId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const player = stmtGetPlayerById.get(id);
  if (!player) return null;
  return loadProfileWithAllTanks(player);
}

export function selectTank(playerId, tankId) {
  const id = Number(playerId);
  if (!Number.isInteger(id) || id <= 0) throw new Error('Некорректный ID игрока.');
  const tid = String(tankId || 't26');
  if (!isValidTankId(tid)) throw new Error('Неизвестная машина.');
  const player = stmtGetPlayerById.get(id);
  if (!player) throw new Error('Игрок не найден.');
  stmtSetSelectedTank.run(tid, id);
  return loadProfileWithAllTanks(stmtGetPlayerById.get(id));
}

const purchaseUpgradeTx = db.transaction((playerId, tankId, slot) => {
  const player = stmtGetPlayerById.get(playerId);
  if (!player) throw new Error('Игрок не найден.');
  if (!isValidTankId(tankId)) throw new Error('Техника пока недоступна для исследования.');
  ensureStarterTanks(player.id);
  const upgrade = stmtGetUpgrade.get(player.id, tankId);

  const slotKey = slot === 'turret' ? 'turret_level' : slot === 'engine' ? 'engine_level' : slot === 'chassis' ? 'chassis_level' : null;
  if (!slotKey) throw new Error('Некорректный модуль.');

  const currentLevel = upgrade[slotKey];
  const nextLevel = currentLevel + 1;
  const item = UPGRADE_CATALOG[tankId]?.[slot]?.[nextLevel];
  if (!item) throw new Error('Модуль уже максимально улучшен.');

  const spendRes = stmtSpend.run(item.xpCost, item.silverCost, player.id, item.xpCost, item.silverCost);
  if (spendRes.changes === 0) {
    throw new Error(`Недостаточно ресурсов: нужно ${item.xpCost} опыта и ${item.silverCost} серебра.`);
  }

  if (slot === 'turret') stmtSetTurret.run(nextLevel, player.id, tankId);
  if (slot === 'engine') stmtSetEngine.run(nextLevel, player.id, tankId);
  if (slot === 'chassis') stmtSetChassis.run(nextLevel, player.id, tankId);

  return loadProfileWithAllTanks(stmtGetPlayerById.get(player.id));
});

export function purchaseUpgrade(playerId, tankId, slot) {
  return purchaseUpgradeTx(Number(playerId), String(tankId || 't26'), String(slot || ''));
}

const selectCamoTx = db.transaction((playerId, tankId, camoId) => {
  const player = stmtGetPlayerById.get(playerId);
  if (!player) throw new Error('Игрок не найден.');
  if (!isValidTankId(tankId)) throw new Error('Техника пока недоступна.');
  const camo = CAMO_CATALOG[camoId];
  if (!camo) throw new Error('Неизвестный камуфляж.');

  ensureStarterTanks(player.id);
  const upgrade = stmtGetUpgrade.get(player.id, tankId);
  let ownedCamos = ['4bo'];
  try {
    ownedCamos = JSON.parse(upgrade.owned_camos || '["4bo"]');
  } catch {
    ownedCamos = ['4bo'];
  }

  if (!ownedCamos.includes(camoId)) {
    const spendRes = stmtSpend.run(0, camo.silverCost, player.id, 0, camo.silverCost);
    if (spendRes.changes === 0) {
      throw new Error(`Недостаточно серебра: нужно ${camo.silverCost}.`);
    }
    ownedCamos.push(camoId);
  }

  stmtSetCamo.run(camoId, JSON.stringify(ownedCamos), player.id, tankId);
  return loadProfileWithAllTanks(stmtGetPlayerById.get(player.id));
});

export function purchaseOrEquipCamo(playerId, tankId, camoId) {
  return selectCamoTx(Number(playerId), String(tankId || 't26'), String(camoId || '4bo'));
}

export function awardBattleRewards(playerId, { xp = 0, silver = 0, isBattle = true, kills = 0 }) {
  const id = Number(playerId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const safeXp = Math.max(0, Math.min(800, Math.floor(Number(xp) || 0)));
  const safeSilver = Math.max(0, Math.min(6000, Math.floor(Number(silver) || 0)));
  const safeKills = Math.max(0, Math.min(12, Math.floor(Number(kills) || 0)));
  stmtAddRewards.run(safeXp, safeSilver, isBattle ? 1 : 0, safeKills, id);
  return getPlayerProfileById(id);
}

export function getLeaderboard(limit = 10) {
  const safeLimit = Math.max(1, Math.min(25, Math.floor(Number(limit) || 10)));
  return db
    .prepare(
      `SELECT nickname, xp, silver, battles, kills
       FROM players
       ORDER BY kills DESC, xp DESC
       LIMIT ?`
    )
    .all(safeLimit);
}

export default db;
