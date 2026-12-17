package sv.bancocuscatlan.campamento.dto;

import lombok.Data;
import sv.bancocuscatlan.campamento.model.CampTaskPriority;
import sv.bancocuscatlan.campamento.model.CampTaskStatus;

import java.time.LocalDate;

@Data
public class CampTaskRequest {

    private String title;
    private String description;
    private String commissionId;
    private String assignedTo;
    private LocalDate dueDate;
    private CampTaskPriority priority;
    private CampTaskStatus status;
    private String notes;
}

