# Kaliyug ShrimpVerify — Usage Guide

A practical walkthrough for every role. Follow the sections in order on first setup.

---

## 1. Roles at a glance

| Role | Scope | What they do |
| --- | --- | --- |
| **Superadmin** | Global | Creates organizations, assigns admins to each org. |
| **Admin** | One org | Creates PMs and graders inside their org, manages farms/ponds, oversees records. |
| **Project Manager (PM)** | One org | Creates farms/ponds and **allocations** (lot assignments). Reviews and exports records. |
| **Grader (Field Agent)** | Their assigned tasks | Sees allocations on the **Tasks** page; captures scale photos against an allocation; can edit their own captures for the first 24 hours. |

The hierarchy: **Superadmin → Org → Admin → PM → Grader**. Every farm, pond, allocation and record belongs to exactly one org and is invisible to other orgs.

---

## 2. First-time setup (Superadmin)

After deploy you'll be auto-seeded with one superadmin (credentials from your `.env`) plus a demo org (`Coastal Aqua Co.`) with `admin@`, `pm@`, `agent@` accounts so you can poke around immediately. For a real deploy, do this:

1. **Log in** at `http://<VM_IP>` as superadmin.
2. Go to **Orgs** → click **Add Org** → enter the customer/farm group's name (e.g. *Sunrise Aqua Pvt. Ltd.*).
3. Go to **Users** → **Add User**:
   - Name, email, password
   - Role = **Org Admin**
   - **Org** = the org you just created
   - Save.
4. Hand off the admin's credentials. The admin will manage everything inside that org from now on.

> **Important:** Superadmin should **not** be used for day-to-day work. Delete the demo org and demo users once you have your own.

---

## 3. Setting up an org (Admin)

Log in with the admin credentials your superadmin gave you.

1. **Provision your team — Users page**
   - Add **Project Manager(s)** — they will plan harvests.
   - Add **Graders** — they will physically capture scale readings in the field.
   Use **Reset password** by deleting + recreating if needed; passwords are stored as bcrypt hashes and cannot be revealed.

2. **Set up the inventory — Farms page**
   - Click **Add Farm** for each physical farm location (e.g. "Vizag Block 2").
   - Inside each farm card, add the **Ponds** that will be harvested (e.g. "P-12", "P-15").
   - Use the **Eye** icon next to a pond to view its **lot gallery** (every capture ever made for that pond).

3. **(Optional) Plan allocations yourself** — admins have the same allocation powers as PMs.

---

## 4. Day-to-day workflow (Project Manager)

The PM is the operational hub. A "lot" is one harvest of one pond by one grader; the PM tells the system exactly that, and the system enforces it during capture.

### Create an allocation

1. Go to **Allocations → New Allocation**.
2. Pick:
   - **Grader** — who will do the weighing.
   - **Farm → Pond** — what's being harvested.
   - **Lot Label** — your internal lot ID (e.g. `LOT-2026-04-001`). Free text.
   - **Scheduled** *(optional)* — when work should start.
3. Save. The allocation now shows up on the grader's Tasks page in real time (within 30 seconds).

### Allocation lifecycle (managed automatically)

| Status | When | Triggered by |
| --- | --- | --- |
| **Upcoming** | Just created | PM creates allocation |
| **Ongoing** | First weight captured against this allocation | System (auto) |
| **Completed** | All captures done | PM clicks the green **✓** button on the allocation row, or the grader marks complete |

### Review captures

- Go to **Records** → use filters: search by free text, pick a Farm, Pond, Agent, and a date range.
- Click the **eye** icon for full detail (audit photo, raw OCR, GPS, edit, delete).
- Click **Export CSV** to download the org's full ledger.

---

## 5. Field workflow (Grader)

Optimised for a phone in a wet, glove-handling environment.

### A. Open the **Tasks** page

You'll see three tabs:
- **Upcoming** — allocations the PM has created for you. Tap to start.
- **Ongoing** — tasks you've already begun (auto-moved here on your first capture).
- **Completed** — finished tasks (auto, or marked by you / the PM).

The list refreshes every 30 seconds, so when the PM adds a new task you'll see it without refreshing.

### B. Tap **Start Capture** on a task

