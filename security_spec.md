# Cadence ATS Security Specification

## 1. Data Invariants

1. **Job Ownership & Scope**: Every job in `/jobs/{jobId}` must have a valid `recruiterId` matching the authenticated verified creator's UID on creation, valid bounded fields (`title` 2–120 chars, `company` 2–100 chars, `minExperience` 0–40, `requiredSkills` 1–20 items, `description` 10–8000 chars), and `createdAt == request.time` / `updatedAt == request.time`.
2. **Application Master Gate**: Every application in `/jobs/{jobId}/applications/{applicationId}` MUST reference an existing parent job in `/jobs/{jobId}` whose `status == 'open'` and whose `recruiterId` matches `incoming().recruiterId`. Initial `status` MUST be `'Applied'` and `applicantId` MUST equal `request.auth.uid`.
3. **PII Isolation**: `candidateEmail` (PII) lives strictly inside `/jobs/{jobId}/applications/{applicationId}`. Only the parent job's recruiter (`existing().recruiterId == request.auth.uid`), the submitting candidate (`existing().applicantId == request.auth.uid`), or a verified admin (`isAdmin()`) may `get` or `list` applications.
4. **Action-Based Status Updates & Terminal State Locking**: Updates to applications are restricted exclusively to `['status', 'updatedAt']` by the verified job recruiter (or verified admin). Non-admin recruiters cannot mutate applications already in terminal states (`'Hired'` or `'Rejected'`). AI-generated fields (`matchScore`, `matchedSkills`, `missingSkills`, `summary`, `suggestedQuestions`) and identity fields (`applicantId`, `recruiterId`, `jobId`, `createdAt`) are immutable after creation.
5. **Per-User Seeding State Isolation**: `/userStates/{userId}` is strictly private to `userId == request.auth.uid` (no `list`, no `delete`).
6. **Admin Protection**: `/admins/{adminId}` is completely denied to client reads and writes.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Shadow Field Injection on Job Create**: Including an extra `isFeatured: true` ghost key when creating `/jobs/job_1`. -> `PERMISSION_DENIED`.
2. **Recruiter Spoofing on Job Create**: Setting `recruiterId: "victim_uid"` while authenticated as `"attacker_uid"`. -> `PERMISSION_DENIED`.
3. **Client Timestamp Forgery**: Setting `createdAt` to a client-supplied past timestamp instead of `serverTimestamp()`. -> `PERMISSION_DENIED`.
4. **ID Poisoning**: Attempting to create `/jobs/<150-char-string>` or ID containing illegal characters (`job$1`). -> `PERMISSION_DENIED`.
5. **Orphaned Application Create**: Creating `/jobs/nonexistent_job/applications/app_1`. -> `PERMISSION_DENIED`.
6. **Recruiter Hijack on Application Create**: Creating an application under a valid open job while supplying a mismatched `recruiterId`. -> `PERMISSION_DENIED`.
7. **Self-Hiring State Shortcut**: Creating a new application with `status: "Hired"` instead of `"Applied"`. -> `PERMISSION_DENIED`.
8. **Score Tampering on Application Update**: Recruiter or candidate attempting to update `matchScore: 100` on an existing application. -> `PERMISSION_DENIED`.
9. **Terminal State Violation**: Non-admin recruiter attempting to change an application's `status` from `"Rejected"` back to `"Interview"`. -> `PERMISSION_DENIED`.
10. **PII Cross-Tenant Read**: Unrelated authenticated user attempting `get` or `list` on `/jobs/job_1/applications/app_1` containing `candidateEmail`. -> `PERMISSION_DENIED`.
11. **Unverified Email Spoofing**: User with `email: "avdhesh.dwivedi21@gmail.com"` and `email_verified: false` attempting admin write or read. -> `PERMISSION_DENIED`.
12. **Array Resource Exhaustion**: Creating a job with 25 `requiredSkills` (exceeds max 20) or an application with `matchScore: 150`. -> `PERMISSION_DENIED`.
