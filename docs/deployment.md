# BookClub Deployment

## Infrastructure

BookClub is deployed using three managed services:

| Service | Platform | Responsibility |
|---|---|---|
| Frontend | Vercel | React and Vite application |
| Backend | Railway | ASP.NET Core 10 REST API |
| Database | Neon | PostgreSQL |

## Architecture

Browser -> Vercel -> Railway API -> Neon PostgreSQL

API requests are proxied through Vercel to maintain
same-origin authentication and avoid cross-origin cookie issues.

## Frontend deployment

Vercel configuration:

- Framework: Vite
- Root directory: frontend
- Build command: npm run build
- Output directory: dist
- Production branch: main

The vercel.json configuration provides API rewrites
and React Router navigation support.

Development and production environment settings are
maintained separately.

## Backend deployment

Railway configuration:

- Root directory: /backend/BookClub.Api
- Production branch: main
- Builder: Railpack
- Port: 8080
- Region: EU West
- Replicas: 1
- Serverless: Disabled
- Health check endpoint: /health

The health check endpoint verifies database connectivity.

## Environment variables

Configure the following variables in Railway:

| Variable | Value |
|---|---|
| ASPNETCORE_ENVIRONMENT | Production |
| ASPNETCORE_URLS | http://0.0.0.0:8080 |
| ASPNETCORE_FORWARDEDHEADERS_ENABLED | true |
| PORT | 8080 |
| ConnectionStrings__ConnectionString | Neon connection string |
| DataProtection__KeyPath | /data/dataprotection-keys |

Database credentials must never be committed to Git
or exposed through frontend environment variables.

## Database migrations

Production uses PostgreSQL hosted by Neon.

Development and production databases should remain isolated.

Pending EF Core migrations are applied automatically during API startup.
A migration failure prevents successful startup. Verify the target database,
review schema changes before deployment, and inspect startup logs and `/health`
after the deployment.

## Authentication and security

- HTTPS-only authentication cookies.
- CSRF protection for state-changing requests.
- SameSite=Lax cookies in production.
- Same-origin API communication through Vercel.
- Restricted production forwarded-header processing.
- Dependency vulnerability auditing.

Forwarded-header processing relies on Railway's managed
proxy and network isolation.

## Real-time discussions

The frontend connects to `/api/hubs/book-club-discussions` through the same Vercel API proxy. The hub uses authenticated cookies and SignalR long polling; comment content is never broadcast by the hub. Each member retrieves comments through the spoiler-filtered REST API.

The production frontend origin is allowlisted by the API. Additional trusted origins can be configured through `DiscussionRealtime__AllowedOrigins__0` and subsequent indexed settings. Keep the list restricted to trusted deployments. Preview deployments may require explicit allowlisting.

Verify the real-time flow using two separate test accounts: comment delivery, typing indicators, reconnection, membership isolation and spoiler filtering. Do not rely solely on a successful build to verify the proxy behavior.

## Persistent storage

A Railway volume is mounted at /data.

ASP.NET Core Data Protection keys are stored in
/data/dataprotection-keys to preserve authentication
sessions across deployments.

This configuration is intended for a single backend replica.
The keys are not encrypted separately at the application level.

## Continuous deployment

Vercel and Railway are connected to the GitHub repository.

Production deployments use the main branch.
Vercel also supports preview deployments for feature branches.

Preview deployments currently use the production API.
Use test accounts and avoid destructive database operations.

## Deployment verification

After deploying, verify:

- Backend health check.
- Book search.
- User registration and login.
- Authentication persistence after page reload.
- Personal library operations.
- Reading progress updates.
- Book club functionality.
- Authentication persistence after backend redeployment.
- Logout.

## Known limitations

- Automatic startup migrations require a valid database connection and migration permissions.
- Persistent volume deployments may cause brief downtime.
- Backend scaling requires a shared Data Protection key store and a SignalR scale-out strategy; the current configuration uses one backend replica.
- Production runtime versions must be monitored for security updates.
