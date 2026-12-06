package ac.tz.udsm.presence;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@SpringBootApplication
@EnableJpaRepositories(considerNestedRepositories = true)
public class PresenceApplication {

  public static void main(String[] args) {
    SpringApplication.run(PresenceApplication.class, args);
  }

  @Bean
  public WebMvcConfigurer corsConfigurer() {
    String allowedOrigin = System.getenv("APP_URL");
    return new WebMvcConfigurer() {
      @Override
      public void addCorsMappings(CorsRegistry registry) {
        String origin =
            (allowedOrigin != null && !allowedOrigin.isBlank() && !allowedOrigin.equals("MY_APP_URL"))
                ? allowedOrigin.trim()
                : "http://localhost:3000";
        registry
            .addMapping("/api/**")
            .allowedOrigins(origin, "http://127.0.0.1:3000", "http://localhost:3000")
            .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
            .allowedHeaders("Authorization", "Content-Type")
            .allowCredentials(true);
      }
    };
  }
}
