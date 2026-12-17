package sv.bancocuscatlan.campamento.dto;

import lombok.Data;
import sv.bancocuscatlan.campamento.model.CampTaskStatus;

@Data
public class CampTaskStatusUpdateRequest {
    private CampTaskStatus status;
    private String notes;
}

