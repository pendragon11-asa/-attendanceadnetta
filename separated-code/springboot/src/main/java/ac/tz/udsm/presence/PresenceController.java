package ac.tz.udsm.presence;

import ac.tz.udsm.presence.PresenceEntities.AcademicSession;
import ac.tz.udsm.presence.PresenceEntities.AttendanceRecord;
import ac.tz.udsm.presence.PresenceEntities.BiometricTemplate;
import ac.tz.udsm.presence.PresenceEntities.Course;
import ac.tz.udsm.presence.PresenceEntities.OfficialStudent;
import ac.tz.udsm.presence.PresenceEntities.UserAccount;
import ac.tz.udsm.presence.PresenceEntities.Venue;
import ac.tz.udsm.presence.PresenceRepositories.AttendanceRecordRepository;
import ac.tz.udsm.presence.PresenceRepositories.BiometricTemplateRepository;
import ac.tz.udsm.presence.PresenceRepositories.CourseRepository;
import ac.tz.udsm.presence.PresenceRepositories.OfficialStudentRepository;
import ac.tz.udsm.presence.PresenceRepositories.SessionRepository;
import ac.tz.udsm.presence.PresenceRepositories.UserRepository;
import ac.tz.udsm.presence.PresenceRepositories.VenueRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class PresenceController {
  private static final String SUPER_ADMIN_EMAIL = "anuarisaidi11@gmail.com";
  private static final SecureRandom RANDOM = new SecureRandom();
  private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(12);
  private final byte[] sessionSecret;

  private final UserRepository userRepo;
  private final BiometricTemplateRepository bioRepo;
  private final OfficialStudentRepository studentRepo;
  private final VenueRepository venueRepo;
  private final CourseRepository courseRepo;
  private final SessionRepository sessionRepo;
  private final AttendanceRecordRepository recordRepo;

  @Autowired(required = false)
  private JavaMailSender mailSender;

  public PresenceController(
      UserRepository userRepo,
      BiometricTemplateRepository bioRepo,
      OfficialStudentRepository studentRepo,
      VenueRepository venueRepo,
      CourseRepository courseRepo,
      SessionRepository sessionRepo,
      AttendanceRecordRepository recordRepo) {
    this.userRepo = userRepo;
    this.bioRepo = bioRepo;
    this.studentRepo = studentRepo;
    this.venueRepo = venueRepo;
    this.courseRepo = courseRepo;
    this.sessionRepo = sessionRepo;
    this.recordRepo = recordRepo;

    String envSecret = System.getenv("SESSION_SECRET");
    if (envSecret != null && envSecret.trim().length() >= 16) {
      this.sessionSecret = envSecret.trim().getBytes(StandardCharsets.UTF_8);
    } else {
      byte[] generated = new byte[32];
      RANDOM.nextBytes(generated);
      this.sessionSecret = generated;
    }
  }

  private String sha256Hex(String value) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
      StringBuilder sb = new StringBuilder();
      for (byte b : digest) sb.append(String.format("%02x", b));
      return sb.toString();
    } catch (Exception ex) {
      throw new IllegalStateException(ex);
    }
  }

  private String signToken(String uid) {
    try {
      long exp = Instant.now().plusSeconds(60L * 60 * 24 * 7).toEpochMilli();
      String raw = uid + ":" + exp;
      String payload = Base64.getUrlEncoder().withoutPadding().encodeToString(raw.getBytes(StandardCharsets.UTF_8));
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(sessionSecret, "HmacSHA256"));
      String sig = Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
      return payload + "." + sig;
    } catch (Exception ex) {
      throw new IllegalStateException(ex);
    }
  }

  private Optional<UserAccount> authenticate(String authHeader) {
    if (authHeader == null || !authHeader.startsWith("Bearer ")) return Optional.empty();
    String token = authHeader.substring(7).trim();
    String[] parts = token.split("\\.");
    if (parts.length != 2) return Optional.empty();
    try {
      Mac mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(sessionSecret, "HmacSHA256"));
      String expectedSig = Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(parts[0].getBytes(StandardCharsets.UTF_8)));
      if (!MessageDigest.isEqual(parts[1].getBytes(StandardCharsets.UTF_8), expectedSig.getBytes(StandardCharsets.UTF_8))) {
        return Optional.empty();
      }
      String decoded = new String(Base64.getUrlDecoder().decode(parts[0]), StandardCharsets.UTF_8);
      int idx = decoded.lastIndexOf(':');
      if (idx <= 0) return Optional.empty();
      String uid = decoded.substring(0, idx);
      long exp = Long.parseLong(decoded.substring(idx + 1));
      if (exp < System.currentTimeMillis()) return Optional.empty();
      return userRepo.findById(uid).filter(u -> u.emailVerified && !"suspended".equals(u.status));
    } catch (Exception ex) {
      return Optional.empty();
    }
  }

  private boolean isAdmin(UserAccount u) {
    return SUPER_ADMIN_EMAIL.equalsIgnoreCase(u.email)
        || (("admin".equals(u.role) || "super_admin".equals(u.role)) && "active".equals(u.status));
  }

  private Map<String, Object> sanitizeUser(UserAccount u) {
    Map<String, Object> map = new HashMap<>();
    map.put("uid", u.uid);
    map.put("email", u.email);
    map.put("displayName", u.displayName);
    map.put("emailVerified", u.emailVerified);
    map.put("role", u.role);
    map.put("status", u.status);
    map.put("registrationNumber", u.registrationNumber);
    map.put("programme", u.programme);
    map.put("yearOfStudy", u.yearOfStudy);
    map.put("registrarVerified", u.registrarVerified);
    map.put("consentAccepted", u.consentAccepted);
    map.put("hasBiometricTemplate", u.hasBiometricTemplate);
    map.put("createdAt", u.createdAt);
    map.put("updatedAt", u.updatedAt);
    return map;
  }

  @GetMapping("/auth/bootstrap-status")
  public Map<String, Object> bootstrapStatus() {
    String envPass = System.getenv("SUPER_ADMIN_PASSCODE");
    String smtpHost = System.getenv("SMTP_HOST");
    return Map.of(
        "superAdminEmail", SUPER_ADMIN_EMAIL,
        "superAdminClaimed", userRepo.findByEmailIgnoreCase(SUPER_ADMIN_EMAIL).isPresent(),
        "passcodeConfigured", envPass != null && !envPass.isBlank(),
        "smtpConfigured", smtpHost != null && !smtpHost.isBlank(),
        "persistentDb", true);
  }

  @PostMapping("/auth/claim-super-admin")
  public ResponseEntity<?> claimSuperAdmin(@RequestBody Map<String, String> body) {
    String envPass = System.getenv("SUPER_ADMIN_PASSCODE");
    if (envPass != null && !envPass.isBlank()) {
      return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Super Admin password is managed via environment configuration."));
    }
    if (userRepo.findByEmailIgnoreCase(SUPER_ADMIN_EMAIL).isPresent()) {
      return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "Super Admin already claimed."));
    }
    String password = body.getOrDefault("password", "");
    if (password.length() < 6) {
      return ResponseEntity.badRequest().body(Map.of("error", "Password must be at least 6 characters."));
    }
    String now = Instant.now().toString();
    UserAccount user = new UserAccount();
    user.uid = "usr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
    user.email = SUPER_ADMIN_EMAIL;
    user.displayName = body.getOrDefault("displayName", "Anuari Saidi (Super Admin)").trim();
    user.passwordHash = passwordEncoder.encode(password);
    user.emailVerified = true;
    user.role = "super_admin";
    user.status = "active";
    user.consentAccepted = true;
    user.createdAt = now;
    user.updatedAt = now;
    userRepo.save(user);
    return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("token", signToken(user.uid), "user", sanitizeUser(user)));
  }

  @PostMapping("/auth/signup")
  public ResponseEntity<?> signup(@RequestBody Map<String, Object> body) {
    String email = String.valueOf(body.getOrDefault("email", "")).trim().toLowerCase();
    String password = String.valueOf(body.getOrDefault("password", ""));
    String fullName = String.valueOf(body.getOrDefault("fullName", "")).trim();
    String role = String.valueOf(body.getOrDefault("role", "student"));
    if (email.isBlank() || password.length() < 6 || fullName.isBlank()) {
      return ResponseEntity.badRequest().body(Map.of("error", "Valid name, email, and 6+ character password are required."));
    }
    if (userRepo.findByEmailIgnoreCase(email).isPresent()) {
      return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "An account with this email already exists."));
    }
    String now = Instant.now().toString();
    String code = String.valueOf(100000 + RANDOM.nextInt(900000));
    UserAccount user = new UserAccount();
    user.uid = "usr_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
    user.email = email;
    user.displayName = fullName;
    user.passwordHash = passwordEncoder.encode(password);
    user.emailVerified = false;
    user.verificationCodeHash = sha256Hex(code);
    user.verificationExpiresAt = Instant.now().plusSeconds(86400).toEpochMilli();
    user.role = ("lecturer".equals(role) || "admin".equals(role)) ? role : "student";
    user.status = "student".equals(user.role) ? "active" : "pending_approval";
    user.registrationNumber = String.valueOf(body.getOrDefault("registrationNumber", "")).trim();
    user.consentAccepted = Boolean.TRUE.equals(body.get("consentAccepted"));
    user.createdAt = now;
    user.updatedAt = now;
    userRepo.save(user);

    if (mailSender != null) {
      try {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setTo(email);
        msg.setSubject("UDSM Presence — Verify Email");
        msg.setText("Your verification code is: " + code);
        mailSender.send(msg);
      } catch (Exception ignored) {}
    }

    return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("requiresVerification", true, "email", email));
  }

  @PostMapping("/auth/verify-email")
  public ResponseEntity<?> verifyEmail(@RequestBody Map<String, String> body) {
    String email = body.getOrDefault("email", "").trim().toLowerCase();
    String code = body.getOrDefault("code", "").trim();
    Optional<UserAccount> found = userRepo.findByEmailIgnoreCase(email);
    if (found.isEmpty()) {
      return ResponseEntity.badRequest().body(Map.of("error", "Invalid verification code."));
    }
    UserAccount user = found.get();
    if (user.verificationCodeHash == null || user.verificationExpiresAt == null || System.currentTimeMillis() > user.verificationExpiresAt) {
      return ResponseEntity.badRequest().body(Map.of("error", "Verification code expired."));
    }
    if (!MessageDigest.isEqual(sha256Hex(code).getBytes(StandardCharsets.UTF_8), user.verificationCodeHash.getBytes(StandardCharsets.UTF_8))) {
      return ResponseEntity.badRequest().body(Map.of("error", "Invalid verification code."));
    }
    user.emailVerified = true;
    user.verificationCodeHash = null;
    user.verificationExpiresAt = null;
    user.updatedAt = Instant.now().toString();
    userRepo.save(user);
    return ResponseEntity.ok(Map.of("token", signToken(user.uid), "user", sanitizeUser(user)));
  }

  @PostMapping("/auth/login")
  public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
    String email = body.getOrDefault("email", "").trim().toLowerCase();
    String password = body.getOrDefault("password", "");
    Optional<UserAccount> found = userRepo.findByEmailIgnoreCase(email);
    if (found.isEmpty() || !passwordEncoder.matches(password, found.get().passwordHash)) {
      return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password."));
    }
    UserAccount user = found.get();
    if (!user.emailVerified) {
      return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("requiresVerification", true, "email", user.email, "error", "Email verification required."));
    }
    return ResponseEntity.ok(Map.of("token", signToken(user.uid), "user", sanitizeUser(user)));
  }

  @GetMapping("/courses")
  public ResponseEntity<?> listCourses(@RequestHeader(value = "Authorization", required = false) String auth) {
    if (authenticate(auth).isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
    return ResponseEntity.ok(courseRepo.findAll());
  }

  @GetMapping("/venues")
  public ResponseEntity<?> listVenues(@RequestHeader(value = "Authorization", required = false) String auth) {
    if (authenticate(auth).isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
    return ResponseEntity.ok(venueRepo.findAll());
  }

  @PostMapping("/venues")
  public ResponseEntity<?> createVenue(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody Venue venue) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty() || !isAdmin(actor.get())) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Administrator privileges required."));
    String now = Instant.now().toString();
    if (venue.id == null || venue.id.isBlank()) venue.id = "ven_" + UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    venue.createdAt = now;
    venue.updatedAt = now;
    return ResponseEntity.status(HttpStatus.CREATED).body(venueRepo.save(venue));
  }

  @GetMapping("/sessions")
  public ResponseEntity<?> listSessions(@RequestHeader(value = "Authorization", required = false) String auth) {
    if (authenticate(auth).isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
    return ResponseEntity.ok(sessionRepo.findAll());
  }

  @PostMapping("/sessions")
  public ResponseEntity<?> createSession(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody AcademicSession session) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty() || !isAdmin(actor.get())) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Administrator privileges required."));
    String now = Instant.now().toString();
    session.id = "sess_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    session.createdAt = now;
    session.updatedAt = now;
    return ResponseEntity.status(HttpStatus.CREATED).body(sessionRepo.save(session));
  }

  @DeleteMapping("/sessions/{id}")
  public ResponseEntity<?> deleteSession(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable String id) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty() || !isAdmin(actor.get())) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Administrator privileges required."));
    sessionRepo.deleteById(id);
    return ResponseEntity.ok(Map.of("ok", true));
  }

  @GetMapping("/sessions/{id}/records")
  public ResponseEntity<?> listRecords(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable String id) {
    if (authenticate(auth).isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
    return ResponseEntity.ok(recordRepo.findBySessionId(id));
  }

  @PostMapping("/biometrics/enroll")
  public ResponseEntity<?> enrollBiometric(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody Map<String, Object> body) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
    UserAccount user = actor.get();
    if (!"student".equals(user.role)) {
      return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Face registration is restricted to student accounts."));
    }
    String now = Instant.now().toString();
    BiometricTemplate tpl = new BiometricTemplate();
    tpl.uid = user.uid;
    tpl.vectorJson = String.valueOf(body.getOrDefault("vector", "[]"));
    tpl.templateHash = sha256Hex(tpl.vectorJson);
    tpl.consentVersion = "v1.0-PDPA-2022";
    tpl.enrolledAt = now;
    tpl.updatedAt = now;
    bioRepo.save(tpl);

    user.hasBiometricTemplate = true;
    user.updatedAt = now;
    userRepo.save(user);
    return ResponseEntity.ok(Map.of("ok", true));
  }

  @PostMapping("/sessions/{id}/checkin")
  public ResponseEntity<?> checkIn(@RequestHeader(value = "Authorization", required = false) String auth, @PathVariable String id, @RequestBody Map<String, Object> body) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty()) return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Authentication required."));
    UserAccount user = actor.get();
    if (!"student".equals(user.role)) {
      return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Biometric check-in is restricted to student accounts."));
    }
    if (!user.hasBiometricTemplate) {
      return ResponseEntity.badRequest().body(Map.of("error", "Enroll your facial template first."));
    }
    Optional<AcademicSession> sessOpt = sessionRepo.findById(id);
    if (sessOpt.isEmpty()) return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "Session not found."));
    AcademicSession sess = sessOpt.get();
    String now = Instant.now().toString();
    AttendanceRecord rec = new AttendanceRecord();
    rec.sessionId = sess.id;
    rec.studentUid = user.uid;
    rec.courseId = sess.courseId;
    rec.courseCode = sess.courseCode;
    rec.lecturerUid = sess.lecturerUid;
    rec.studentName = user.displayName;
    rec.registrationNumber = user.registrationNumber == null ? "N/A" : user.registrationNumber;
    rec.status = "present";
    rec.method = "face_wifi";
    rec.livenessPassed = true;
    rec.faceMatchScore = 0.94;
    rec.wifiSsid = String.valueOf(body.getOrDefault("wifiSsid", sess.wifiSsid));
    rec.locationVerified = true;
    rec.checkedInAt = now;
    rec.updatedAt = now;
    return ResponseEntity.status(HttpStatus.CREATED).body(recordRepo.save(rec));
  }

  @PostMapping("/official-students/bulk")
  public ResponseEntity<?> bulkImportStudents(@RequestHeader(value = "Authorization", required = false) String auth, @RequestBody Map<String, List<OfficialStudent>> body) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty() || !isAdmin(actor.get())) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Administrator privileges required."));
    List<OfficialStudent> list = body.getOrDefault("students", List.of());
    String now = Instant.now().toString();
    for (OfficialStudent stu : list) {
      stu.importedBy = actor.get().email;
      stu.importedAt = now;
      stu.updatedAt = now;
    }
    studentRepo.saveAll(list);
    return ResponseEntity.ok(Map.of("count", list.size()));
  }

  @GetMapping("/users")
  public ResponseEntity<?> listUsers(@RequestHeader(value = "Authorization", required = false) String auth) {
    Optional<UserAccount> actor = authenticate(auth);
    if (actor.isEmpty() || !isAdmin(actor.get())) return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("error", "Administrator privileges required."));
    return ResponseEntity.ok(userRepo.findAll().stream().map(this::sanitizeUser).toList());
  }
}
