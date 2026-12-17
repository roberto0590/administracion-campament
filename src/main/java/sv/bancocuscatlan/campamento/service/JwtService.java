package sv.bancocuscatlan.campamento.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.config.JwtProperties;
import sv.bancocuscatlan.campamento.model.UserAccount;
import sv.bancocuscatlan.campamento.model.UserRole;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class JwtService {

    private final JwtProperties properties;
    private final ObjectMapper objectMapper;

    public JwtService(JwtProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public String generateToken(UserAccount user) {
        try {
            Instant now = Instant.now();
            Instant expiresAt = now.plus(properties.getExpirationMinutes(), ChronoUnit.MINUTES);
            Map<String, Object> header = Map.of("alg", "HS256", "typ", "JWT");
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("sub", user.getUsername());
            payload.put("iss", properties.getIssuer());
            payload.put("iat", now.getEpochSecond());
            payload.put("exp", expiresAt.getEpochSecond());
            payload.put("userId", user.getUserId());
            payload.put("role", user.getRole().name());
            String encodedHeader = encodeJson(header);
            String encodedPayload = encodeJson(payload);
            String signature = sign(encodedHeader + "." + encodedPayload);
            return encodedHeader + "." + encodedPayload + "." + signature;
        } catch (Exception ex) {
            throw new IllegalStateException("No se pudo generar el token JWT", ex);
        }
    }

    public Instant getExpirationInstant() {
        return Instant.now().plus(properties.getExpirationMinutes(), ChronoUnit.MINUTES);
    }

    public boolean isValid(String token) {
        try {
            parsePayload(token);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    public AuthenticatedUser parseUser(String token) {
        Map<String, Object> payload = parsePayload(token);
        return new AuthenticatedUser(
                String.valueOf(payload.get("userId")),
                String.valueOf(payload.get("sub")),
                UserRole.valueOf(String.valueOf(payload.get("role"))));
    }

    private Map<String, Object> parsePayload(String token) {
        try {
            String[] parts = token.split("\\.");
            if (parts.length != 3) {
                throw new IllegalArgumentException("Token inválido");
            }
            String expectedSignature = sign(parts[0] + "." + parts[1]);
            if (!constantTimeEquals(expectedSignature, parts[2])) {
                throw new IllegalArgumentException("Firma JWT inválida");
            }
            byte[] payloadBytes = Base64.getUrlDecoder().decode(parts[1]);
            Map<String, Object> payload = objectMapper.readValue(payloadBytes, new TypeReference<>() { });
            if (!properties.getIssuer().equals(String.valueOf(payload.get("iss")))) {
                throw new IllegalArgumentException("Issuer JWT inválido");
            }
            long exp = Long.parseLong(String.valueOf(payload.get("exp")));
            if (Instant.now().getEpochSecond() >= exp) {
                throw new IllegalArgumentException("Token expirado");
            }
            return payload;
        } catch (RuntimeException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("No se pudo validar el token", ex);
        }
    }

    private String encodeJson(Map<String, Object> map) throws Exception {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(objectMapper.writeValueAsBytes(map));
    }

    private String sign(String content) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(properties.getSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(content.getBytes(StandardCharsets.UTF_8)));
    }

    private boolean constantTimeEquals(String a, String b) {
        return java.security.MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}

