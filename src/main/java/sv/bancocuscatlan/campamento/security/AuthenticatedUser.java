package sv.bancocuscatlan.campamento.security;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import sv.bancocuscatlan.campamento.model.UserRole;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AuthenticatedUser {

    private String userId;
    private String username;
    private UserRole role;
}

