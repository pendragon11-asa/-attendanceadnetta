package ac.tz.udsm.presence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.util.Objects;

public final class PresenceEntities {
  private PresenceEntities() {}

  @Entity
  @Table(name = "users")
  public static class UserAccount {
    @Id
    @Column(length = 64)
    public String uid;

    @Column(nullable = false, unique = true)
    public String email;

    @Column(name = "display_name", nullable = false)
    public String displayName;

    @Column(name = "password_hash", nullable = false)
    public String passwordHash;

    @Column(name = "password_salt", nullable = false)
    public String passwordSalt = "bcrypt";

    @Column(name = "email_verified", nullable = false)
    public boolean emailVerified;

    @Column(name = "verification_code_hash")
    public String verificationCodeHash;

    @Column(name = "verification_expires_at")
    public Long verificationExpiresAt;

    @Column(nullable = false, length = 32)
    public String role = "student";

    @Column(name = "requested_role", length = 32)
    public String requestedRole;

    @Column(nullable = false, length = 32)
    public String status = "active";

    @Column(name = "registration_number", length = 64)
    public String registrationNumber;

    public String programme;

    @Column(name = "year_of_study", length = 64)
    public String yearOfStudy;

    @Column(name = "registrar_verified", nullable = false)
    public boolean registrarVerified;

    @Column(name = "consent_accepted", nullable = false)
    public boolean consentAccepted;

    @Column(name = "has_biometric_template", nullable = false)
    public boolean hasBiometricTemplate;

    @Column(name = "created_at", nullable = false, length = 64)
    public String createdAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }

  @Entity
  @Table(name = "biometric_templates")
  public static class BiometricTemplate {
    @Id
    @Column(length = 64)
    public String uid;

    @Column(name = "template_hash", nullable = false)
    public String templateHash;

    @Column(name = "vector_json", nullable = false, columnDefinition = "TEXT")
    public String vectorJson;

    @Column(name = "consent_version", nullable = false, length = 64)
    public String consentVersion;

    @Column(name = "enrolled_at", nullable = false, length = 64)
    public String enrolledAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }

  @Entity
  @Table(name = "official_students")
  public static class OfficialStudent {
    @Id
    @Column(name = "reg_number", length = 64)
    public String regNumber;

    @Column(name = "full_name", nullable = false)
    public String fullName;

    @Column(nullable = false)
    public String programme;

    @Column(name = "year_of_study", nullable = false, length = 64)
    public String yearOfStudy;

    public String email;

    @Column(name = "academic_status", nullable = false, length = 32)
    public String academicStatus = "active";

    @Column(name = "imported_by", nullable = false)
    public String importedBy;

    @Column(name = "imported_at", nullable = false, length = 64)
    public String importedAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }

  @Entity
  @Table(name = "venues")
  public static class Venue {
    @Id
    @Column(length = 64)
    public String id;

    @Column(nullable = false)
    public String name;

    @Column(nullable = false)
    public String building;

    @Column(name = "campus_zone", nullable = false)
    public String campusZone;

    @Column(name = "wifi_ssid", nullable = false)
    public String wifiSsid;

    @Column(nullable = false)
    public int capacity;

    @Column(name = "created_at", nullable = false, length = 64)
    public String createdAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }

  @Entity
  @Table(name = "courses")
  public static class Course {
    @Id
    @Column(length = 64)
    public String id;

    @Column(nullable = false, length = 64)
    public String code;

    @Column(nullable = false)
    public String title;

    @Column(nullable = false)
    public String department;

    @Column(nullable = false)
    public String programme;

    @Column(name = "lecturer_uid", nullable = false, length = 64)
    public String lecturerUid;

    @Column(name = "lecturer_name", nullable = false)
    public String lecturerName;

    public String semester;

    @Column(nullable = false, length = 32)
    public String visibility = "campus";

    @Column(name = "created_at", nullable = false, length = 64)
    public String createdAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }

  @Entity
  @Table(name = "sessions")
  public static class AcademicSession {
    @Id
    @Column(length = 64)
    public String id;

    @Column(name = "course_id", nullable = false, length = 64)
    public String courseId;

    @Column(name = "course_code", nullable = false, length = 64)
    public String courseCode;

    @Column(name = "course_title", nullable = false)
    public String courseTitle;

    @Column(nullable = false)
    public String programme;

    @Column(name = "session_type", nullable = false, length = 32)
    public String sessionType;

    @Column(nullable = false)
    public String room;

    @Column(name = "wifi_ssid", nullable = false)
    public String wifiSsid;

    @Column(name = "campus_zone")
    public String campusZone;

    @Column(name = "date_str", nullable = false, length = 32)
    public String dateStr;

    @Column(name = "start_time", nullable = false, length = 32)
    public String startTime;

    @Column(name = "end_time", nullable = false, length = 32)
    public String endTime;

    @Column(name = "late_threshold_minutes", nullable = false)
    public int lateThresholdMinutes = 15;

    @Column(name = "grace_period_minutes", nullable = false)
    public int gracePeriodMinutes = 15;

    @Column(name = "lecturer_uid", nullable = false, length = 64)
    public String lecturerUid;

    @Column(name = "lecturer_name", nullable = false)
    public String lecturerName;

    @Column(nullable = false, length = 32)
    public String status = "open";

    @Column(nullable = false, length = 32)
    public String visibility = "campus";

    @Column(name = "created_at", nullable = false, length = 64)
    public String createdAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }

  public static class AttendanceRecordId implements Serializable {
    public String sessionId;
    public String studentUid;

    @Override
    public boolean equals(Object o) {
      if (this == o) return true;
      if (!(o instanceof AttendanceRecordId that)) return false;
      return Objects.equals(sessionId, that.sessionId) && Objects.equals(studentUid, that.studentUid);
    }

    @Override
    public int hashCode() {
      return Objects.hash(sessionId, studentUid);
    }
  }

  @Entity
  @IdClass(AttendanceRecordId.class)
  @Table(name = "attendance_records")
  public static class AttendanceRecord {
    @Id
    @Column(name = "session_id", length = 64)
    public String sessionId;

    @Id
    @Column(name = "student_uid", length = 64)
    public String studentUid;

    @Column(name = "course_id", nullable = false, length = 64)
    public String courseId;

    @Column(name = "course_code", nullable = false, length = 64)
    public String courseCode;

    @Column(name = "lecturer_uid", nullable = false, length = 64)
    public String lecturerUid;

    @Column(name = "student_name", nullable = false)
    public String studentName;

    @Column(name = "registration_number", nullable = false, length = 64)
    public String registrationNumber;

    @Column(nullable = false, length = 32)
    public String status = "present";

    @Column(nullable = false, length = 32)
    public String method = "face_wifi";

    @Column(name = "liveness_passed", nullable = false)
    public boolean livenessPassed;

    @Column(name = "face_match_score", nullable = false)
    public double faceMatchScore;

    @Column(name = "wifi_ssid")
    public String wifiSsid;

    @Column(name = "location_verified", nullable = false)
    public boolean locationVerified;

    @Column(name = "is_manual", nullable = false)
    public boolean isManual;

    @Column(name = "checked_in_at", nullable = false, length = 64)
    public String checkedInAt;

    @Column(name = "updated_at", nullable = false, length = 64)
    public String updatedAt;
  }
}
