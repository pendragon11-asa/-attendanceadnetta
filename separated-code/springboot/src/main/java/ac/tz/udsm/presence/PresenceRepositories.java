package ac.tz.udsm.presence;

import ac.tz.udsm.presence.PresenceEntities.AcademicSession;
import ac.tz.udsm.presence.PresenceEntities.AttendanceRecord;
import ac.tz.udsm.presence.PresenceEntities.AttendanceRecordId;
import ac.tz.udsm.presence.PresenceEntities.BiometricTemplate;
import ac.tz.udsm.presence.PresenceEntities.Course;
import ac.tz.udsm.presence.PresenceEntities.OfficialStudent;
import ac.tz.udsm.presence.PresenceEntities.UserAccount;
import ac.tz.udsm.presence.PresenceEntities.Venue;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public final class PresenceRepositories {
  private PresenceRepositories() {}

  public interface UserRepository extends JpaRepository<UserAccount, String> {
    Optional<UserAccount> findByEmailIgnoreCase(String email);
  }

  public interface BiometricTemplateRepository extends JpaRepository<BiometricTemplate, String> {}

  public interface OfficialStudentRepository extends JpaRepository<OfficialStudent, String> {}

  public interface VenueRepository extends JpaRepository<Venue, String> {}

  public interface CourseRepository extends JpaRepository<Course, String> {}

  public interface SessionRepository extends JpaRepository<AcademicSession, String> {}

  public interface AttendanceRecordRepository
      extends JpaRepository<AttendanceRecord, AttendanceRecordId> {
    List<AttendanceRecord> findBySessionId(String sessionId);
  }
}
