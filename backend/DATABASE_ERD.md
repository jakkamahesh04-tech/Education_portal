# Database ERD (Live Schema)

This ERD reflects the current PostgreSQL schema in your project.

```mermaid
erDiagram
    USERS ||--|| STUDENTS : user_id
    USERS ||--|| FACULTY : user_id
    USERS ||--|| ADMINS : user_id

    USERS ||--o{ NOTICES : created_by
    USERS ||--o{ MATERIALS : uploaded_by
    USERS ||--o{ COMPLAINTS : student_id
    USERS ||--o{ COMPLAINT_MESSAGES : sender_id
    USERS ||--o{ COMPLAINT_ATTACHMENTS : uploaded_by
    USERS ||--o{ PERMISSIONS : student_id
    USERS ||--o{ PERMISSIONS : reviewed_by
    USERS ||--o{ PERMISSION_ATTACHMENTS : uploaded_by
    USERS ||--o{ STUDENT_ATTENDANCE : marked_by
    USERS ||--o{ ATTENDANCE_HISTORY : changed_by
    USERS ||--o{ ATTENDANCE_AUDIT_LOG : changed_by
    USERS ||--o{ ATTENDANCE_LOCKS : locked_by
    USERS ||--o{ FACULTY_DATE_STATUS : set_by
    USERS ||--o{ PERIOD_BLOCKS : created_by
    USERS ||--o{ PASSWORD_RESET_OTPS : user_id
    USERS ||--o{ OTP_CODES : user_id
    USERS ||--o{ REFRESH_TOKENS : user_id
    USERS ||--o{ ADMIN_NOTIFICATIONS : actor_user_id
    USERS ||--o{ ADMIN_NOTIFICATIONS : recipient_user_id
    USERS ||--o{ TIMETABLE_OVERRIDES : created_by

    FACULTY ||--o{ FACULTY_DATE_STATUS : faculty_id
    FACULTY ||--o{ FACULTY_SUBJECTS : faculty_id
    SUBJECTS ||--o{ FACULTY_SUBJECTS : subject_id

    COMPLAINTS ||--o{ COMPLAINT_MESSAGES : complaint_id
    COMPLAINTS ||--o{ COMPLAINT_ATTACHMENTS : complaint_id
    COMPLAINT_MESSAGES ||--o{ COMPLAINT_ATTACHMENTS : message_id

    PERMISSIONS ||--o{ PERMISSION_ATTACHMENTS : permission_id

    STUDENT_ATTENDANCE ||--o{ ATTENDANCE_HISTORY : attendance_record_id
    STUDENT_ATTENDANCE ||--o{ ATTENDANCE_AUDIT_LOG : attendance_id

    TIMETABLE_SLOTS ||--o{ TIMETABLE_OVERRIDES : timetable_slot_id

    USERS {
        int id PK
        string email
        string username
        string role
        boolean is_active
    }
    STUDENTS {
        int id PK
        int user_id FK
        string roll_number
        string course
        string semester
        string section
    }
    FACULTY {
        int id PK
        int user_id FK
        string employee_id
        string department
        string designation
    }
    ADMINS {
        int id PK
        int user_id FK
    }
    SUBJECTS {
        int id PK
        string code
        string name
        string course
        string semester
        string section
    }
    FACULTY_SUBJECTS {
        int faculty_id FK
        int subject_id FK
    }
    TIMETABLE_SLOTS {
        int id PK
        string day_of_week
        int period_number
        string subject
        string faculty_name
        string course
        string semester
        string section
    }
    TIMETABLE_OVERRIDES {
        int id PK
        int timetable_slot_id FK
        string faculty_name
        string subject
        date date_value
        int created_by FK
    }
    STUDENT_ATTENDANCE {
        int id PK
        string student_roll_number
        date date
        int period_number
        string subject
        string status
        int marked_by FK
    }
    ATTENDANCE_HISTORY {
        int id PK
        int attendance_record_id FK
        string student_roll_number
        date attendance_date
        int changed_by FK
        string change_source
    }
    ATTENDANCE_AUDIT_LOG {
        int id PK
        int attendance_id FK
        int changed_by FK
    }
    ATTENDANCE_LOCKS {
        int id PK
        date date_value
        string course
        string semester
        string section
        int period_number
        int locked_by FK
    }
    COMPLAINTS {
        int id PK
        string complaint_code
        int student_id FK
        string subject
        string status
        boolean student_can_reply
    }
    COMPLAINT_MESSAGES {
        int id PK
        int complaint_id FK
        int sender_id FK
        string message
    }
    COMPLAINT_ATTACHMENTS {
        int id PK
        int complaint_id FK
        int message_id FK
        int uploaded_by FK
        string file_url
    }
    PERMISSIONS {
        int id PK
        int student_id FK
        int reviewed_by FK
        string reason
        date from_date
        date to_date
        string status
    }
    PERMISSION_ATTACHMENTS {
        int id PK
        int permission_id FK
        int uploaded_by FK
        string file_url
    }
    NOTICES {
        int id PK
        int created_by FK
        string title
        string audience
    }
    MATERIALS {
        int id PK
        int uploaded_by FK
        string title
        string subject
        string course
        string semester
        string section
    }
    LINKS {
        int id PK
        string title
        string url
        string audience
    }
    QUOTES {
        int id PK
        string text
        string author
    }
    HOLIDAYS {
        int id PK
        date date
        string title
    }
    PERIOD_BLOCKS {
        int id PK
        date date_value
        string course
        string semester
        string section
        int period_number
        int created_by FK
    }
    BLOOD_BANK {
        int id PK
        string name
        string blood_group
        string contact
        boolean is_available
    }
    FACULTY_DATE_STATUS {
        int id PK
        int faculty_id FK
        int set_by FK
        date date_value
        string status
    }
    PASSWORD_RESET_OTPS {
        int id PK
        int user_id FK
        string otp_hash
        boolean used
    }
    OTP_CODES {
        int id PK
        int user_id FK
        string code_hash
        boolean used
    }
    REFRESH_TOKENS {
        int id PK
        int user_id FK
        string token_hash
        boolean revoked
    }
    ADMIN_NOTIFICATIONS {
        int id PK
        int actor_user_id FK
        int recipient_user_id FK
        string action_method
        string action_path
        boolean is_read
    }
    DEPARTMENTS {
        int id PK
        string name
    }
```

## Notes

- `USERS` is the central table used by student, faculty, and admin profiles.
- Some tables are app-model driven (`backend/app/models.py`) and others are created/maintained via bootstrap scripts (`backend/app/main.py`, `backend/apply_blueprint_schema.py`).
- This file is meant for architecture visualization and onboarding.
