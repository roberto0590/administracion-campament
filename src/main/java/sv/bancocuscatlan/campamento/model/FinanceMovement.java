package sv.bancocuscatlan.campamento.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FinanceMovement {

    private String movementId;
    private FinanceMovementType type;
    private FinanceMovementSubtype subtype;
    private String registrationId;   // solo para INGRESO_INSCRIPCION
    private BigDecimal amount;
    private LocalDate movementDate;
    private String description;
    private String commissionId;
    private String donorName;
    private Boolean anonymousDonation;
    private String reference;
    private String createdByUserId;  // userId (compatibilidad existente)
    private String createdBy;        // username de quien registró el movimiento
    private String updatedBy;        // username de quien modificó por última vez
    private Instant createdAt;
    private Instant updatedAt;
}

