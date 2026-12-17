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
public class CampNote {

    private String noteId;
    private String title;
    private String content;
    private LocalDate meetingDate;   // fecha de la reunión programada
    private String color;            // color de la nota (hex)
    private String createdBy;
    private String updatedBy;
    private Instant createdAt;
    private Instant updatedAt;
}

