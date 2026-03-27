import re

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from jose import JWTError, jwt
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api import api
from app.core.config import settings
from app.core.db import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models import AdminNotification, Faculty, Role, Student, User

app = FastAPI(title='College Portal API', version='1.0.0')

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.backend_cors_origin_regex,
    allow_credentials=True,
    allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allow_headers=['Authorization', 'Content-Type'],
)

app.include_router(api)

ADMIN_NOTIFICATION_EXCLUDED_PATH_PREFIXES = (
    '/api/admin/notifications',
    '/api/auth/login',
    '/api/auth/logout',
    '/api/auth/forgot-password',
    '/api/auth/verify-otp',
    '/api/auth/reset-password',
)
PRIMARY_ADMIN_USERNAME = 'admin'
SECOND_ADMIN_USERNAME = 'admin2'


def _build_admin_action_label(method: str, path: str) -> str:
    clean_path = path.replace('/api/', '')
    parts = [segment for segment in clean_path.split('/') if segment]
    root = parts[0] if parts else 'portal'

    # Extract first numeric id if present so action labels are easier to understand in bell notifications.
    target_id = None
    for segment in parts:
        if re.fullmatch(r'\d+', segment):
            target_id = segment
            break

    def with_id(label: str) -> str:
        return f'{label} (ID: {target_id})' if target_id else label

    # Route-specific action descriptions for a clearer "what changed" detail in notifications.
    if root == 'students':
        if method.upper() == 'POST':
            return 'Registered a student'
        if method.upper() == 'PUT':
            return with_id('Updated student profile')
        if method.upper() == 'DELETE':
            return with_id('Deleted student profile')
        if method.upper() == 'PATCH' and len(parts) >= 3 and parts[2] == 'avatar':
            return with_id('Updated student avatar')

    if root == 'faculty':
        if method.upper() == 'POST':
            return 'Registered a faculty member'
        if method.upper() == 'PUT':
            return with_id('Updated faculty profile')
        if method.upper() == 'DELETE':
            return with_id('Deleted faculty profile')
        if method.upper() == 'PATCH' and len(parts) >= 3 and parts[2] == 'avatar':
            return with_id('Updated faculty avatar')

    if root == 'subjects':
        if method.upper() == 'POST':
            return 'Created subject'
        if method.upper() == 'PUT':
            return with_id('Updated subject')
        if method.upper() == 'DELETE':
            return with_id('Deleted subject')
        if len(parts) >= 2 and parts[1] == 'assign-faculty':
            if method.upper() == 'POST':
                return 'Assigned faculty to subject'
            if method.upper() == 'DELETE':
                return 'Removed faculty from subject'

    if root == 'complaints' and len(parts) >= 3 and parts[2] == 'status' and method.upper() == 'PUT':
        return with_id('Updated complaint status')
    if root == 'complaints' and len(parts) >= 3 and parts[2] == 'reply' and method.upper() == 'POST':
        return with_id('Added complaint reply')
    if root == 'complaints' and len(parts) >= 3 and parts[2] == 'assign' and method.upper() == 'PUT':
        return with_id('Assigned complaint for review')

    if root == 'permissions' and method.upper() == 'PUT':
        if len(parts) >= 3 and parts[2] == 'review':
            return with_id('Reviewed permission request')
        return with_id('Updated permission request status')

    if root == 'notices':
        if method.upper() == 'POST':
            return 'Created notice'
        if method.upper() == 'PUT':
            return with_id('Updated notice')
        if method.upper() == 'DELETE':
            return with_id('Deleted notice')

    if root == 'materials':
        if method.upper() == 'POST':
            return 'Uploaded material'
        if method.upper() == 'PUT':
            return with_id('Updated material')
        if method.upper() == 'DELETE':
            return with_id('Deleted material')

    if root == 'links':
        if method.upper() == 'POST':
            return 'Created important link'
        if method.upper() == 'PUT':
            return with_id('Updated important link')
        if method.upper() == 'DELETE':
            return with_id('Deleted important link')

    if root == 'quotes':
        if method.upper() == 'POST':
            return 'Created quote'
        if method.upper() == 'PUT':
            return with_id('Updated quote')
        if method.upper() == 'DELETE':
            return with_id('Deleted quote')

    if root == 'holidays':
        if method.upper() == 'POST':
            return 'Added holiday'
        if method.upper() == 'PUT':
            return with_id('Updated holiday')
        if method.upper() == 'DELETE':
            return with_id('Deleted holiday')
        if method.upper() == 'PATCH' and len(parts) >= 3 and parts[2] == 'permission':
            return with_id('Updated holiday permission settings')

    if root == 'bloodbank':
        if method.upper() == 'POST':
            return 'Added blood bank entry'
        if method.upper() in {'PUT', 'PATCH'}:
            return with_id('Updated blood bank entry')
        if method.upper() == 'DELETE':
            return with_id('Deleted blood bank entry')

    if root == 'period-blocks':
        if method.upper() == 'POST':
            return 'Created period block'
        if method.upper() == 'DELETE':
            return with_id('Deleted period block')

    if root == 'attendance' and len(parts) >= 2 and parts[1] == 'bulk' and method.upper() == 'POST':
        return 'Bulk updated attendance'
    if root == 'attendance' and len(parts) >= 2 and parts[1] == 'lock' and method.upper() == 'POST':
        return 'Locked attendance period'
    if root == 'attendance' and method.upper() == 'PUT':
        return with_id('Updated attendance record')

    if root == 'timetable' and len(parts) >= 2 and parts[1] == 'slot':
        if method.upper() == 'POST':
            return 'Created timetable slot'
        if method.upper() == 'PUT':
            return with_id('Updated timetable slot')
        if method.upper() == 'DELETE':
            return with_id('Deleted timetable slot')
    if root == 'timetable' and len(parts) >= 2 and parts[1] == 'override' and method.upper() == 'POST':
        return 'Applied timetable override'

    if root == 'faculty-status' and method.upper() == 'POST':
        return 'Updated faculty daily status'

    if root == 'auth' and len(parts) >= 2 and parts[1] == 'me' and method.upper() == 'PUT':
        return 'Updated own admin profile'

    entity_map = {
        'students': 'student records',
        'faculty': 'faculty records',
        'subjects': 'subjects',
        'timetable': 'timetable',
        'attendance': 'attendance',
        'materials': 'materials',
        'complaints': 'complaints',
        'permissions': 'permissions',
        'notices': 'notices',
        'holidays': 'holidays',
        'links': 'links',
        'quotes': 'quotes',
        'bloodbank': 'blood bank',
        'faculty-status': 'faculty status',
        'auth': 'profile/auth settings',
    }
    verb_map = {
        'POST': 'Created',
        'PUT': 'Updated',
        'PATCH': 'Updated',
        'DELETE': 'Deleted',
    }
    entity = entity_map.get(root, root.title() if root else 'portal')
    action_verb = verb_map.get(method.upper(), 'Changed')
    return with_id(f'{action_verb} {entity}')


