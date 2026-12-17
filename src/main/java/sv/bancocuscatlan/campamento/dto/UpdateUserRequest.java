package sv.bancocuscatlan.campamento.dto;

import jakarta.validation.constraints.Email;
import lombok.Data;
import sv.bancocuscatlan.campamento.model.UserRole;

@Data
public class UpdateUserRequest {

    private String fullName;

    @Email(message = "El correo no es válido")
    private String email;

    private String password;
    private UserRole role;
    private Boolean active;
}

