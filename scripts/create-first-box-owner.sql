\set ON_ERROR_STOP on
\getenv owner_email CTOSFIT_OWNER_EMAIL
\getenv bcrypt_hash CTOSFIT_OWNER_BCRYPT_HASH

-- Run through create-first-box-owner.sh. The wrapper supplies an email and a
-- BCrypt hash through the process environment; no credential is stored here.
BEGIN;
LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE;

SELECT 1 / CASE
    WHEN :'owner_email' = lower(trim(:'owner_email'))
        AND length(:'owner_email') BETWEEN 3 AND 320
        AND :'owner_email' LIKE '%@%'
        AND :'owner_email' !~ '[[:space:]]'
        AND :'bcrypt_hash' ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$'
    THEN 1 ELSE 0 END AS valid_input;

INSERT INTO users (id, email, display_name, password_hash, roles)
SELECT gen_random_uuid()::text, :'owner_email', 'Administrator',
       '{bcrypt}' || :'bcrypt_hash', 'BOX_OWNER'
WHERE NOT EXISTS (SELECT 1 FROM users);

COMMIT;