@app.middleware('http')
async def admin_action_notification_middleware(request, call_next):
    response = await call_next(request)

    method = request.method.upper()
    path = request.url.path
    if method not in {'POST', 'PUT', 'PATCH', 'DELETE'}:
        return response
    if not path.startswith('/api/'):
        return response
    if any(path.startswith(prefix) for prefix in ADMIN_NOTIFICATION_EXCLUDED_PATH_PREFIXES):
        return response
    if response.status_code >= 400:
        return response

    token = None
    auth_header = request.headers.get('authorization') or ''
    if auth_header.lower().startswith('bearer '):
        token = auth_header.split(' ', 1)[1].strip()
    if not token:
        cookie_token = request.cookies.get('access_token')
        if cookie_token:
            token = cookie_token.replace('Bearer ', '').strip()
    if not token:
        return response

    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
        subject = payload.get('sub')
        role = payload.get('role')
        if not subject or role != Role.admin.value:
            return response
    except JWTError:
        return response

    db = SessionLocal()
    try:
        actor = db.query(User).filter(User.id == int(subject), User.is_active.is_(True)).first()
        if not actor or actor.role != Role.admin:
            return response
        if actor.username.lower() != SECOND_ADMIN_USERNAME:
            return response
        recipient = (
            db.query(User)
            .filter(
                User.role == Role.admin,
                User.username == PRIMARY_ADMIN_USERNAME,
                User.is_active.is_(True),
            )
            .first()
        )
        if not recipient or recipient.id == actor.id:
            return response

        action_label = _build_admin_action_label(method, path)
        db.add(
            AdminNotification(
                actor_user_id=actor.id,
                recipient_user_id=recipient.id,
                action_method=method,
                action_path=path,
                action_label=action_label,
                is_read=False,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()

    return response


@app.get('/')
def root() -> dict[str, str]:
    return {'message': 'College Portal API is running', 'health': '/api/health', 'docs': '/docs'}


def seed_defaults(db: Session) -> None:
    default_admins = [
        {
            'email': 'admin@college.edu',
            'username': 'admin',
            'full_name': 'Administrator',
            'password': 'admin123',
        },
        {
            'email': 'admin2@college.edu',
            'username': 'admin2',
            'full_name': 'Assistant Administrator',
            'password': 'admin2@123',
        },
    ]

    changed = False
    for item in default_admins:
        existing = (
            db.query(User)
            .filter((User.username == item['username']) | (User.email == item['email']))
            .first()
        )
        if existing:
            if existing.role != Role.admin:
                existing.role = Role.admin
                changed = True
            continue

        db.add(
            User(
                email=item['email'],
                username=item['username'],
                full_name=item['full_name'],
                role=Role.admin,
                password_hash=hash_password(item['password']),
            )
        )
        changed = True

    if changed:
        db.commit()


def ensure_role_profiles(db: Session) -> None:
    student_user_ids = {row[0] for row in db.query(Student.user_id).all()}
    faculty_user_ids = {row[0] for row in db.query(Faculty.user_id).all()}

    student_users = db.query(User).filter(User.role == Role.student).all()
    faculty_users = db.query(User).filter(User.role == Role.faculty).all()

    changed = False

    for user in student_users:
        if user.id in student_user_ids:
            continue
        db.add(
            Student(
                user_id=user.id,
                roll_number=f'STU-{user.id:04d}',
                course='BCA',
                semester='1',
                section='B1',
                department='BCA',
            )
        )
        changed = True

    for user in faculty_users:
        if user.id in faculty_user_ids:
            continue
        db.add(
            Faculty(
                user_id=user.id,
                employee_id=f'FAC-{user.id:04d}',
                department='BCA',
                designation='Lecturer',
            )
        )
        changed = True

    if changed:
        db.commit()


def ensure_subject_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE subjects ADD COLUMN IF NOT EXISTS section VARCHAR(16)"))
    db.execute(text("ALTER TABLE subjects ADD COLUMN IF NOT EXISTS faculty_name VARCHAR(255)"))
    db.commit()

def ensure_links_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE links ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"))
    db.execute(text("UPDATE links SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL"))
    db.commit()

def ensure_material_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE materials ALTER COLUMN file_url TYPE TEXT"))
    db.commit()

def ensure_quote_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE quotes ADD COLUMN IF NOT EXISTS text_color VARCHAR(32)"))
    db.execute(text("ALTER TABLE quotes ADD COLUMN IF NOT EXISTS bg_color VARCHAR(32)"))
    db.execute(text("ALTER TABLE quotes ADD COLUMN IF NOT EXISTS font_size INTEGER"))
    db.execute(text("ALTER TABLE quotes ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP"))
    db.execute(text("UPDATE quotes SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL"))
    db.commit()

def ensure_timetable_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE timetable_slots ADD COLUMN IF NOT EXISTS time VARCHAR(64)"))
    db.execute(text("ALTER TABLE timetable_slots ADD COLUMN IF NOT EXISTS room VARCHAR(64)"))
    db.commit()

def ensure_complaint_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE complaints ADD COLUMN IF NOT EXISTS student_attachments TEXT"))
    db.execute(text("ALTER TABLE complaints ADD COLUMN IF NOT EXISTS admin_attachments TEXT"))
    db.execute(text("ALTER TABLE complaints ADD COLUMN IF NOT EXISTS conversation TEXT"))
    db.execute(text("ALTER TABLE complaints ADD COLUMN IF NOT EXISTS student_can_reply BOOLEAN DEFAULT FALSE"))
    db.execute(text("UPDATE complaints SET student_can_reply = FALSE WHERE student_can_reply IS NULL"))
    db.commit()

def ensure_complaint_chat_tables(db: Session) -> None:
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS complaint_messages (
                id SERIAL PRIMARY KEY,
                complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
                sender_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                message TEXT NOT NULL,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
    )
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS complaint_attachments (
                id SERIAL PRIMARY KEY,
                complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
                message_id INTEGER REFERENCES complaint_messages(id) ON DELETE CASCADE,
                file_url TEXT NOT NULL,
                uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
    )
    db.execute(text("ALTER TABLE complaint_attachments ALTER COLUMN file_url TYPE TEXT"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_complaint_messages_complaint ON complaint_messages(complaint_id)"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_complaint_attachments_complaint ON complaint_attachments(complaint_id)"))
    db.commit()

def ensure_permission_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE permissions ADD COLUMN IF NOT EXISTS attachments TEXT"))
    db.commit()

def ensure_password_reset_table(db: Session) -> None:
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS password_reset_otps (
                id SERIAL PRIMARY KEY,
                user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                otp_hash VARCHAR(128) NOT NULL,
                expires_at TIMESTAMP NOT NULL,
                used BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
    )
    db.execute(text("CREATE INDEX IF NOT EXISTS password_reset_otps_user_id_idx ON password_reset_otps (user_id)"))
    db.execute(text("CREATE INDEX IF NOT EXISTS password_reset_otps_expires_idx ON password_reset_otps (expires_at)"))
    db.commit()

def ensure_faculty_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS phone VARCHAR(64)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS gender VARCHAR(16)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS blood_group VARCHAR(8)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS age VARCHAR(16)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS qualification VARCHAR(255)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS experience VARCHAR(64)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS specialization VARCHAR(255)"))
    db.execute(text("ALTER TABLE faculty ADD COLUMN IF NOT EXISTS profile_picture TEXT"))
    db.commit()

def ensure_student_columns(db: Session) -> None:
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS register_number VARCHAR(64)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS phone VARCHAR(64)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS date_of_birth VARCHAR(32)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS gender VARCHAR(16)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS blood_group VARCHAR(8)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS address TEXT"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_year VARCHAR(32)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS guardian_relation VARCHAR(32)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_name VARCHAR(255)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS parent_phone VARCHAR(64)"))
    db.execute(text("ALTER TABLE students ADD COLUMN IF NOT EXISTS profile_picture TEXT"))
    db.commit()

