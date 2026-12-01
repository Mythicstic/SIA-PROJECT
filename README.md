# KamaLumina: Hospital Bed Availability

**Developer:** Jules Vincent Oco (BSIT-3A)
**Live site:** <https://3a-oco-dev.aws-deployhost.online/>

## The problem in my own words

At Sta. Lumina District Hospital, nurses and admitting clerks have difficulty knowing which hospital beds are available because they need to contact each ward manually. This causes delays in admitting patients, especially during busy hours. KamaLumina provides a centralized, regularly updated bed availability system so staff can easily find vacant beds and avoid assigning beds that are occupied or still being cleaned.

## Roles

| Role | What they can do |
| --- | --- |
| Admitting Clerk | View all wards and bed availability, add, edit and delete wards and beds, register admissions and assign vacant beds, correct patient details, and delete discharged records. |
| Nurse Station | View beds and patients in their assigned ward only, update bed status (mark clean, maintenance, vacant), and record transfers and discharges within their own ward. |

## Resources (my database tables)

| Resource | Fields |
| --- | --- |
| Wards | id, ward_name, ward_type, floor_number, description |
| Beds | id, ward_id, bed_number, status (vacant, occupied, for cleaning, maintenance) |
| Admissions | id, patient_name, patient_age, patient_gender, bed_id, admission_date, discharge_date, status (admitted, discharged) |
| Users | id, username, password_hash, full_name, role, ward_id |

## Key feature

The system provides a live bed board that refreshes automatically every 10 seconds and shows the number of vacant beds in each ward. PHP checks the bed's current status before assigning it to a patient, so a bed that is occupied or for cleaning can never be assigned, even if the request is sent directly to the API.

## Rules (who can do what)

- Only logged-in users can access the system, and every user must have the correct role to perform an action. Roles are checked in PHP on every request.
- Admitting clerks create admissions and assign patients only to vacant beds.
- Nurse stations can only manage bed statuses and record transfers or discharges within their assigned ward.
- A bed cannot be assigned if its status is occupied or for cleaning.
- When a patient is admitted, the assigned bed automatically becomes occupied.
- When a patient is discharged, the bed becomes For Cleaning. A nurse marks it clean before it can be assigned again.
- Every transfer updates the patient's assigned bed and the status of both the previous bed (For Cleaning) and the new bed (Occupied). Transfers stay within the same ward.
- Passwords are stored as hashes, and all database queries use prepared statements.

## Sample accounts (sample data only)

Password for all accounts: `test123`

| Username | Role | Ward |
| --- | --- | --- |
| clerk1 | Admitting Clerk | All wards |
| nurse1 | Nurse Station | Medical Ward |
| nurse2 | Nurse Station | Surgical Ward |
| nurse3 | Nurse Station | Maternity Ward |
| nurse4 | Nurse Station | Pediatric Ward |

## How to run locally

1. Import `database.sql` into MySQL.
2. Copy `api/config.local.example.php` to `api/config.local.php` and enter your database settings.
3. Run `npm install`, then `npm run dev`.

## Tech

React (Vite) frontend, PHP API in `api/`, MySQL database (`database.sql`).