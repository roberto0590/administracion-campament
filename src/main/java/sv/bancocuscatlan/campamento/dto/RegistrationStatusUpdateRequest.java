package sv.bancocuscatlan.campamento.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;
import sv.bancocuscatlan.campamento.model.CampRegistrationStatus;

@Data
public class RegistrationStatusUpdateRequest {

    @NotNull(message = "El estado es obligatorio")
    private CampRegistrationStatus status;
}

