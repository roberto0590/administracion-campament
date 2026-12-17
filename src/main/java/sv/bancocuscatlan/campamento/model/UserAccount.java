package sv.bancocuscatlan.campamento.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserAccount {

    private String userId;
    private String username;
    private String usernameNormalized;
    private String fullName;
    private String email;
    private String emailNormalized;
    private String passwordHash;
    private UserRole role;
    private Boolean active;
    private String createdBy;    // username o "sistema" si fue auto-registro
    private String updatedBy;    // username de quien modificó por última vez
    private Instant createdAt;
    private Instant updatedAt;
    private Instant lastLoginAt;
}

