# EduDesk: school management demo (plain HTML, CSS, JavaScript)

Double-click `index.html`. No server, no build. Everything is saved in the browser (localStorage).

## Logins
| Role | Login | Password | Sees |
| --- | --- | --- | --- |
| Super Admin | super@edudesk.pk | super123 | All 4 campuses, permission matrix |
| Admin (Senior Boys) | admin@edudesk.pk | admin123 | Senior Boys only |
| Admin (Senior Girls) | sg@edudesk.pk | admin123 | Senior Girls only |
| Admin (Junior Boys) | jb@edudesk.pk | admin123 | Junior Boys only |
| Admin (Junior Girls) | jg@edudesk.pk | admin123 | Junior Girls only |
| Teacher | teacher@edudesk.pk | teacher123 (also ayesha@, sana@, imran@, fatima@edudesk.pk) | Own classes, current batch |
| Student | student@edudesk.pk | student123 | Only own record |
| Parent | Father CNIC 35202-1007919-2 | parent123 | Four children, one in each campus |

"Reset demo data" is on the login page and in Admin > Backup.

## What changed in version 5.6.0 (teacher campus scoping, merged marks + paper upload, tooltips)
- **Teacher campus scoping**: a teacher sees only their assigned campus(es) and the classes they teach or are class teacher of — classes, attendance, results, timings, timetable, analytics, students, fingerprint and announcements. Other campuses' classes do not appear until the teacher is assigned that campus/class (an explicit cross-campus assignment by the super admin grants that one class). Campus admins likewise see only their assigned campuses. Seed assignments no longer cross campuses, and existing saved data migrates the untouched seed assignments.
- **Marks entry and checked-paper upload are one flow**: the teacher/admin exam page marks table has a **Checked paper** column per student (thumbnail, Upload paper / Add pages / View / Replace / Remove) next to the marks inputs; unsaved typed marks survive an upload. The separate "Upload result photos" page/menu is gone (old links redirect to Results). The Student papers tab, parent links, WhatsApp and mark-list photo OCR mock remain.
- **Paper print/download**: student and parent **View paper** now offers **Print** and **Download** for the checked paper, plus a **Question paper** button on every result row (view/print/download the exam's question paper picture, or "Question paper not uploaded" when none). Admin/teacher paper view has the same print/download.
- **Tooltips**: permission-matrix cells show "Edit — Teacher — Students" style tooltips and the matrix columns are center-aligned; parent/student attendance-calendar days show date, status and check-in/check-out times (or "Check-out pending") on hover.
- **Student dashboard announcements** card padding/layout fixed to match the rest of the app (audience badge, byline, View all).
- **Wide-screen frame**: on very wide monitors the app frame (sidebar + content) is capped at about 1680px and centred with the grey background on both sides, so the floating white cards keep their proportions; laptop and mobile layouts are unchanged.

## What changed in version 5.5.0 (daily attendance, fingerprint check-in/out, parent portal)
- **Attendance is once a day, not subject by subject.** One record per student per day (Present/Absent/Late/Leave) for marking, reports, dashboards, notifications ("Attendance pending for class X", once per class) and the student/parent portals (calendar + paginated daily records with check-in/out times). Old subject-wise records are collapsed to one daily record automatically, keeping check-in/out times.
- **Fingerprint check-in/check-out** with one button: first scan checks in, second scan checks out. Check-out within 3 hours = **Leave**; late check-in (after school start + grace, Settings > Rules, default 08:00 + 15 minutes) = **Late**; check-out after more than 3 hours = **Present**; forgetting to check out stays Present/Late with a "Check-out pending" badge. Manual attendance and fingerprint share the same daily record; admin can reset a mark. Demo only: the button simulates the scan.
- **Parent portal**: children as clickable cards, an **All children** option on Attendance/Results/Fees/Analytics with per-child grouping and comparison analytics (attendance, results, fees paid vs pending, campus filter), a fee-pending alert on the dashboard (per child + total, overdue highlighted), announcements up top, and paginated attendance records. Old saved data relinks the demo parent's Junior Girls child so all four children show.
- **Campus visibility**: admin/teacher dashboards open with their campus banner, the sidebar role line shows a single assigned campus, and Students/Teachers/Users lists show campus badges/pills.
- **Registration form**: the public form no longer offers a fee plan; registered students always start on the Standard plan (admins set concessions later). Roll numbers are still auto-assigned.
- **Class timings** (Academics/My classes > Class timings): start, end and late-grace per class, seeded per campus (senior 08:00-14:00, junior 08:30-13:30). Admins edit their campuses, teachers their own classes, students/parents see timings on their dashboard — all controlled by the super admin through the permission matrix module "Class timings" (turn teacher edit off there to make it view-only). Fingerprint late marking follows the class timing, falling back to the school default in Settings. Changes are audit-logged.
- **Audit log**: summary cards (today, this week, unique users, deletes), search, campus filter, and richer rows (who, role, campus, action, area, time) in the page, print and CSV.

## What changed in version 5.4.0 (user management, campus-wise exams, no Assignments section)
- **Portal attendance calendar + analytics**: student and parent Attendance pages gain a month calendar (previous/next month, Present/Absent/Late/Leave/Mixed day colours with a legend; tap a day for its subject-wise records) alongside the existing stats, subject-wise table and recent records. New **Analytics** pages for student (own data only) and parent (child selector first, then that child's data) show published-exam percentage trend, subject-wise performance, attendance breakdown and monthly attendance using the existing charts. Student/parent Analytics view is on by default in the permission matrix (existing saved data is switched on once, then the super admin's matrix choice sticks).
- **Users page** (System > Users, super admin by default; the matrix can grant it to admins): every login in one table with role, campus, linked teacher/student/children and status. Create users of any role, assign campuses to admins, link a teacher record (existing or new) or a student, parent by CNIC, **change a user's role** (e.g. make a teacher an admin, keeping the teacher link), reset passwords, deactivate/reactivate. The last super admin cannot be deactivated or demoted, and you cannot lock yourself out. Everything is audit-logged. Seed admins are now just starting data, fully manageable.
- **Admin campus assignment** on the Permissions page was redesigned as proper rows with avatar, role badge and campus switches, with saved feedback.
- **Assignments section removed**: the admin and student Assignments pages/menu items are gone. Teacher-to-class/subject links are still managed in **Classes > Subjects and teachers** (one screen per class), which is what attendance/results access uses.
- **Campus-wise exams/results**: the Results list has a campus filter and a Campus column. New exam asks name, type (including Monthly test), **campus**, class (filtered by campus), subject, date, total marks and an optional **question paper picture** (viewable/replaceable from the exam page, kept separate from mark-list photos). Teachers only create exams for their own classes/subjects. Old exams gain their class's campus automatically.
- **Add new student on Promotion**: the review list can take a brand-new student through the same add-student form (popup, including picture); they join the target class/batch when the promotion is confirmed.
- **Student registration links** (Students > Generate registration link): pick campus, batch and class (teachers only their own classes; the super admin controls who may generate links in the permission matrix, module "Registration links") and share the link (copy or WhatsApp). The public form shows school/campus/class/batch and takes the same details as manual add, including a picture; submitting enrolls the student in that class with the next roll number, blocks a duplicate B-form in the same batch, and queues a WhatsApp confirmation to the parent. Links can be listed, copied and switched off; expiry is optional. **Demo limitation:** the link and its token live in this browser's localStorage, so it works in the same browser until a backend exists; token checks are client-side.
- **Campus sweep**: dashboard totals (students, teachers, attendance, fees, pending, expenses, classes, money card), Fees invoices/payments, Salary, Expenses (new Campus field on each expense), Analytics money/teacher-attendance, Announcements (campus audience), WhatsApp history and the Audit log (new campus filter; new entries record the selected campus) all follow the topbar campus switcher. Super admin "All campuses" aggregates everything.

## What changed in version 5.3.2 (2FA for every role)
- **Two-factor authentication is now available to every role** (super admin, admin, teacher, student, parent) from the account menu (top-right avatar > **Two-factor authentication**, next to Change password, showing On/Off). The Settings (admin/super admin) and My profile (teacher) sections still work and share the same flow. When 2FA is on, sign-in replaces the password form with the authenticator code form after the password is accepted; a wrong/short code cannot proceed, and turning 2FA off also requires a code. Enable/disable is audit-logged for all roles. **Demo only:** any 6-digit code is accepted; real authenticator verification needs a backend.

## What changed in version 5.3.1 (demo roles)
- **One admin per campus** in the demo data: Senior Boys (admin@), Senior Girls (sg@), Junior Boys (jb@) and Junior Girls (jg@), each seeing only their own campus. The super admin stays a single account above all campuses and can still assign an admin extra campuses in Permissions. Existing saved data gains the new campus admins automatically (the old combined junior@ admin is kept, and a customised admin@ assignment is not overwritten).
- **Demo parent has four children**, one in each campus (Ali Raza 9-A Senior Boys, Mahnoor Raza 9-B Senior Girls, Usman Raza 6-A Junior Boys, Ayesha Raza 6-B Junior Girls), so the parent portal shows all four campuses under one CNIC login. Existing saved data gains the two extra siblings automatically, once.

## What changed in version 5.3.0 (award sheet, daily fees, fingerprint, thermal, 2FA, audit)
- **Award sheet** (Admin > Results > Award sheet): pick campus, batch, class and a named exam (e.g. Monthly Test - September), tick the students, and generate the position sheet: subject marks, total, percent, grade, position (equal totals share a position) and class average. Sort by position or roll number, include unpublished exams if needed (status shown), and print with school/campus/class/exam header and Class Teacher + Principal signature lines. Generating is audit-logged.
- **Daily collection** (Admin > Fees > Daily collection): date range with Today / Yesterday / Last 7 days / This month presets, campus filter (only campuses the admin is assigned), every payment with student, class, campus, method, receiver and receipt number, plus totals by method and by receiver. The admin dashboard also shows **Collected today** for the selected campus. Demo payments are spread over today/yesterday; older saved data is re-dated once so the view is not empty.
- **Fingerprint attendance** (Admin/Teacher > Attendance > Fingerprint attendance, students only): pick class and date, press **Scan fingerprint** per student; after a short simulated scan the student is marked Present with the time (stored as a General attendance record with source "fingerprint"). Students already marked present that day cannot be marked again, and a fingerprint mark can be undone. **Demo only:** the button simulates the scan; real device integration needs backend/hardware.
- **Thermal receipts**: Fees invoices and payments gain **Thermal invoice / Thermal receipt** print actions (the normal PDF/print voucher and receipt stay as they were). Roll width is set in **Settings > Printing** (80mm standard or 58mm small). Demo layout; real output depends on the printer/driver.
- **Two-factor authentication (demo mockup)**: Settings (admin/super admin) and My profile (teacher) gain a Two-factor authentication section. Setup shows a QR-style placeholder and a demo manual key; any 6-digit code enables it, sign-in then asks for a code (any 6 digits), and it can be turned off the same way. **Demo only:** there is no real secret; real authenticator verification needs a backend. Demo logins ship with 2FA off.
- **Audit log hardening**: the Audit log page now filters by area, user, action and date range, and can print the filtered list (CSV export already existed). Gaps were filled (fingerprint marks/undo, award sheet generation, 2FA on/off, password change, paper remark/photo removal, backup restore/reset/wipe), with campus named in summaries where relevant.
- The permission matrix gains **Award sheet** (admin full by default) and **Fingerprint attendance** (admin + teacher by default) modules. Existing saved data gains the new rows automatically.

## What changed in version 5.2.0 (student and parent portals)
- **Student portal**: Dashboard, My attendance (subject-wise + recent records), My results, My fees, Announcements. A student only ever sees their own record, never a sibling's.
- **Parent portal**: Dashboard (one card per child), Attendance, Results and papers, Fees, Announcements, with a child selector when children are in different campuses. Parents log in with **father CNIC + password** and can open each child's uploaded exam paper.
- **Named monthly tests**: exams can be type "Monthly test" with a name like "Monthly Test - September"; portal results group by exam name with subject marks, grade, total and the child's paper (published results only). Demo data includes September/October monthly tests and demo papers for Ali Raza and Ayesha Raza; older saved data gains them automatically.
- **Portal accounts**: Admin > Students > row action **Portal accounts** creates/resets the student login (email + password) and parent login (CNIC + password), audit-logged, duplicate emails blocked.
- The permission matrix gates portal menus and pages too: turn off Student > Fees view and the student loses the Fees menu and page.

## What changed in version 5.1.0 (promotion)
- **Promotion page** (Admin > People > Promotion): pick campus, source batch and class, review the whole class, then promote everyone to the next batch and class in one go (9-A in 2026 -> 10-A in 2027). Per student: Promote / Repeat (same class name in the new batch) / Leave, roll number editable (same roll by default), and students from another class of the same batch and campus can be added to the list. New enrollment rows are created; the old batch record stays untouched as history. Students already enrolled in the target batch are skipped with a warning, roll-number clashes block the run, a missing target class is created with the source class teacher, subject assignments and fee heads copied, and every run is audit-logged.
- The permission matrix gains a **Promotion** module (admin full access by default; teacher/student/parent none). Existing saved data gains the new rows automatically.

## What changed in version 5.0.0 (multi-campus, roles, permission matrix)
- **Four campuses**: Senior Boys, Junior Boys, Senior Girls, Junior Girls. Rename or add campuses in **Settings > Campuses**. Classes, teachers and student enrollments carry a `campusId`.
- **Campus switcher** in the topbar. The super admin can view **All campuses** or one campus; a campus admin only sees the campuses the super admin assigned, one at a time. Class lists, students, teachers and dashboards follow the selected campus.
- **Five roles**: Super Admin (above all campuses), Admin (per campus; one admin can be assigned several campuses), Teacher, Student (own data only), Parent (logs in with **CNIC + password** issued by the admin, sees all their children across campuses).
- **Permission matrix** (Super Admin > **Permissions**): role x module x view/create/edit/delete. It filters the sidebar and blocks pages a role may not view. The same page assigns campuses to each admin. Every change is audit-logged. The super admin always has full access.
- **Student and Parent dashboards** show class, campus, attendance and pending fees (parent: one card per child). Results/papers in the portals come in a later phase.
- Old saved data upgrades automatically (seed v4 -> v5): campuses are created, existing records go to Senior Boys, the existing admin keeps all campuses, and demo super admin/student/parent logins are added. Nothing is deleted.

## Earlier changes
- Attendance was **subject by subject** (superseded in 5.5.0: once a day). A teacher marks only the subjects they teach. If another subject was already marked for the class that day, the list is pre-filled from it ("Filled from English by Ayesha at 08:30"); change what differs and Save.
- Class teachers (and the admin) get a read-only **All subjects** summary of the class.
- Old whole-day attendance is kept as the subject **General** (automatic upgrade, nothing is lost).
- Classes > Subjects and teachers: set every subject of a class and its teacher on one screen.
- Students have a **batch** (admission session, New or Old), **father CNIC** (required) and **B-form** (optional). Search by name, CNIC, B-form or roll no.
- Teachers can edit their own profile only if the admin allows it for that teacher.
- New admin page **WhatsApp connection** (QR flow is a demo until the backend exists) with profile, signature, country code and delay settings.
- Message variables are defined: each type shows only the variables that work in it, and wrong ones are blocked.
- Full phone layout: tables become cards, dialogs become bottom sheets, timetable shows one day at a time. Sidebar scrollbar is hidden.

## What changed in this version (batches, papers, money flow)
- **Batches and enrollments.** A batch is a school year (2025, 2026 ...). Every row in Students is one child in one batch and one class. The same child in two batches has two rows linked by `personId`, so 9th in 2025 and 10th in 2026 are both kept, with their own attendance, results and fees.
- **Dynamic batches and classes.** Type a batch (and a class like 10-A) when adding a student. An existing one is matched, a new name creates it. A same-year spelling (2027-28 vs 2027) asks first.
- **Add student looks the child up** by B-form (exact) or father CNIC (siblings list). A known child is auto-filled and the button becomes "Add to new batch". Edit changes personal details for every batch; class and roll only for that batch.
- **Admin picks a batch inside the tables** (students, classes, attendance, reports, results, fees, analytics). **Teachers** only ever see the current batch, their assigned classes and subjects.
- **Settings > Batches > Start new batch** copies classes, teacher assignments and fee heads, and can make the new batch current.
- **Remove or delete** a student goes to **Restore deleted** (a recycle bin) with all attendance, marks, fees and papers; restore brings everything back.
- **Student papers** (Results > exam > Student papers): upload each student's paper pages (saved at once, stored in IndexedDB), or use "Upload one after another" which saves and moves to the next student automatically. Each paper has a private parent link (`paper.html?t=...`), a downloadable file for WhatsApp, a teacher remark, and a switch to turn the link off.
- **Money flow** (Analytics > Money flow, plus a small card on the dashboard): month filter, money in and out, a flow diagram, fees by class, method and student, every transaction, and the last 6 months.

## Admin pages
Dashboard, Classes and subjects, Timetable, Students, Promotion, Teachers, Attendance (students and teachers), Fingerprint attendance (demo scan),
Attendance reports (daily, monthly, defaulters, single student), Results (exams, marks, photo upload, verify, publish, report cards), Award sheet,
Grading, Fees (structure, invoices, payments, daily collection, receipts incl. thermal, defaulters), Salary (attendance deductions, advances, slips),
Expenses (editable categories, receipts, reports), Analytics, Announcements, WhatsApp history and templates,
Settings (school, campuses, batches, holidays, teacher permissions, printing/thermal width, two-factor demo, rules), Permissions (super admin only), Audit log, Restore deleted, Backup and restore.

## Teacher pages
Dashboard, Students (own classes; add/edit only if admin allows), Attendance (own classes, today only), Fingerprint attendance (demo scan),
Marks entry (with checked-paper upload in the same table), Analytics, Announcements.

## Student and Parent pages
Student: Dashboard, My attendance, My results (with papers), My fees, Announcements - own record only.
Parent: Dashboard (card per child), Attendance, Results and papers, Fees, Announcements - child selector across campuses.

## What is real and what is demo
| Feature | Now | After backend |
| --- | --- | --- |
| Data | localStorage in this browser | database and API (replace `js/core/storage.js`) |
| Login | local accounts, simple hash; parents log in with CNIC + password | real auth (replace `js/core/auth.js`) |
| Permission matrix | filters menus and blocks pages in this browser | enforced by the backend API |
| WhatsApp to parents | message is queued in history; "Open in WhatsApp" opens wa.me with the text ready | WhatsApp API (replace `ED.wa.send` in `js/core/wa.js`) |
| Parent paper link | `paper.html?t=...` works in this browser only | the same token served by the backend, works on any phone |
| Photo to marks | upload, side-by-side review, confidence highlight all work; extraction values are simulated | real OCR (replace `ED.ocr.extract` in `js/core/ocr.js`) |
| Printing | browser print dialog (save as PDF there); thermal receipts use an 80mm/58mm roll layout | same; thermal output depends on the printer |
| Fingerprint attendance | button simulates the scan and marks Present | fingerprint device + backend integration |
| Two-factor authentication | UI mockup: QR placeholder, any 6-digit code accepted | real authenticator secrets verified by the backend |

## Shortcuts
Ctrl+B toggles the sidebar, `/` focuses search, Esc closes menus, drawer and dialogs.

## Code rules
- Colours, radius and shadows come from `css/tokens.css` only (light and dark).
- Pages talk to `ED.storage`, never to localStorage directly.
- New protected page: copy any file from `admin/`, change `data-active` and `data-page`, add `js/pages/<name>.js`, add the menu item in `js/core/shell.js`.
- Escape user text with `ED.fmt.esc()` before using `innerHTML`.

## Structure
```
index.html                 login
admin/*.html  teacher/*.html  student/*.html  parent/*.html   one small HTML shell per page
css/                       tokens, base, layout, components, pages
js/core/                   storage, format, icons, theme, auth, ui, components (table, form, tabs, print),
                           charts, data, seed, wa, ocr, shell, load
js/pages/                  one script per page (students.js, results.js, fees.js ...)
```
