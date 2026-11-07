## My System : KamaLumina: Hospital Bed Availability
## Developer : Jules Vincent Oco (BSIT-3A) 

The problem in my own words

At Sta. Lumina District Hospital, nurses and admitting clerks have difficulty knowing which hospital beds are available because they need to contact each ward manually. This causes delays in admitting patients, especially during busy hours. KamaLumina will provide a centralized, regularly updated bed availability system so staff can easily find vacant beds and avoid assigning beds that are occupied or still being cleaned.

### Roles
| Role | What they can do |


|Admitting Clerk | View wards and bed availability, manage admissions, assign vacant beds to patients, and manage admission records.
|Nurse Station | View beds in their assigned ward, update bed status, and record patient transfers and discharges within their own ward.

### Resources (my database tables)
| Resource | Fields |

| Wards | id, ward_name, ward_type, floor_number, description
| Beds	| id, ward_id, bed_number, status
| Admissions | id, patient_name, patient_age, patient_gender, bed_id, admission_date, discharge_date, status

### Key feature
The system provides a live bed availability board that automatically refreshes every few seconds and displays the number of vacant beds in each ward. PHP must check the bed's current status before assigning it to a patient to prevent double booking or assigning beds that are occupied or still being cleaned.

### Rules (who can do what)

- Only logged-in users can access the system, and every user must have the correct role to perform an action.


- Admitting clerks can create admissions and assign patients only to vacant beds.


- Nurse stations can only manage bed statuses and record transfers or discharges within their assigned ward.


- A bed cannot be assigned if its status is occupied or for cleaning.


- When a patient is admitted, the assigned bed automatically becomes occupied.


- When a patient is discharged, the bed becomes available for cleaning before it can be assigned again.


- Every transfer must update the patient's assigned bed and the availability of both the previous and new beds.