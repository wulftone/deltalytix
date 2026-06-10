-- Seed lifetime Plus subscription for trevor.bortins@gmail.com
INSERT INTO "public"."Subscription" ("id", "email", "plan", "userId", "endDate", "status", "interval")
VALUES ('61ba9076-67a3-4d8a-92b7-8c4e9f9ad88e', 'trevor.bortins@gmail.com', 'Plus', '61ba9076-67a3-4d8a-92b7-8c4e9f9ad88e', '2099-12-31'::date, 'ACTIVE', 'lifetime')
ON CONFLICT ("email") DO UPDATE SET
  "plan" = EXCLUDED."plan",
  "userId" = EXCLUDED."userId",
  "endDate" = EXCLUDED."endDate",
  "status" = EXCLUDED."status",
  "interval" = EXCLUDED."interval";
