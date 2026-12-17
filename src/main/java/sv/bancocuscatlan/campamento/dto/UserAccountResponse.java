package sv.bancocuscatlan.campamento.dto;

import lombok.Builder;
import lombok.Data;
import sv.bancocuscatlan.campamento.model.UserAccount;
import sv.bancocuscatlan.campamento.model.UserRole;

import java.time.Instant;

@Data
@Builder
public class UserAccountResponse {

    private String userId;
    private String username;
    private String fullName;
    private String email;
    private UserRole role;
    private Boolean active;
    private String createdBy;
    private String updatedBy;
    private Instant createdAt;
    private Instant updatedAt;
    private Instant lastLoginAt;

    public static UserAccountResponse from(UserAccount user) {
        return UserAccountResponse.builder()
                .userId(user.getUserId())
                .username(user.getUsername())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .role(user.getRole())
                .active(user.getActive())
                .createdBy(user.getCreatedBy())
                .updatedBy(user.getUpdatedBy())
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .lastLoginAt(user.getLastLoginAt())
                .build();
    }
}

