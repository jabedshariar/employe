# VTI Employee Management System

A responsive employee attendance and HR management web application for **Vision Trade International (VTI)**.

The project uses Next.js, Supabase Auth/PostgreSQL and ExcelJS. The interface is designed for desktop, tablet and mobile screens and uses the supplied VTI logo.

## Included features

- Employee self-registration with full name, NID, email, phone, address and password.
- New accounts are created as `pending` employees and cannot use attendance until approved.
- Separate application roles: Administrator, HR, Department Manager and Employee.
- HR/Admin employee approval, rejection, suspension and department assignment.
- Super Admin-only role assignment.
- Department Manager access limited by department through database row-level security.
- Employee check-in and check-out recorded using server/database timestamps.
- One check-in and one check-out per employee per company-local date.
- HR/Admin configurable seven-day weekly schedule, start/end times and late grace period.
- HR/Admin individual employee holiday assignment.
- Employee attendance history.
- Attendance report with absent days, weekly holidays, assigned holidays, late arrival, early arrival, early departure, overtime and working duration.
- Excel `.xlsx` export.
- NID stored separately from general employee profiles and restricted to the employee and HR/Admin.
- Responsive navigation and layout.

## Technology

- Next.js 15 App Router
- React 19 and TypeScript
- Supabase Auth and PostgreSQL
- Supabase Row Level Security (RLS)
- ExcelJS
- Lucide icons

---

# 1. Upload this project to GitHub

