package sv.bancocuscatlan.campamento.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CampCommission {

    private String commissionId;
    private String name;
    private String normalizedName;
    @Builder.Default
    private BigDecimal budget = BigDecimal.ZERO;
    private String responsibleName;
    @Builder.Default
    private List<String> members = new ArrayList<>();
    private String description;
    private Boolean active;
    private String createdBy;    // username de quien creó la comisión
    private String updatedBy;    // username de quien modificó por última vez
    private Instant createdAt;
    private Instant updatedAt;
}

