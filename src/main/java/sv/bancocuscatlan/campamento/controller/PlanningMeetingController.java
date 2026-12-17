package sv.bancocuscatlan.campamento.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sv.bancocuscatlan.campamento.dto.AttendanceUpdateRequest;
import sv.bancocuscatlan.campamento.dto.PlanningMeetingRequest;
import sv.bancocuscatlan.campamento.model.AttendeeRecord;
import sv.bancocuscatlan.campamento.model.PlanningMeeting;
import sv.bancocuscatlan.campamento.security.AuthenticatedUser;
import sv.bancocuscatlan.campamento.security.CampSecurity;
import sv.bancocuscatlan.campamento.service.PlanningMeetingService;

import java.util.List;

@RestController
@RequestMapping("/v1/campamento/meetings")
@RequiredArgsConstructor
@Tag(name = "Reuniones", description = "Gestión de reuniones de planeación y asistencia")
public class PlanningMeetingController {

    private final PlanningMeetingService meetingService;

    @GetMapping
    @Operation(summary = "Listar todas las reuniones")
    public ResponseEntity<List<PlanningMeeting>> listAll(HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.listAll());
    }

    @GetMapping("/{meetingId}")
    @Operation(summary = "Obtener reunión por id")
    public ResponseEntity<PlanningMeeting> getById(@PathVariable String meetingId,
                                                   HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.getById(meetingId));
    }

    @PostMapping
    @Operation(summary = "Crear reunión de planeación")
    public ResponseEntity<PlanningMeeting> create(@Valid @RequestBody PlanningMeetingRequest body,
                                                  HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.create(body, user.getUsername()));
    }

    @PutMapping("/{meetingId}")
    @Operation(summary = "Actualizar reunión (datos generales)")
    public ResponseEntity<PlanningMeeting> update(@PathVariable String meetingId,
                                                  @Valid @RequestBody PlanningMeetingRequest body,
                                                  HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.update(meetingId, body, user.getUsername()));
    }

    @PutMapping("/{meetingId}/attendance")
    @Operation(summary = "Actualizar lista de asistentes de una reunión")
    public ResponseEntity<PlanningMeeting> updateAttendance(@PathVariable String meetingId,
                                                            @RequestBody AttendanceUpdateRequest body,
                                                            HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.updateAttendance(meetingId, body, user.getUsername()));
    }

    @PostMapping("/{meetingId}/attendees")
    @Operation(summary = "Agregar un asistente a la reunión")
    public ResponseEntity<PlanningMeeting> addAttendee(@PathVariable String meetingId,
                                                       @RequestBody AttendeeRecord attendee,
                                                       HttpServletRequest request) throws Exception {
        AuthenticatedUser user = CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.addAttendee(meetingId, attendee, user.getUsername()));
    }

    @DeleteMapping("/{meetingId}")
    @Operation(summary = "Eliminar reunión")
    public ResponseEntity<Void> delete(@PathVariable String meetingId,
                                       HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        meetingService.delete(meetingId);
        return ResponseEntity.noContent().build();
    }

    /* ── Lista predefinida de asistentes ── */

    @GetMapping("/templates/default-attendees")
    @Operation(summary = "Obtener lista predefinida de asistentes")
    public ResponseEntity<List<AttendeeRecord>> getDefaultAttendees(HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.getDefaultAttendees());
    }

    @PutMapping("/templates/default-attendees")
    @Operation(summary = "Guardar/actualizar lista predefinida de asistentes")
    public ResponseEntity<List<AttendeeRecord>> saveDefaultAttendees(@RequestBody List<AttendeeRecord> body,
                                                                     HttpServletRequest request) throws Exception {
        CampSecurity.requireAuthenticated(request);
        return ResponseEntity.ok(meetingService.saveDefaultAttendees(body));
    }
}

