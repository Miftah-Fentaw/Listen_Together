# Security Policy

## Overview

**VibeShare — Listen Together** (`https://vibestogether.vercel.app/`) is designed around a Postgres-first security model:

- **Anonymous sessions only:** Users authenticate via Supabase Anonymous Auth; no emails, passwords, or PII are collected.
- **Server-enforced authorization:** All privileged mutations (`create_room`, `join_room`, `update_playback`, `queue_*`, `participant_action`, `update_room`, `rotate_invite`, `close_room`) run inside `SECURITY DEFINER` Postgres RPCs that check `auth.uid()` under row locks.
- **Private room & invite code protection:** Private rooms are hidden by RLS, and 8-character invite codes are stored only as HMAC-SHA256 digests keyed with a Supabase Vault secret (`invite_code_pepper`), protected by per-user and per-IP brute-force lockouts.
- **Private Realtime channels:** Room channels enforce Realtime Authorization so only active room members can subscribe, and clients can publish Presence only (never Broadcasts).

## Supported Versions

Security fixes are applied to the `main` branch and deployed directly to `https://vibestogether.vercel.app/`.

| Branch | Supported |
| :--- | :--- |
| `main` | ✅ Yes |
| Older commits / forks | ❌ No |

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

If you discover a security issue (such as an RLS bypass, RPC privilege escalation, invite-code enumeration, rate-limit bypass, or XSS):

1. Use **GitHub Private Vulnerability Reporting** (`Security → Advisories → Report a vulnerability`) on [Miftah-Fentaw/Listen_Together](https://github.com/Miftah-Fentaw/Listen_Together/security/advisories/new) if enabled, **or**
2. Contact the maintainer directly via `miftahfentawdev@gmail.com` with `[SECURITY] VibeShare` in the subject line.

Please include:
- A clear description of the vulnerability and potential impact
- Steps to reproduce or a minimal proof of concept
- Any suggested remediation (optional)

### Scope & Guidelines

- Test against your own local/forked Supabase instance whenever possible rather than disrupting live rooms on `https://vibestogether.vercel.app/`.
- Do not perform denial-of-service floods or automated abuse against the live deployment or third-party YouTube/Supabase infrastructure.
- We aim to acknowledge reports within **72 hours** and keep you informed as a fix is prepared and released.