def ensure_blood_bank_constraints(db: Session) -> None:
    db.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS blood_bank_contact_key ON blood_bank (contact)"))
    db.commit()

def ensure_faculty_status_table(db: Session) -> None:
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS faculty_date_status (
                id SERIAL PRIMARY KEY,
                faculty_id INTEGER NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
                date_value DATE NOT NULL,
                status VARCHAR(32) NOT NULL,
                reason TEXT,
                set_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
    )
    db.execute(
        text(
            "CREATE INDEX IF NOT EXISTS idx_faculty_date_status_date ON faculty_date_status(date_value)"
        )
    )
    db.execute(
        text(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_faculty_date_status_unique ON faculty_date_status(faculty_id, date_value)"
        )
    )
    db.commit()

def ensure_attendance_history_table(db: Session) -> None:
    db.execute(
        text(
            """
            CREATE TABLE IF NOT EXISTS attendance_history (
                id SERIAL PRIMARY KEY,
                attendance_record_id INTEGER REFERENCES student_attendance(id) ON DELETE SET NULL,
                student_roll_number VARCHAR(64) NOT NULL,
                attendance_date DATE NOT NULL,
                period_number INTEGER NOT NULL,
                previous_subject VARCHAR(255),
                new_subject VARCHAR(255),
                previous_status VARCHAR(16),
                new_status VARCHAR(16),
                changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                change_source VARCHAR(32) DEFAULT 'update',
                changed_at TIMESTAMPTZ DEFAULT NOW()
            )
            """
        )
    )
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_attendance_history_roll ON attendance_history(student_roll_number)"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_attendance_history_date ON attendance_history(attendance_date)"))
    db.execute(text("CREATE INDEX IF NOT EXISTS idx_attendance_history_record ON attendance_history(attendance_record_id)"))
    db.commit()

