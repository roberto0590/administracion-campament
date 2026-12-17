package sv.bancocuscatlan.campamento.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.util.List;

@Data
public class CommissionRequest {

    @NotBlank(message = "El nombre de la comisión es obligatorio")
    private String name;

    @NotNull(message = "El presupuesto es obligatorio")
    @DecimalMin(value = "0.0", message = "El presupuesto no puede ser negativo")
    private BigDecimal budget;

    @NotBlank(message = "El responsable es obligatorio")
    private String responsibleName;

    private List<String> members;
    private String description;
    private Boolean active;
}

