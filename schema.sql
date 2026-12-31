
CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, digest TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, member TEXT NOT NULL, expires INTEGER NOT NULL, digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, health INTEGER CHECK(health BETWEEN 0 AND 100), notes TEXT NOT NULL, source TEXT NOT NULL, updated INTEGER NOT NULL DEFAULT(unixepoch()), version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY, account TEXT, cents INTEGER NOT NULL, day TEXT NOT NULL, source TEXT NOT NULL, memo TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS payment_days ON payments(day);
CREATE TABLE IF NOT EXISTS rules(id TEXT PRIMARY KEY, name TEXT NOT NULL, event TEXT NOT NULL, threshold INTEGER NOT NULL, action TEXT NOT NULL, review INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, name TEXT NOT NULL, action TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()), actor TEXT DEFAULT '',started INTEGER);
CREATE INDEX IF NOT EXISTS job_status ON jobs(status,created);
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT DEFAULT 'Open', created INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, name TEXT NOT NULL, content TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, member TEXT NOT NULL, question TEXT NOT NULL, answer TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY, weekly INTEGER DEFAULT 0, sync INTEGER DEFAULT 0);
INSERT OR IGNORE INTO config(id) VALUES(1);
CREATE TABLE IF NOT EXISTS quota(bucket TEXT PRIMARY KEY, n INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS account_added AFTER INSERT ON accounts BEGIN
 INSERT INTO jobs(id,name,action,status) SELECT lower(hex(randomblob(16))),name||' · '||NEW.name,action,CASE WHEN review=1 THEN 'Pending' ELSE 'Queued' END FROM rules WHERE active=1 AND event='Created' AND NEW.health<threshold;
END;
CREATE TRIGGER IF NOT EXISTS health_changed AFTER UPDATE OF health ON accounts BEGIN
 INSERT INTO jobs(id,name,action,status) SELECT lower(hex(randomblob(16))),name||' · '||NEW.name,action,CASE WHEN review=1 THEN 'Pending' ELSE 'Queued' END FROM rules WHERE active=1 AND event='Decline' AND NEW.health<threshold AND (OLD.health>=threshold OR OLD.health IS NULL);
END;
CREATE TRIGGER IF NOT EXISTS account_unrated AFTER INSERT ON accounts WHEN NEW.health IS NULL BEGIN
 INSERT INTO jobs(id,name,action,status) SELECT lower(hex(randomblob(16))),name||' · '||NEW.name,action,CASE WHEN review=1 THEN 'Pending' ELSE 'Queued' END FROM rules WHERE active=1 AND event='Created' AND threshold=101;
END;

CREATE TABLE IF NOT EXISTS deals(id TEXT PRIMARY KEY,account TEXT,name TEXT NOT NULL,cents INTEGER NOT NULL,stage TEXT NOT NULL,close_day TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,account TEXT NOT NULL,name TEXT NOT NULL,position TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS contacts_by_account ON contacts(account);
CREATE TABLE IF NOT EXISTS activity(id TEXT PRIMARY KEY,account TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,author TEXT NOT NULL,created INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE INDEX IF NOT EXISTS activity_by_account ON activity(account,created);
CREATE TABLE IF NOT EXISTS followups(task TEXT PRIMARY KEY,account TEXT,due TEXT,priority TEXT NOT NULL);
