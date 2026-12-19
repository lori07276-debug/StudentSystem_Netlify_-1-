# Student Records — Netlify-ready login fix

This is an independent Netlify-compatible version of the supplied PHP/MySQL StudentSystem, recreated with the original CSS and original admin/student features. It is not a patch to the unknown generated Netlify backend. The existing live deployment was not changed.

## What is fixed

* Students can self-register without an administrator creating a record first. Enter student number, full name, course, year level, email, username and password. New student records and login accounts are stored together. Existing pre-added records can still be registered with a matching student number and email. Registration does not overwrite pre-added details. Duplicate student numbers, emails and usernames are blocked.
* Log in with the same username **or** the registered student email (case-insensitive).
* Passwords are stored as salted scrypt hashes, not plaintext.
* A successful login or registration creates a server-side PostgreSQL session, sets an HttpOnly cookie and redirects to /dashboard.
* Admins can view, search, add, edit and delete students. Student accounts only see their own record.
* Logout invalidates the server-side session. Sessions expire after eight hours.
* Admin username is configurable; email login is for student accounts.
* Original blue/white CSS is retained.

## Before deploying — important

If you already have an active Netlify project and registered users, **do not replace production yet**. The current Netlify database schema and password format were not available when this version was built. This project deliberately creates its own schema, `student_records_v2`, in the configured PostgreSQL database. It does not drop any existing tables or records, but previous accounts are not automatically imported. Export/back up the old database and have its students/users mapped and password hashes migrated (or arrange password resets) before switching existing users. Test on a preview deployment first.

The supplied original `setup.sql` is MySQL and must not be imported directly into PostgreSQL.

## Deploy from GitHub to Netlify

1. Extract this ZIP. Upload the **contents inside** the StudentSystem_Netlify_Fixed folder to a GitHub repository (including `netlify.toml`, `package.json`, `package-lock.json`, `netlify/`, `src/`, `scripts/`, `public/`).
2. In the Netlify project, make sure Data & Storage > Database shows an available PostgreSQL database. The app uses the existing `NETLIFY_DB_URL` provided by Netlify, or a PostgreSQL connection string in `DATABASE_URL` if you have your own database. Do not create another database if you already have a usable one. Database connection variables must be available to both Builds and Functions. Never commit the connection string.
3. In Project configuration > Environment variables, set `ADMIN_PASSWORD` to a strong unique password of 12–72 bytes (for the first build; scope: Builds). Optionally set `ADMIN_USERNAME` (default: admin). Do not enter actual credential values in source files or chat. This password is hashed in the database during the first build. If an admin already exists in this schema, the build does not reset that account. After the first successful setup, remove ADMIN_PASSWORD from Netlify environment variables.
4. Connect the GitHub repo/branch in Netlify using continuous deployment. The provided `netlify.toml` sets the build command to `npm run build`, publish directory to `public`, and function directory to `netlify/functions`. Use the repository root as base directory. A simple Netlify Drop of static HTML is not sufficient.
5. Deploy a preview. The build initializes the schema and initial admin. If your account has reached its database limit or no connection string is available, the build will stop instead of silently creating local-only data.
6. Log in with `ADMIN_USERNAME` (or `admin`) and the password you set. Logout, open Register and enter new student details directly (no admin-added student record required). Then logout and test login with both username and email. The new record should also appear in the admin Students list.

## Local development

Requires Node.js 20+ and a PostgreSQL database (use a non-production database for testing). Install dependencies with `npm ci`. Set `DATABASE_URL` and first-build `ADMIN_PASSWORD` in your local environment. Run `npm run build` then use Netlify CLI's `netlify dev` to serve routes and static CSS. Do not commit secrets.

Run `npm test` to execute auth tests and a local embedded PostgreSQL integration test. The code was tested locally, not deployed to or tested against your live Netlify database.

## Production notes

For real student records, add school-approved email verification/identity proofing, password recovery, login throttling, monitoring, and privacy protections. Self-registration accepts new student details without identity confirmation. Existing school records can be claimed with a matching student number and email, which is not a complete identity verification service. This is a classroom/demo workflow; add verified enrollment and email ownership checks before using actual school records.
