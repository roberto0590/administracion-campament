package sv.bancocuscatlan.campamento.dto;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

@Data
@Builder
public class CommissionSummaryResponse {

    private String commissionId;
    private String name;
    private BigDecimal budget;
    private String responsibleName;
    private List<String> members;
    private String description;
    private Boolean active;
    private BigDecimal totalIncome;
    private BigDecimal totalExpenses;
    private BigDecimal remainingBudget;
    private String createdBy;
    private String updatedBy;
    private Instant createdAt;
    private Instant updatedAt;
}

