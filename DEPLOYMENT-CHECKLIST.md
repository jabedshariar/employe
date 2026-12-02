# VTI launch checklist

## Before publishing

- [ ] Create a private GitHub repository.
- [ ] Upload the extracted project files.
- [ ] Create a Supabase project.
- [ ] Run `supabase/schema.sql` in Supabase SQL Editor.
- [ ] Configure Supabase Auth Site URL and Redirect URLs.
- [ ] Create `.env.local` locally with the public Supabase URL and anon/publishable key.
- [ ] Run `npm install` and `npm run dev`.
- [ ] Register the first administrator.
- [ ] Promote the first administrator using the SQL in README.md.
- [ ] Sign in as Administrator.
- [ ] Configure the actual VTI work schedule and timezone.
- [ ] Create departments and HR/Manager accounts.
- [ ] Test employee registration and approval with sample accounts.
- [ ] Test check-in and check-out.
- [ ] Test assigned holidays.
- [ ] Generate and inspect an Excel report.

## Deployment

- [ ] Import the GitHub repository into Vercel.
- [ ] Add `NEXT_PUBLIC_SUPABASE_URL` to Vercel environment variables.
- [ ] Add `NEXT_PUBLIC_SUPABASE_ANON_KEY` to Vercel environment variables.
- [ ] Deploy the application.
- [ ] Add the Vercel domain and `/auth/callback` to Supabase Redirect URLs.
- [ ] Test the live application on desktop and mobile.
- [ ] Review database backups, access permissions, privacy and retention requirements.

## Never upload

- `.env.local`
- Supabase service-role/secret keys
- Database passwords
- Employee exports containing personal information
- `node_modules/` or `.next/`
