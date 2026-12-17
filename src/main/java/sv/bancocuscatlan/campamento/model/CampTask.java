package sv.bancocuscatlan.campamento.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CampTask {

    private String taskId;
    private String title;
    private String description;
    private String commissionId;
    private String assignedTo;        // nombre de la persona responsable
    private LocalDate dueDate;        // fecha límite de entrega
    private CampTaskPriority priority;
    private CampTaskStatus status;
    private String notes;             // notas adicionales / resultado
    private String createdByUserId;   // userId (compatibilidad existente)
    private String createdBy;         // username de quien creó la tarea
    private String updatedBy;         // username de quien modificó por última vez
    private Instant createdAt;
    private Instant updatedAt;
}

