package sv.bancocuscatlan.campamento.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import sv.bancocuscatlan.campamento.model.FinanceMovementSubtype;
import sv.bancocuscatlan.campamento.model.FinanceMovementType;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class FinanceMovementRequest {

    @NotNull(message = "El tipo de movimiento es obligatorio")
    private FinanceMovementType type;

    private FinanceMovementSubtype subtype;
    private String registrationId;

    @NotNull(message = "El monto es obligatorio")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor que cero")
    private BigDecimal amount;

    @NotNull(message = "La fecha es obligatoria")
    private LocalDate movementDate;

    @NotBlank(message = "La descripción es obligatoria")
    private String description;

    private String commissionId;
    private String donorName;
    private Boolean anonymousDonation;
    private String reference;
}

