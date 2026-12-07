-- The admin log is append-only (architecture sketch, decision 0036): rows can be added, never changed or removed.
-- Deployments also grant the app's database user INSERT and SELECT only on this table; this trigger holds even for
-- users with wider rights.
CREATE FUNCTION admin_log_refuse_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_log is append-only: % refused', TG_OP;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER admin_log_append_only
  BEFORE UPDATE OR DELETE ON admin_log
  FOR EACH ROW EXECUTE FUNCTION admin_log_refuse_change();
--> statement-breakpoint
CREATE TRIGGER admin_log_no_truncate
  BEFORE TRUNCATE ON admin_log
  FOR EACH STATEMENT EXECUTE FUNCTION admin_log_refuse_change();
