package sv.bancocuscatlan.campamento.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlanningMeeting {

    private String meetingId;
    private String title;
    private LocalDate meetingDate;
    private String location;          // lugar de la reunión
    private String agenda;            // agenda / descripción
    @Builder.Default
    private MeetingStatus status = MeetingStatus.PROGRAMADA;
    @Builder.Default
    private List<AttendeeRecord> attendees = new ArrayList<>();
    private String createdBy;
    private String updatedBy;
    private Instant createdAt;
    private Instant updatedAt;
}