This jumps to the Capture page with the allocation already pre-selected. The capture will be permanently linked to that lot.

### C. Capture a weight

1. **Photo** — tap **Take / Choose Photo**. On a phone, this opens the camera with the rear lens. Frame the digital scale display squarely.
2. **OCR** — runs automatically. The detected weight pre-fills the field. **Verify it matches the scale**; correct if needed.
3. **Species** — pre-set to *Vannamei*; change if needed.
4. **Pond Tag (legacy)** — only fill if you have an additional manual tag. The structured pond is already set by the allocation.
5. **GPS** — captured automatically when the page opens. Tap **Re-capture** if you've moved.
6. **Notes** — free text (size grade, weather, anything).
7. Tap **Lock & Submit Record**.

The system stamps the record with: your user ID, agent name, GPS, accuracy, timestamp, allocation_id, farm_id, pond_id_real, lot_label. None of this can be changed by you afterwards.

### D. Review your work — **My Records** page

Graders can see and edit (within 24 hours) only their own records. After 24 hours records lock and disappear from the grader's list, but they remain visible to PM/admin/superadmin forever.

> **Tip:** if your phone is offline, the page will still let you take a photo, but the upload requires connectivity. Move to a spot with signal and tap **Re-run OCR / Submit** — the photo isn't lost.

---

## 6. Common scenarios

### "I assigned the wrong grader to a lot"
Allocations cannot be re-assigned; **delete** the allocation (red trash icon) and create a fresh one. If the grader has already captured, those records keep their `allocation_id` reference, but you'll have a clean record of what was wrong.

### "The grader caught a typo in the weight"
Within 24 hours, the grader can open the record from **My Records** and edit. After that, only PM/admin can edit (Records → eye → Edit).

### "I need to onboard a 2nd farming company on the same server"
Superadmin creates a new **Org** and a new **Admin** for them. Their data is fully isolated — different farms, different graders, different records.

### "I want a daily report"
Admin/PM → **Records → Export CSV** with the date filter set to that day. The CSV includes farm, pond, lot, weight, GPS, and OCR text.

### "OCR is wrong on my old phone"
Always cross-check the auto-detected weight against the scale before submitting. Re-running OCR with a sharper, well-lit photo usually fixes it. The detected number is just a suggestion — the *captured* number is what you type.

---

## 7. Mobile vs desktop

The app is mobile-first. On phones:
- The top-bar collapses into a burger menu (top-right).
- Tables scroll horizontally — swipe left on the records grid to see all columns.
- The capture form switches to a single column and the photo button stretches full-width.

On desktops, you get the same flows plus side-by-side photo + form on the Capture page.

---

## 8. Security defaults you should know

- Passwords are **bcrypt** hashed (never stored or returned).
- Authentication uses **httpOnly cookies** (resistant to XSS) with a 12-hour access token + 7-day refresh.
- Cookies are `Secure` only when you've enabled HTTPS — see DEPLOY_GCP.md Section 9.
- Every API call is org-scoped server-side. Even if a user crafts a request with someone else's IDs, the backend will refuse.
- **Never share the superadmin password.** Anyone with it can list every org's data.

---

## 9. Quick reference — what each page does

| Page | Visible to | Key actions |
| --- | --- | --- |
| **/orgs** | Superadmin | Create / delete organizations |
| **/users** | Admin (own org), Superadmin (all orgs, with org filter) | Create PMs, Graders. Superadmin can also create Admins for any org. |
| **/dashboard** | PM, Admin, Superadmin | KPIs (records today, total weight, allocation counts) + recent captures |
| **/farms** | PM, Admin, Superadmin | CRUD farms + ponds, view lot gallery for each pond |
| **/allocations** | PM, Admin, Superadmin | Create / complete / delete lot allocations |
| **/records** | Everyone | Filter, view, edit, delete (delete = manager+), export CSV (manager+) |
| **/tasks** | Grader | See assigned allocations, start a capture, status updates auto |
| **/capture** | Everyone | Take a photo, OCR, GPS, lock the record |

---

That's it. Onboarding a new field operative usually takes 2 minutes; onboarding a new farming company takes about 10. If something feels broken, check `sudo docker compose logs backend` on the VM first — most issues surface there.
