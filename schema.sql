CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en' CHECK(locale IN ('en','ru')),
  created INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE TABLE IF NOT EXISTS workspaces(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency IN ('USD','EUR','GBP','RUB','KZT','AED')),
  template TEXT NOT NULL DEFAULT 'blank',
  stages_json TEXT NOT NULL,
  fields_json TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'trial',
  sub_status TEXT NOT NULL DEFAULT 'trialing',
  intake_token TEXT,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE UNIQUE INDEX IF NOT EXISTS workspaces_by_intake ON workspaces(intake_token) WHERE intake_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS memberships(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('Owner','Editor','Viewer')),
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  UNIQUE(workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS memberships_by_user ON memberships(user_id);

CREATE TABLE IF NOT EXISTS invites(
  token_hash TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('Editor','Viewer')),
  expires INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS invites_by_workspace ON invites(workspace_id);

CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS accounts(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  health INTEGER CHECK(health BETWEEN 0 AND 100),
  notes TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}',
  source TEXT NOT NULL,
  assignee TEXT,
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS accounts_by_ws ON accounts(workspace_id, updated);

CREATE TABLE IF NOT EXISTS payments(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  account TEXT,
  deal TEXT,
  cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  day TEXT NOT NULL,
  source TEXT NOT NULL,
  memo TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS payment_days ON payments(workspace_id, day);

CREATE TABLE IF NOT EXISTS rules(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  event TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  threshold INTEGER NOT NULL,
  action TEXT NOT NULL,
  review INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS rules_by_ws ON rules(workspace_id);

CREATE TABLE IF NOT EXISTS jobs(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  actor TEXT DEFAULT '',
  started INTEGER
);
CREATE INDEX IF NOT EXISTS job_status ON jobs(workspace_id, status, created);

CREATE TABLE IF NOT EXISTS tasks(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'Open',
  assignee TEXT,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS tasks_by_ws ON tasks(workspace_id, status, created);

CREATE TABLE IF NOT EXISTS reports(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  content TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS reports_by_ws ON reports(workspace_id, created);

CREATE TABLE IF NOT EXISTS chats(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  member TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS chats_by_ws ON chats(workspace_id, member, created);

CREATE TABLE IF NOT EXISTS config(
  workspace_id TEXT PRIMARY KEY,
  weekly INTEGER DEFAULT 0,
  sync INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS quota(
  bucket TEXT PRIMARY KEY,
  n INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS deals(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  account TEXT,
  name TEXT NOT NULL,
  cents INTEGER NOT NULL,
  stage TEXT NOT NULL,
  close_day TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '{}',
  assignee TEXT,
  lost_reason TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL DEFAULT(unixepoch()),
  updated INTEGER NOT NULL DEFAULT(unixepoch()),
  closed_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS deals_by_ws ON deals(workspace_id, close_day);

CREATE TABLE IF NOT EXISTS contacts(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  account TEXT NOT NULL,
  name TEXT NOT NULL,
  position TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS contacts_by_account ON contacts(workspace_id, account);

CREATE TABLE IF NOT EXISTS activity(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  account TEXT NOT NULL,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  author TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE INDEX IF NOT EXISTS activity_by_account ON activity(workspace_id, account, created);

CREATE TABLE IF NOT EXISTS followups(
  task TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  account TEXT,
  due TEXT,
  priority TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS followups_by_ws ON followups(workspace_id, due);

CREATE TABLE IF NOT EXISTS auth_codes(
  phone TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  channel TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE TABLE IF NOT EXISTS webhook_events(
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT(unixepoch())
);

CREATE TRIGGER IF NOT EXISTS account_added AFTER INSERT ON accounts BEGIN
  INSERT INTO jobs(id,workspace_id,name,action,status)
  SELECT lower(hex(randomblob(16))),NEW.workspace_id,name||' · '||NEW.name,action,CASE WHEN review=1 THEN 'Pending' ELSE 'Queued' END
  FROM rules WHERE workspace_id=NEW.workspace_id AND active=1 AND event='Created' AND NEW.health<threshold;
END;

CREATE TRIGGER IF NOT EXISTS health_changed AFTER UPDATE OF health ON accounts BEGIN
  INSERT INTO jobs(id,workspace_id,name,action,status)
  SELECT lower(hex(randomblob(16))),NEW.workspace_id,name||' · '||NEW.name,action,CASE WHEN review=1 THEN 'Pending' ELSE 'Queued' END
  FROM rules WHERE workspace_id=NEW.workspace_id AND active=1 AND event='Decline' AND NEW.health<threshold AND (OLD.health>=threshold OR OLD.health IS NULL);
END;

CREATE TRIGGER IF NOT EXISTS account_unrated AFTER INSERT ON accounts WHEN NEW.health IS NULL BEGIN
  INSERT INTO jobs(id,workspace_id,name,action,status)
  SELECT lower(hex(randomblob(16))),NEW.workspace_id,name||' · '||NEW.name,action,CASE WHEN review=1 THEN 'Pending' ELSE 'Queued' END
  FROM rules WHERE workspace_id=NEW.workspace_id AND active=1 AND event='Created' AND threshold=101;
END;
