# AI_HANDOFF.md — Active Session Handoff

## Current Objective
Complete review/merge of PR #43 (`feat/rwd-graphics`), then either publish the accumulated `release-please` Release PR or begin Issue #34 (`feat: add export as PDF`).

## Current Status
`main` (`61e3ebb`) now includes merged fixes and features for Issue #36 (PR #39), Issue #37 (PR #41), and Issue #38 (PR #42). Branch `feat/rwd-graphics` (`c248570`) has PR #43 open on GitHub replacing generic branding with RealWorldDevelopers graphics. `make test` (27 backend xUnit tests, 10 frontend Vitest tests) and `npm run build` pass. Only GitHub Issue #34 (`feat: add export as PDF`) remains open. User data in `data/homelab-hub.db` is intact and untouched.

## Active Tasks
| Task | Status | Notes |
| :--- | :--- | :--- |
| **Work Stream 1: Test & Quality Suite** | Complete | xUnit backend suite (27 tests) and Vitest/RTL frontend suite (10 tests) wired to `make test`. |
| **Work Stream 2: CI/CD & Publishing** | Complete | `ci.yml`, `release.yml` (`release-please`), and `publish.yml` (GHCR multi-arch); `ci.yml` hardened with `permissions: contents: read`. |
| **Work Stream 3: Open Source & Contributor Readiness** | Complete | Merged via PR #26 (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `ROADMAP.md`). |
| **Work Stream 4: Community Growth & Adoption** | Closed (Moved) | Moved to a separate repository; closed here. |
| **Work Stream 5: Release Verification & Documentation** | Complete | Merged via PR #29 (`b495678`); docs synchronized and reviewed. |
| **Repository transfer & `v1.0.0` release** | Complete | Moved to `RealWorldDevelopers/RWD.Infrastructure.Diagram`, local `origin` updated, PR #24 merged (`v1.0.0` tagged). |
| **Security hardening & CodeQL ruleset** | Complete | PR #27 merged (`ci.yml` permissions, `Applications.tsx` URL scheme validation, non-root Compose docs); Terraform `github_repository_ruleset` applied on `main` (0 open alerts). |
| **Legacy file cleanup** | Complete | Removed `project-notes/` and duplicate root `settings.json` via PR #28 (`19e24e6`). |
| **Post-`1.0.0`: Transactional `/api/inventory/import` & API integration tests** | Complete | Wrapped `POST /api/inventory/import` in an EF Core transaction (`RollbackAsync(CancellationToken.None)`) and added 5 `WebApplicationFactory<Program>` tests on `feat/transactional-import-tests`. |
| **Run release & test/debug deployment** | Complete | Local container verified (`health`, SPA, `/api/hardware`, SQLite persistence) and stopped; `v1.0.1` released (PR #32) and published to GHCR with `v`-prefixed and unprefixed semver tags (PR #33). |
| **Issue #36: Fix download backup feature** | Complete | Added `.AsNoTracking()` to `GET /api/inventory/export` to prevent EF Core object-cycle `JsonException`, deferred `URL.revokeObjectURL` in `Settings.tsx`, and added `InventoryExportImport_WithRelatedEntities_PreservesAllTablesWithoutCycles`; merged via PR #39 (`e3acb4d`). |
| **Issue #37: UI to link networks to hardware, VMs, and apps** | Complete | Added `EntityNetworkLinks.tsx` (`NetworkBadges`, `EntityNetworkManager`), Members column & modal on `Networks.tsx`, inline network management on `Hardware.tsx`/`VirtualMachines.tsx`, and `networkMembers` edges on `Map.tsx`; merged via PR #41 (`5085fec`). |
| **Issue #38: Subnet IP list (used, reserved, available)** | Complete | Added self-contained IPv4 CIDR utility (`utils/cidr.ts`), `SubnetIpModal.tsx` with Used/Reserved/Available rows, filters, pagination, and quick-assign, plus updated `docs/user-guide.md` and `docs/architecture/frontend.md`; merged via PR #42 (`61e3ebb`). |
| **Use RWD graphics in place of generic ones** | In Progress | Copied `favicon.ico`, `rwd-globe.png`, and `rwd-header-dark.svg` into `src/Frontend/public/`, updated `index.html`, `Sidebar.tsx`, `index.css`, `Help.tsx`, and `Sidebar.test.tsx`; PR #43 open (`c248570`). |
| **Issue #34: Export as PDF** | Pending | Open enhancement issue (`feat: add export as PDF`) aligned with `ROADMAP.md`. |
| **Roadmap: Reverse-proxy deployment examples** | Pending | Add Caddy, Nginx, and Traefik examples (`ROADMAP.md`). |
| **Roadmap: Export/import ergonomics & diagram filtering/presets** | Pending | Schema validation on import, diagram filtering/grouping, and layout presets (`ROADMAP.md`). |

## Recent Progress
- Fixed Issue #36 (`GET /api/inventory/export` object-cycle `JsonException` via `.AsNoTracking()` + deferred `URL.revokeObjectURL` in `Settings.tsx` + full related-entity round-trip test) and merged via PR #39 (`e3acb4d`).
- Implemented Issue #37 (network membership UI across `Networks.tsx`, `Hardware.tsx`, `VirtualMachines.tsx`, `EntityNetworkLinks.tsx`, and `Map.tsx` + `NetworkMembers.test.tsx`) and merged via PR #41 (`5085fec`).
- Implemented Issue #38 (self-contained IPv4 CIDR parser `utils/cidr.ts`, `SubnetIpModal.tsx` showing Used, Reserved Network/Broadcast, and Available IPs with quick-assign, plus `cidr.test.ts` and `SubnetIpModal.test.tsx`) and updated `docs/user-guide.md` and `docs/architecture/frontend.md`; merged via PR #42 (`61e3ebb`).
- Replaced generic Vite favicon and `"I"` sidebar badge with RealWorldDevelopers graphics from `source/rwd.graphics` (`favicon.ico`, `rwd-globe.png`, `rwd-header-dark.svg`) on branch `feat/rwd-graphics` and opened PR #43 (`c248570`).

## Immediate Next Action
Merge PR #43 (`feat/rwd-graphics`) on GitHub, sync local `main`, and either merge the `release-please` Release PR to publish the accumulated changes or begin Issue #34 (`feat: add export as PDF`).
