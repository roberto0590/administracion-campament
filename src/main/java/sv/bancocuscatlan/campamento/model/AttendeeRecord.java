package sv.bancocuscatlan.campamento.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AttendeeRecord {

    private String name;              // nombre del asistente
    private String commissionOrRole;  // comisión o rol (opcional)
    private Boolean present;          // true = presente, false = ausente
    private String notes;             // observaciones (llegó tarde, justificó, etc.)
}

