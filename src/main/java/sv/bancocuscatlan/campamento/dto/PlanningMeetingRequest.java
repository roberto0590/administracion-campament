package sv.bancocuscatlan.campamento.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import sv.bancocuscatlan.campamento.model.AttendeeRecord;
import sv.bancocuscatlan.campamento.model.MeetingStatus;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Data
public class PlanningMeetingRequest {

    @NotBlank(message = "El título es obligatorio")
    private String title;

    @NotNull(message = "La fecha es obligatoria")
    private LocalDate meetingDate;

    private String location;
    private String agenda;
    private MeetingStatus status;
    private List<AttendeeRecord> attendees = new ArrayList<>();
}

