package sv.bancocuscatlan.campamento.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Data
@Configuration
@ConfigurationProperties(prefix = "jwt")
public class JwtProperties {

    private String secret = "administracion-campamento-dev-secret-key-2026-segura";
    private long expirationMinutes = 480;
    private String issuer = "administracion-campament";
}

