## Summary

<!-- Briefly describe what this PR changes and why. -->

## Related Issue

<!-- Link any related issue, e.g. Fixes #123 -->

## Type of Change

- [ ] Bug fix
- [ ] New feature
- [ ] UI / accessibility improvement
- [ ] Database migration / RLS / RPC change (`supabase/migrations/`)
- [ ] Documentation / SEO / open-source tooling

## Verification Checklist

- [ ] `npm run typecheck` passes
- [ ] `npm run lint` passes (no new warnings or errors)
- [ ] `npm run build` succeeds
- [ ] If `supabase/migrations/` changed: regenerated `supabase/setup.sql` via `npm run db:bundle`
- [ ] If SQL changed: `npm run test:db` passes (or explain why not run)
- [ ] Preserved YouTube IFrame policy (no overlays on video, >= 200 px height while playing)
