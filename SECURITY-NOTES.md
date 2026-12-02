# Security notes

1. Use Supabase Auth for identity and sessions.
2. Keep the Supabase service-role key out of this project and out of GitHub. The application only uses the public anon/publishable key with Row Level Security.
3. Run the SQL in `supabase/schema.sql` before using the app.
4. Employee registration creates only a pending employee profile. Role and status are not accepted from the registration form.
5. NID is stored separately in `employee_private`; RLS limits access to the employee and active HR/Admin accounts.
6. Attendance records are read-only to normal application clients. Check-in and check-out use database functions that take the authenticated user ID and database time.
7. Department managers are restricted to their department for employee and attendance reads.
8. Only a Super Admin can change account roles. HR can approve/reject employees and assign departments.
9. Use HTTPS in production, strong administrator passwords, email confirmation and a properly configured SMTP provider.
10. Restrict Supabase dashboard access to trusted administrators and enable appropriate database backups.
11. Do not use real NID data for early testing. Use test accounts until the system has passed a security and policy review.
