package sv.bancocuscatlan.campamento.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.time.LocalDate;

@Data
public class CampNoteRequest {

    @NotBlank(message = "El título es obligatorio")
    private String title;

    private String content;

    @NotNull(message = "La fecha de reunión es obligatoria")
    private LocalDate meetingDate;

    /** Color hexadecimal de la nota (ej. #fef08a). Si es null se usa amarillo por defecto. */
    private String color;
}

