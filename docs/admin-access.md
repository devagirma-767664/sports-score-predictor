# Administrator access

The public score-prediction page does not require an account. Staff use the protected workspace at `/admin` with an administrator email and password.

## Create or rotate an administrator

Apply all database migrations first, then run:

```powershell
npm run admin:bootstrap -w @kickoff/api
```

The command waits for one JSON object on standard input. Enter the email, password, display name and role as a single line. Do not place the password in source code, `.env`, shell history or documentation.

The bootstrap workflow:

- validates the email and requires a password of at least 10 characters;
- stores only a scrypt password hash;
- creates the account or securely rotates the matching account;
- activates the account and revokes all of its existing sessions; and
- records a password-free audit event.

The supported roles are `admin` and `moderator`. Use `admin` for the initial operator.

## Production checklist

- Serve the public site and API only over HTTPS.
- Use a unique production password and rotate it if it is shared accidentally.
- Limit database and server access to authorized operators.
- Review the administrator audit log and revoke unused accounts.
- Keep the login rate limiter connected to production Redis.