1. Extract the ZIP file.
2. Open [GitHub](https://github.com/) and create a **Private** repository named `vti-employee-management`.
3. Do not add a README, `.gitignore` or license from GitHub (these are already included).
4. Open the new empty repository and choose **Add file -> Upload files**.
5. Open the extracted `vti-employee-management` folder on your computer.
6. Select all files and folders inside it, including hidden files such as `.gitignore` and `.env.example`, and drag them into the GitHub upload area.
7. Wait for the upload to finish and click **Commit changes**.

Do not upload `node_modules`, `.next`, `.env.local` or any secret keys. The included `.gitignore` excludes these local files.

You can also push the project using Git:

```bash
git init
git add .
git commit -m "Initial VTI employee management system"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USERNAME/vti-employee-management.git
git push -u origin main
```

Replace `YOUR-GITHUB-USERNAME` with your GitHub username.

# 2. Create the Supabase backend

1. Open [Supabase](https://supabase.com/) and create a new project.
2. Name it `VTI Employee Management`.
3. Choose a strong database password and save it securely.
4. Choose a region suitable for your employees. For a Bangladesh-based workforce, choose a nearby supported region with acceptable latency and your organization's data-residency requirements in mind.
5. Wait until the database is ready.
6. In the Supabase project, open **SQL Editor -> New query**.
7. Open `supabase/schema.sql` from this project, copy the entire file, paste it into the SQL Editor and run it.
8. Confirm that the query completes successfully.

The SQL creates the application tables, registration trigger, attendance functions and row-level security policies. It initializes the company timezone as `Asia/Dhaka` and creates seven weekdays as non-working until HR configures the actual schedule.

## Supabase authentication settings

1. Open **Authentication -> URL Configuration**.
2. Set the Site URL to your local URL while testing: `http://localhost:3000`.
3. Add `http://localhost:3000/auth/callback` to the Redirect URLs.
4. When deploying, add your Vercel domain and `https://YOUR-VERCEL-DOMAIN/auth/callback` as well.
5. Keep email confirmation enabled for normal employee registration if your organization wants verified email addresses. Configure SMTP for reliable production email delivery.

If email confirmation is enabled, new employees must confirm their email before signing in. They will still remain `pending` until HR/Admin approves them.

# 3. Configure the local application

1. Open the extracted project folder in Visual Studio Code.
2. Copy `.env.example` and rename the copy to `.env.local`.
3. In Supabase, open **Project Settings -> API** (or the API Keys page).
4. Copy the Project URL and the public anon/publishable key.
5. Add them to `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

Use only the public anon/publishable key in this file. **Never put a Supabase service-role/secret key in frontend code, `.env.local` intended for public deployment, GitHub, or the browser.**

Install dependencies and run the app:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

# 4. Create the first Administrator

The first account must be promoted manually so nobody can register themselves as an administrator.

1. Open the local VTI application and choose **Create an employee account**.
2. Register using the email address that will belong to the organization's first administrator.
3. If email confirmation is enabled, confirm the email.
4. In Supabase, open **SQL Editor -> New query**.
5. Replace the email below with the exact administrator email and run:

```sql
update public.profiles
set role = 'super_admin', status = 'active'
where lower(email) = lower('admin@yourcompany.com');
```

6. Sign in to the VTI application using that account.
7. The Administrator can approve employees, assign HR/Manager roles, create departments and manage the system.

Do not share the administrator login. Create separate HR and Department Manager accounts and assign their roles from the Employees page.

# 5. Configure company schedule and holidays

1. Sign in as Administrator or HR.
2. Open **Work schedule**.
3. Select each working day, set the official start and end time, and set the grace period in minutes.
4. Leave weekly holidays switched off.
5. Save the schedule.
6. Open **Holiday management** to assign a date and reason to an individual employee.

The initial schedule is intentionally blank because VTI's working days and hours are custom. Configure the correct schedule before relying on late/early remarks.

The default company timezone is `Asia/Dhaka`. To change it, run this SQL as a trusted project administrator:

```sql
update public.company_settings
set timezone = 'Asia/Dhaka', updated_at = now()
where id = true;
```

Replace `Asia/Dhaka` with a valid IANA timezone if VTI operates in another timezone.

# 6. Deploy with Vercel

GitHub stores the code; Vercel hosts the Next.js application; Supabase provides authentication and the database.

1. Open [Vercel](https://vercel.com/) and sign in with GitHub.
2. Choose **Add New -> Project**.
3. Import the private `vti-employee-management` repository.
4. Keep the detected Next.js framework settings.
5. In **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Deploy.
7. Copy the deployed Vercel URL.
8. Return to Supabase **Authentication -> URL Configuration**.
9. Set the Site URL to the deployed Vercel URL and add its `/auth/callback` URL to Redirect URLs.
10. Test registration, email confirmation, approval, login, check-in, check-out and Excel export on the live site.

Every time you upload a code change to the connected GitHub branch, Vercel can build and deploy the new version automatically.

---

# Roles and access

| Capability | Administrator | HR | Department Manager | Employee |
|---|---:|---:|---:|---:|
| View all employee records | Yes | Yes | Own department | Own record |
| View NID | Yes | Yes | No | Own record |
| Approve/reject registrations | Yes | Yes | No | No |
| Assign HR/Manager roles | Yes | No | No | No |
| Assign departments | Yes | Yes | No | No |
| Configure weekly schedule | Yes | Yes | No | No |
| Assign employee holidays | Yes | Yes | No | No |
| View attendance | All | All | Own department | Own record |
| Export team Excel reports | Yes | Yes | Own department | No |
| Check in/out | Yes, if active | Yes, if active | Yes, if active | Yes, if active |

# Important operational notes

- Check-in/check-out timestamps are generated by PostgreSQL, not by the employee's device clock.
- Attendance is recorded against the company-local date using the configured timezone.
- The database prevents ordinary clients from inserting or editing attendance rows directly. Attendance changes go through the protected check-in/check-out functions.
- A report range is limited to 32 days in the interface to avoid unexpectedly large exports.
- Automatic remarks depend on the schedule HR configures. If a working day or office time is not configured, the report says `Schedule not set` rather than inventing a late/early result.
- HR can assign a holiday to one employee or to all active employees in one action.
- This project is a deployable application foundation, but it is not connected to your Supabase project until you configure the environment variables and run the SQL setup.
- Before production use, test with sample accounts and have your organization review privacy, retention, backup, employment-policy and applicable NID/data-protection requirements.

## Troubleshooting

**The app says Supabase is not configured**

Check that `.env.local` exists in the project root, contains the correct values and that you restarted `npm run dev` after editing it.

**Registration works but the employee cannot enter the dashboard**

This is expected until HR/Admin approves the account. If email confirmation is enabled, the employee must confirm the email first.

**The dashboard says profile not found**

Check that `supabase/schema.sql` ran successfully and that the registration trigger `on_auth_user_created_vti` exists in Supabase.

**The report says schedule not set**

HR/Admin must configure that weekday in the Work schedule page before the system can calculate late arrival or early departure.

**A role change fails**

Only the Super Admin can change roles. HR can approve employees and assign departments but cannot promote an account to Administrator, HR or Department Manager.
