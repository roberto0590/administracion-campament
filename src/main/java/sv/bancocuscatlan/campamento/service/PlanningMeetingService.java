package sv.bancocuscatlan.campamento.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import sv.bancocuscatlan.campamento.dto.AttendanceUpdateRequest;
import sv.bancocuscatlan.campamento.dto.PlanningMeetingRequest;
import sv.bancocuscatlan.campamento.exception.NotFoundException;
import sv.bancocuscatlan.campamento.model.AttendeeRecord;
import sv.bancocuscatlan.campamento.model.MeetingStatus;
import sv.bancocuscatlan.campamento.model.PlanningMeeting;
import sv.bancocuscatlan.campamento.repository.PlanningMeetingRepository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PlanningMeetingService {

    private final PlanningMeetingRepository meetingRepository;

    public List<PlanningMeeting> listAll() {
        return meetingRepository.findAll().stream()
                // excluir el registro especial de la lista predefinida
                .filter(m -> !PlanningMeetingRepository.DEFAULT_ATTENDEES_KEY.equals(m.getMeetingId()))
                .sorted((a, b) -> {
                    if (a.getMeetingDate() == null) return 1;
                    if (b.getMeetingDate() == null) return -1;
                    return b.getMeetingDate().compareTo(a.getMeetingDate());
                })
                .toList();
    }

    public PlanningMeeting getById(String meetingId) {
        return findEntity(meetingId);
    }

    public PlanningMeeting create(PlanningMeetingRequest request, String createdBy) {
        // Si no vienen asistentes en el request, cargar la lista predefinida
        List<AttendeeRecord> initialAttendees = (request.getAttendees() != null && !request.getAttendees().isEmpty())
                ? new ArrayList<>(request.getAttendees())
                : new ArrayList<>(meetingRepository.getDefaultAttendees().stream()
                    .map(a -> AttendeeRecord.builder()
                            .name(a.getName())
                            .commissionOrRole(a.getCommissionOrRole())
                            .present(null)   // sin marcar aún
                            .notes(null)
                            .build())
                    .toList());
        PlanningMeeting meeting = PlanningMeeting.builder()
                .meetingId(UUID.randomUUID().toString())
                .title(request.getTitle().trim())
                .meetingDate(request.getMeetingDate())
                .location(request.getLocation() != null ? request.getLocation().trim() : null)
                .agenda(request.getAgenda() != null ? request.getAgenda().trim() : null)
                .status(request.getStatus() != null ? request.getStatus() : MeetingStatus.PROGRAMADA)
                .attendees(initialAttendees)
                .createdBy(createdBy != null ? createdBy : "sistema")
                .updatedBy(createdBy != null ? createdBy : "sistema")
                .createdAt(Instant.now())
                .updatedAt(Instant.now())
                .build();
        return meetingRepository.save(meeting);
    }

    public PlanningMeeting update(String meetingId, PlanningMeetingRequest request, String updatedBy) {
        PlanningMeeting existing = findEntity(meetingId);
        existing.setTitle(request.getTitle().trim());
        existing.setMeetingDate(request.getMeetingDate());
        existing.setLocation(request.getLocation() != null ? request.getLocation().trim() : null);
        existing.setAgenda(request.getAgenda() != null ? request.getAgenda().trim() : null);
        if (request.getStatus() != null) existing.setStatus(request.getStatus());
        if (request.getAttendees() != null) existing.setAttendees(new ArrayList<>(request.getAttendees()));
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return meetingRepository.save(existing);
    }

    /** Actualiza solo la lista de asistentes (para el registro de asistencia rápida) */
    public PlanningMeeting updateAttendance(String meetingId, AttendanceUpdateRequest request, String updatedBy) {
        PlanningMeeting existing = findEntity(meetingId);
        existing.setAttendees(request.getAttendees() != null ? new ArrayList<>(request.getAttendees()) : new ArrayList<>());
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return meetingRepository.save(existing);
    }

    /** Agrega un único asistente a la reunión */
    public PlanningMeeting addAttendee(String meetingId, AttendeeRecord attendee, String updatedBy) {
        PlanningMeeting existing = findEntity(meetingId);
        if (existing.getAttendees() == null) existing.setAttendees(new ArrayList<>());
        existing.getAttendees().add(attendee);
        existing.setUpdatedBy(updatedBy != null ? updatedBy : "sistema");
        existing.setUpdatedAt(Instant.now());
        return meetingRepository.save(existing);
    }

    public void delete(String meetingId) {
        findEntity(meetingId);
        meetingRepository.delete(meetingId);
    }

    /* ── Lista predefinida de asistentes ── */

    public List<AttendeeRecord> getDefaultAttendees() {
        return meetingRepository.getDefaultAttendees();
    }

    public List<AttendeeRecord> saveDefaultAttendees(List<AttendeeRecord> attendees) {
        meetingRepository.saveDefaultAttendees(attendees != null ? attendees : List.of());
        return meetingRepository.getDefaultAttendees();
    }

    public PlanningMeeting findEntity(String meetingId) {
        return meetingRepository.findById(meetingId)
                .orElseThrow(() -> new NotFoundException("Reunión no encontrada: " + meetingId));
    }
}

