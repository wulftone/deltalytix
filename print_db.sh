docker compose exec db bash -c "
psql -U devuser -d deltalytix_dev -t -c \"SELECT tablename FROM pg_tables WHERE schemaname = 'public'\" | while read t; do
  echo \"=== \$t ===\"
  psql -U devuser -d deltalytix_dev -c \"SELECT * FROM \\\"\$t\\\" LIMIT 3;\"
done
"
