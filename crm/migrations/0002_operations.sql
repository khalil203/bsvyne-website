PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS proposals(
 id TEXT PRIMARY KEY,
 quote_number TEXT NOT NULL UNIQUE,
 client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
 project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
 title TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN('draft','sent','accepted','rejected','expired')),
 currency TEXT NOT NULL DEFAULT 'THB',
 subtotal REAL NOT NULL DEFAULT 0 CHECK(subtotal>=0),
 tax REAL NOT NULL DEFAULT 0 CHECK(tax>=0),
 total REAL NOT NULL DEFAULT 0 CHECK(total>=0),
 valid_until TEXT,
 notes TEXT,
 created_by TEXT NOT NULL REFERENCES profiles(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS campaigns(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
 platform TEXT NOT NULL DEFAULT 'Other',
 objective TEXT,
 status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN('planned','active','paused','completed','cancelled')),
 budget REAL NOT NULL DEFAULT 0 CHECK(budget>=0),
 start_date TEXT,
 end_date TEXT,
 notes TEXT,
 created_by TEXT NOT NULL REFERENCES profiles(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS documents(
 id TEXT PRIMARY KEY,
 title TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT 'general',
 client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
 project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
 file_url TEXT NOT NULL,
 mime_type TEXT,
 notes TEXT,
 created_by TEXT NOT NULL REFERENCES profiles(id),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status,start_date);
CREATE INDEX IF NOT EXISTS idx_documents_client ON documents(client_id,created_at DESC);
