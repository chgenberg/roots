-- Språket kontot använder, så att mejl som någon annan utlöser (ett
-- godkännande, en utbetalning, ett jobb) kommer på mottagarens språk. Tomt
-- betyder svenska. Bara tillägg: kolumnen är nullable, så en äldre version av
-- koden kan köra mot samma databas. Befintliga konton får sitt språk nästa
-- gång de loggar in.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "locale" varchar(5);
