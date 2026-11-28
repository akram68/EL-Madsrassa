
-- ==========================================
-- SmartTimetable
-- Migration 001 : Schema initial
-- ==========================================

-- 1. Enseignants
CREATE TABLE teachers (
    id SERIAL PRIMARY KEY,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(30),
    weekly_service_hours NUMERIC(5,2) NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT check_teacher_hours
        CHECK (weekly_service_hours >= 0)
);

-- 2. Classes
CREATE TABLE classes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    level VARCHAR(100) NOT NULL,
    academic_year VARCHAR(20) NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 30,

    CONSTRAINT check_class_capacity
        CHECK (capacity > 0),

    CONSTRAINT unique_class_year
        UNIQUE (name, academic_year)
);

-- 3. Matières
CREATE TABLE subjects (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(20) UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 4. Salles
CREATE TABLE rooms (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    capacity INTEGER NOT NULL,
    room_type VARCHAR(50) DEFAULT 'classroom',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT check_room_capacity
        CHECK (capacity > 0)
);

-- 5. Matières associées aux classes
CREATE TABLE class_subjects (
    id SERIAL PRIMARY KEY,

    class_id INTEGER NOT NULL
        REFERENCES classes(id) ON DELETE RESTRICT,

    subject_id INTEGER NOT NULL
        REFERENCES subjects(id) ON DELETE RESTRICT,

    teacher_id INTEGER
        REFERENCES teachers(id) ON DELETE RESTRICT,

    weekly_hours NUMERIC(4,2) NOT NULL,

    CONSTRAINT check_weekly_hours
        CHECK (weekly_hours > 0),

    CONSTRAINT unique_class_subject
        UNIQUE (class_id, subject_id)
);

-- 6. Disponibilités des enseignants
CREATE TABLE teacher_availability (
    id SERIAL PRIMARY KEY,

    teacher_id INTEGER NOT NULL
        REFERENCES teachers(id) ON DELETE CASCADE,

    day_of_week INTEGER NOT NULL,

    start_time TIME NOT NULL,
    end_time TIME NOT NULL,

    is_available BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT check_day_of_week
        CHECK (day_of_week BETWEEN 1 AND 6),

    CONSTRAINT check_availability_time
        CHECK (start_time < end_time)
);

-- Index pour accélérer les recherches
CREATE INDEX idx_class_subjects_class
    ON class_subjects(class_id);

CREATE INDEX idx_class_subjects_teacher
    ON class_subjects(teacher_id);

CREATE INDEX idx_teacher_availability_teacher
    ON teacher_availability(teacher_id);