def sync_blood_bank_from_profiles(db: Session) -> None:
    db.execute(
        text(
            """
            INSERT INTO blood_bank (name, blood_group, contact, is_available)
            SELECT u.full_name, s.blood_group, u.email, TRUE
            FROM students s
            JOIN users u ON u.id = s.user_id
            WHERE s.blood_group IS NOT NULL AND s.blood_group <> ''
            ON CONFLICT (contact)
            DO UPDATE SET name = EXCLUDED.name, blood_group = EXCLUDED.blood_group, is_available = TRUE
            """
        )
    )
    db.execute(
        text(
            """
            INSERT INTO blood_bank (name, blood_group, contact, is_available)
            SELECT u.full_name, f.blood_group, u.email, TRUE
            FROM faculty f
            JOIN users u ON u.id = f.user_id
            WHERE f.blood_group IS NOT NULL AND f.blood_group <> ''
            ON CONFLICT (contact)
            DO UPDATE SET name = EXCLUDED.name, blood_group = EXCLUDED.blood_group, is_available = TRUE
            """
        )
    )
    db.commit()


@app.on_event('startup')
def startup_event() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        ensure_subject_columns(db)
        ensure_links_columns(db)
        ensure_material_columns(db)
        ensure_quote_columns(db)
        ensure_timetable_columns(db)
        ensure_complaint_columns(db)
        ensure_complaint_chat_tables(db)
        ensure_permission_columns(db)
        ensure_password_reset_table(db)
        ensure_faculty_columns(db)
        ensure_student_columns(db)
        ensure_blood_bank_constraints(db)
        ensure_faculty_status_table(db)
        ensure_attendance_history_table(db)
        if settings.blood_bank_sync_on_startup:
            sync_blood_bank_from_profiles(db)
        # Always ensure at least one admin exists in production DBs.
        seed_defaults(db)
        ensure_role_profiles(db)
    finally:
        db.close()
