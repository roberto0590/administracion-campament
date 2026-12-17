package sv.bancocuscatlan.campamento.dto;

import lombok.Data;
import sv.bancocuscatlan.campamento.model.AttendeeRecord;

import java.util.ArrayList;
import java.util.List;

@Data
public class AttendanceUpdateRequest {
    private List<AttendeeRecord> attendees = new ArrayList<>();
}

