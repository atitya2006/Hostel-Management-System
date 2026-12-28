# SISTec Hostel – Backend

Python 3, Flask and MySQL. It also serves the pages in `../frontend`; the site opens with the login page.

## Start

Run these in the `backend` folder:

```powershell
python -m venv venv
venv\Scripts\python -m pip install -r requirements.txt
venv\Scripts\python run.py
```

The first start asks for

1. your MySQL root password (used once, not saved). It creates the database `sistec_hostel_db`, its own MySQL user and the `.env` file.
2. the name, email and password of the admin. There is no default login.

Then open http://127.0.0.1:5000 and stop the server with Ctrl+C. After a change in Python files or `.env`, start it again.

| Task | Command |
|---|---|
| New admin, or new password for an admin | `venv\Scripts\python run.py admin` |
| Set up email | `venv\Scripts\python run.py email` |
| Check the database connection | `venv\Scripts\python db.py` |
| Repair the database password in `.env` | `venv\Scripts\python run.py database` |
| Run all tests (own database, real data is not touched) | `venv\Scripts\python -m pytest` |
| After a change in `app/models` | `venv\Scripts\flask --app app db migrate -m "what changed"`, then `venv\Scripts\flask --app app db upgrade` |

## Files

| Place | Content |
|---|---|
| `run.py` | start and first setup |
| `app/__init__.py`, `config.py`, `extensions.py` | creates the app, reads `.env`, Flask extensions |
| `app/models/` | the database tables, one file per module |
| `app/routes/` | the API addresses and their rules, one file per module |
| `app/services/` | login and passwords, registration, email, activity log, setup |
| `app/utils/decorators.py` | role check (`@roles_required`) and limit for password attempts |
| `app/utils/helpers.py` | JSON answers, input checks, IDs, photo upload |
| `migrations/` | the history of the tables |
| `tests/` | tests of every API |

Not in the first plan, but needed by the existing pages: `models/portal.py` (registration, leave, visitors, calendar, inventory,
notifications, logs), `routes/office.py`, `routes/notices.py` and `routes/frontend.py`.

## API

Send JSON. Login gives a token; send it as `Authorization: Bearer <token>`. The website uses a cookie instead that JavaScript cannot read.

```json
{"success": true, "ok": true, "message": "Room added.", "data": {}}
```

Status codes: 200 OK, 201 created, 400 wrong input (`field` names it), 401 not signed in, 403 not allowed, 404 not found, 409 conflict,
429 too many attempts. Lists take `?page=1&per_page=20`.

A = Admin, W = Warden, F = Staff, S = Student, "own" = only their own records.

| Address | Methods | Who |
|---|---|---|
| `/api/auth/login` | POST `{"identifier", "password"}` | everyone |
| `/api/auth/logout`, `/api/auth/me` | POST, GET | signed in |
| `/api/auth/profile`, `/api/auth/change-password` | PUT | signed in |
| `/api/admin/dashboard`, `/api/admin/audit` | GET | A |
| `/api/warden/dashboard` | GET | A W |
| `/api/students/dashboard`, `/api/staff/dashboard` | GET | S, F |
| `/api/students` | GET (`?q=` search), POST | A W, S own, F short list; POST A W |
| `/api/students/{id}` | GET, PUT, DELETE | the same; changes A W |
| `/api/staff`, `/api/staff/{id}` | GET, POST, PUT, DELETE | A W; F reads |
| `/api/rooms`, `/api/rooms/{id}` | GET, POST, PUT, DELETE | A W; F reads, S own room |
| `/api/rooms/available` | GET | A W F |
| `/api/rooms/allocate` | POST `{"studentId", "roomNumber"}` | A W |
| `/api/attendance` | GET (`?date=`, `?month=`), POST | A W, S own; POST A W |
| `/api/attendance/student/{id}`, `/api/attendance/{id}` | GET, PUT | A W, S own; PUT A W |
| `/api/mess/menu`, `/api/mess/menu/{id}` | GET, POST, PUT, DELETE | all read; A W change; F PUT |
| `/api/mess/feedback` | GET, POST | all; S sees own |
| `/api/fees`, `/api/fees/{id}`, `/api/fees/student/{id}` | GET, POST, PUT | A W; S reads own |
| `/api/payments` | POST, saved as Pending | A W |
| `/api/payments/{id}/confirm`, `/api/payments/{id}/status` | PUT | A W |
| `/api/payments/history` | GET | A W, S own |
| `/api/gatepass`, `/api/gatepass/my-requests` | POST, GET | S; GET of all A W |
| `/api/gatepass/approve/{id}`, `/api/gatepass/reject/{id}` | PUT | A W |
| `/api/complaints`, `/api/complaints/my-complaints` | POST, GET | S; GET of all A W, F assigned |
| `/api/complaints/{id}` | PUT `{"status", "staffId", "resolutionNote"}` | A W, F assigned |
| `/api/notices`, `/api/leaves`, `/api/visitors`, `/api/events`, `/api/inventory` | GET, POST, PUT and DELETE `/{id}` | see `notices.py`, `office.py` |
| `/api/admin/accounts`, `/api/admin/registrations/{id}/approve` or `/reject` | POST | A |

## Good to know

- A payment counts only after an admin or warden has confirmed it. On the fees page the "Pay" button of the office is this confirmation.
  Without a transaction ID it is marked in the audit log.
- Only the admin approves new students. Wardens and staff get their accounts from the admin: Approvals, Accounts.
- Email is optional. `run.py email` asks for a Gmail address and its 16-letter App Password. Without it, approve on the
  dashboard and hand out password links from the Approvals page.
- Never share or upload `.env`. On a real server use https, `COOKIE_SECURE=1`, `FLASK_ENV=production` and the real address as `PUBLIC_URL`.
